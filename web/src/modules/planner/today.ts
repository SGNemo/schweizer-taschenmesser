import {
  collectCalendarItems,
  collectPiles,
  collectPlanBlocks,
  collectPlannable,
  listingSources,
} from '@/core/modules/contributions';
import type { PlanToday } from '@/core/modules/types';
import { getMeta } from '@/core/db/metaKv';
import { addDays } from '@/core/plan/dates';
import { today } from '@/core/time/now';
import { buildBoard } from './board';
import { foldRows, pileAreas } from './piles';
import { getPlannerSettings } from './prefs';
import { assignmentRepo, dayRepo, itemRepo } from './repo';
import { roomParts } from './room';
import { LAST_RUN_KEY, requestedIds, type LastRun } from './run';
import { activeSources } from './services';

/** How far ahead the sources are read – the planner page's reach (`READ_DAYS`). */
const SOURCE_DAYS = 28;

/**
 * `contributions.planToday` (planner day room 4, CONCEPT-LINKS L7): today's room as the overview's „Heute“ card reads
 * it – the next step (key and the plan row's title), the open rows and the open routines. The same reads and the same
 * `buildBoard` as the planner page's `useBoard`, for today only; nothing is written. Read only by the „Heute“ card
 * (`usePlanToday`): the title never reaches `calendarItems`, the agenda, the tray or the assistant.
 */
export default async function planToday(): Promise<PlanToday | undefined> {
  const day = today();
  // Sources list what is due within their reach of the room (the page reads 28 days ahead): a thing laid on today but
  // due later must be listed, or it would vanish from today.
  const ctx = { today: day, until: addDays(day, SOURCE_DAYS - 1) };
  const [manifests, settings, dayRows, itemRows, assignments, last] = await Promise.all([
    activeSources(),
    getPlannerSettings(),
    dayRepo.active().toArray(),
    itemRepo.active().toArray(),
    assignmentRepo.active().toArray(),
    getMeta<LastRun>(LAST_RUN_KEY),
  ]);
  const areas = pileAreas(settings);
  const [entries, calendar, blocks, parts] = await Promise.all([
    collectPlannable(ctx, manifests, requestedIds(itemRows)),
    collectCalendarItems({ from: day, to: day }, manifests),
    collectPlanBlocks(ctx, manifests),
    areas.size > 0
      ? collectPiles(ctx, manifests).then((ps) => ps.filter((p) => areas.has(p.area)))
      : Promise.resolve([]),
  ]);
  const { folded, idle } = foldRows(
    parts,
    entries,
    areas,
    itemRows,
    assignments.map((a) => a.itemKey),
  );
  const titles: Record<string, string> = { ...last?.titles };
  for (const e of entries) titles[`${e.moduleId}:${e.id}`] = e.title;
  const board = buildBoard({
    today: day,
    span: 1,
    settings,
    dayRows,
    itemRows,
    assignments,
    entries,
    calendar,
    blocks,
    unplaced: last?.unplaced ?? [],
    titles,
    piles: { folded, idle },
    listing: listingSources(manifests, entries),
  });
  const room = board.days.find((d) => d.date === day);
  if (!room) return undefined;
  const { next, later } = roomParts(room);
  return {
    ...(next ? { next: { key: next.itemKey, title: next.title } } : {}),
    // Open things on today, a thing in parts once.
    rows: new Set([...(next ? [next] : []), ...later].map((r) => r.itemKey)).size,
    routinesOpen: room.routines.length,
  };
}

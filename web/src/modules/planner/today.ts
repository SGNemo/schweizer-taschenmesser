import {
  collectCalendarItems,
  collectPiles,
  collectPlanBlocks,
  collectPlanDone,
  collectPlannable,
} from '@/core/modules/contributions';
import type { PlanToday } from '@/core/modules/types';
import { getMeta } from '@/core/db/metaKv';
import { addDays } from '@/core/plan/dates';
import { today } from '@/core/time/now';
import { boardInputs, SOURCE_REACH } from './assemble';
import { buildBoard } from './board';
import { loadCheckIn } from './checkIn';
import { pileAreas } from './piles';
import { getPlannerSettings } from './prefs';
import { assignmentRepo, dayRepo, itemRepo } from './repo';
import { roomParts } from './room';
import { LAST_RUN_KEY, requestedIds, type LastRun } from './run';
import { activeSources } from './services';

/**
 * `contributions.planToday` (planner day room 4, CONCEPT-LINKS L7): today's room as the overview's „Heute“ card reads
 * it – the next step (key and the plan row's title), the open rows and the open routines. The same reads and the same
 * `buildBoard` as the planner page's `useBoard`, for today only; nothing is written. Read only by the „Heute“ card
 * (`usePlanToday`): the title never reaches `calendarItems`, the agenda, the tray or the assistant.
 */
export default async function planToday(): Promise<PlanToday | undefined> {
  const day = today();
  // The same reach as every board reader (`SOURCE_REACH`): a thing laid on today but due later stays listed.
  const ctx = { today: day, until: addDays(day, SOURCE_REACH - 1) };
  const [manifests, settings, dayRows, itemRows, assignments, last, checkIn] = await Promise.all([
    activeSources(),
    getPlannerSettings(),
    dayRepo.active().toArray(),
    itemRepo.active().toArray(),
    assignmentRepo.active().toArray(),
    getMeta<LastRun>(LAST_RUN_KEY),
    loadCheckIn(),
  ]);
  const areas = pileAreas(settings);
  const [entries, calendar, blocks, parts, done] = await Promise.all([
    collectPlannable(ctx, manifests, requestedIds(itemRows)),
    collectCalendarItems({ from: day, to: day }, manifests),
    collectPlanBlocks(ctx, manifests),
    areas.size > 0
      ? collectPiles(ctx, manifests).then((ps) => ps.filter((p) => areas.has(p.area)))
      : Promise.resolve([]),
    // „Geschafft“ of today (package 5): a count of this day only; none while the room does not show it.
    settings.showDone !== false ? collectPlanDone(day, manifests) : Promise.resolve([]),
  ]);
  const { input, last: lastRun } = boardInputs({
    day,
    settings,
    own: { dayRows, itemRows, assignments, last, checkIn },
    entries,
    calendar,
    blocks,
    parts,
  });
  const board = buildBoard({ ...input, today: day, span: 1, unplaced: lastRun?.unplaced ?? [] });
  const room = board.days.find((d) => d.date === day);
  if (!room) return undefined;
  const { next, later } = roomParts(room);
  return {
    ...(next ? { next: { key: next.itemKey, title: next.title } } : {}),
    // Open things on today, a thing in parts once.
    rows: new Set([...(next ? [next] : []), ...later].map((r) => r.itemKey)).size,
    routinesOpen: room.routines.length,
    ...(done.length ? { done: done.length } : {}),
  };
}

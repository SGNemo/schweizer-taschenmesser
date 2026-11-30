import {
  listingSources,
  type PlanBlockEntry,
  type PlannableList,
} from '@/core/modules/contributions';
import type { PileEntry } from '@/core/modules/pile';
import type { CalendarItem } from '@/core/modules/types';
import type { BoardInput } from './board';
import { foldRows, pileAreas } from './piles';
import type { LastRun } from './run';
import type { AssignmentRow, PlanDayRow, PlanItemRow } from './schema';
import type { PlannerSettings } from './settings';

/**
 * How far ahead every board reader lists the sources (the planner page's `READ_DAYS`, the longest run horizon): the
 * room, the week card, the sign and the „Heute“ card all see the same things.
 */
export const SOURCE_REACH = 28;

/** The planner's own rows as every board reader loads them. */
export interface OwnRows {
  dayRows: readonly (PlanDayRow & { id: string })[];
  itemRows: readonly (PlanItemRow & { id: string })[];
  assignments: readonly (AssignmentRow & { id: string })[];
  last: LastRun | null | undefined;
}

/**
 * The board's input from the reads, shared by the page's `useBoard` and the „Heute“ card's `planToday` (planner day
 * room 4) so the two never drift: the titles (the last run's, then every listed thing's), the folded piles and which
 * sources answered within the days they were read for (L10). Pure.
 */
export function boardInputs(r: {
  day: string;
  settings: PlannerSettings;
  own: OwnRows;
  entries: PlannableList;
  calendar: readonly CalendarItem[];
  blocks: readonly PlanBlockEntry[];
  parts: readonly PileEntry[];
}) {
  const { fold, folded, idle } = foldRows(
    r.parts,
    r.entries,
    pileAreas(r.settings),
    r.own.itemRows,
    r.own.assignments.map((a) => a.itemKey),
  );
  const last = r.own.last ?? undefined;
  const titles: Record<string, string> = { ...last?.titles };
  for (const e of r.entries) titles[`${e.moduleId}:${e.id}`] = e.title;
  const input: Omit<BoardInput, 'today' | 'span' | 'from' | 'unplaced'> = {
    settings: r.settings,
    dayRows: r.own.dayRows,
    itemRows: r.own.itemRows,
    assignments: r.own.assignments,
    entries: r.entries,
    calendar: r.calendar,
    blocks: r.blocks,
    titles,
    piles: { folded, idle },
    // The window of the read that produced `entries` – a list kept while a wider read loads is never checked against
    // days it was not read for. Without one: the old rule only.
    ...(r.entries.window
      ? {
          listing: {
            sources: listingSources(r.entries),
            from: r.entries.window.today,
            until: r.entries.window.until,
          },
        }
      : {}),
  };
  return { input, piles: fold, last, titles };
}

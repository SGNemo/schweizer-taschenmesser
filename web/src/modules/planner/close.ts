/**
 * „Tag abschließen“ (planner day room 5, CONCEPT §5): one name, one meaning – a sheet in today's room that shows what
 * is done and asks one thing about what is open. Pure parts and the stored day; no planner table is written here.
 */
import type { BoardDay, BoardRow } from './board';
import { isDayBound } from './days';

/**
 * The sheet in today's room. **No date in it**: the evening notification's address is built ahead, so a tap the next
 * morning opens the new today's sheet, never yesterday's.
 */
export const CLOSE_PATH = '/planner?close=1';

/** Device-local (`_meta`): the day closed on this device. A stored day that is not today is simply stale. */
export const CLOSED_DAY_KEY = 'planner.closedDay';

/** Device-local (`_meta`): the day whose hint „Tag abschließen?“ was closed with ✕ (offered once a day). */
export const CLOSE_OFFER_KEY = 'planner.closeOfferClosed';

/** `closedDay` as read from `_meta`: today's date or nothing (stale, foreign, missing). */
export const closedToday = (stored: unknown, today: string): boolean => stored === today;

/**
 * „Das Offene“ of today: the planner's own whole rows that are not fixed blocks, not „fest“ (locked), not parts of a
 * split thing and not bound to their day – these the sheet may spread or take off. Members of the routines group are
 * never rows, so never in it.
 */
const loose = (r: BoardRow): boolean =>
  !r.fixed && !r.pinned && r.of === 1 && !r.derived && !!r.entry && !isDayBound(r.entry);

export const closeLoose = (day: Pick<BoardDay, 'rows'>): BoardRow[] => day.rows.filter(loose);

/**
 * The open rows that stay on today whatever he chooses („fest“, split parts, a thing on today by its own date): the
 * sheet names them. Fixed blocks are appointments, not open things.
 */
export const closeStays = (day: Pick<BoardDay, 'rows'>): BoardRow[] => {
  const seen = new Set<string>();
  return day.rows.filter(
    (r) => !r.fixed && !loose(r) && !seen.has(r.itemKey) && !!seen.add(r.itemKey),
  );
};

/**
 * The room's hint „Tag abschließen?“ (rank 4): today, not closed, the setting on, and the day's end near or nothing open
 * any more – neither a row nor an open member of the routines group – after something was done (an empty day that
 * never held anything has its own words, R10, and nothing to close).
 */
export function closeOffered(r: {
  isToday: boolean;
  closed: boolean;
  setting: boolean | undefined;
  dayEndNear: boolean;
  day: Pick<BoardDay, 'rows' | 'routines' | 'done' | 'routinesDone'>;
}): boolean {
  if (!r.isToday || r.closed || r.setting === false) return false;
  const nothingOpen = r.day.rows.length === 0 && r.day.routines.length === 0;
  const somethingDone = (r.day.done?.length ?? 0) + (r.day.routinesDone ?? 0) > 0;
  return r.dayEndNear || (nothingOpen && somethingDone);
}

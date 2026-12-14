import { addDaysStr, isoWeekday } from '@/core/time/dates';
import type { BoardDay, BoardRow } from './board';

/**
 * The day room and the overview (design round „planner day room“, hand-off 01a): one page, two modes, both in the URL.
 * Pure parts only – the page reads them, nothing here reads or writes the database.
 *
 * - room: `/planner?day=<date>` (today or later), the word stays in the URL;
 * - overview: `/planner?week=<band start>[&span=4][&at=<date>]`;
 * - `close=1` (package 5): today's room with the sheet „Tag abschließen“, whatever day the address named.
 */

/** Rows of the room shown before „n weitere“ (CONCEPT §1: the whole day, rows beyond seven fold – on every width). */
export const ROOM_ROWS = 7;

/** Device-local (`_meta`): the date whose „n weitere“ the user unfolded in the room (a stale date reads as folded). */
export const ROOM_FOLD_KEY = 'planner.roomFold';

/** Device-local (`_meta`, package 2a): the date on which the routines group was unfolded (another date reads as folded). */
export const ROUTINES_FOLD_KEY = 'planner.routinesFold';

/** Device-local (`_meta`, package 2a): the offer „{n} tägliche Routinen stehen nicht im Plan“ was closed (✕). */
export const ROUTINES_OFFER_KEY = 'planner.routinesOffer';

/** The overview's words: with `day` present they first switch to the overview of that day's week. */
export const OVERVIEW_WORDS = ['tab', 'check', 'start', 'rest', 'topic'] as const;

/** Planer → Einstellungen „Planer öffnet mit“: undefined = the day of today. */
export type OpenWith = 'day' | 'week';

export type Mode =
  | { kind: 'redirect'; search: string }
  | { kind: 'room'; date: string }
  | { kind: 'overview'; week: string; span4: boolean; at?: string };

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const valid = (v: string | null): v is string =>
  !!v && ISO.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) && addDaysStr(v, 0) === v;

const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/**
 * The band's current week (`PlannerPage`: Monday to Sunday; on Saturday and Sunday it starts with today – the eve of the
 * coming week).
 */
export function bandStart(today: string): string {
  return isoWeekday(today) >= 6 ? today : addDaysStr(today, 1 - isoWeekday(today));
}

/** The band's week that holds `date` (weeks counted from the current band week; never before it). */
export function weekOf(date: string, today: string): string {
  const start = bandStart(today);
  const at = daysBetween(start, date);
  return at < 0 ? start : addDaysStr(start, Math.floor(at / 7) * 7);
}

/** `?day=<date>` of the room (the plan mark's form `&item=` keeps working). */
export const roomSearch = (date: string, item?: string): string => {
  const q = new URLSearchParams({ day: date });
  if (item) q.set('item', item);
  return `?${q.toString()}`;
};

/** „Woche“ of the view switch: the overview of the day's week with that day's rows below the band (`span4`: the four weeks). */
export const overviewSearch = (date: string, today: string, span4 = false): string =>
  `?${new URLSearchParams({ week: weekOf(date, today), ...(span4 ? { span: '4' } : {}), at: date }).toString()}`;

/**
 * Two levels in the history (week above, day inside it): the router state of an entry the planner pushed between its
 * modes. `plannerUp` names the level the entry was opened from, `day` the date it was opened for – the room of a day
 * opened from the overview carries `{ plannerUp: 'overview', day }`, the overview opened from a room
 * `{ plannerUp: 'room', day }`. Going back up then pops that entry instead of pushing a third one.
 */
export interface LevelState {
  plannerUp: 'overview' | 'room';
  day: string;
  /** A room opened from the four weeks (`&span=4`): only „4 Wochen“ goes back up to that entry. */
  span4?: true;
}

/** The level state of a router state, if it is one (other states – `stepsFresh`, `passFrom` – read as none). */
export function levelOf(state: unknown): LevelState | undefined {
  if (!state || typeof state !== 'object') return undefined;
  const s = state as Partial<LevelState>;
  return (s.plannerUp === 'overview' || s.plannerUp === 'room') && typeof s.day === 'string'
    ? { plannerUp: s.plannerUp, day: s.day, ...(s.span4 === true ? { span4: true as const } : {}) }
    : undefined;
}

/**
 * „Woche“ / „4 Wochen“ of the view switch (and Esc, W) go back (pops) iff this room entry was opened from the overview
 * for exactly this date, in that form (`span4`).
 */
export const popsToWeek = (state: unknown, roomDate: string, span4 = false): boolean => {
  const l = levelOf(state);
  return l?.plannerUp === 'overview' && l.day === roomDate && (l.span4 ?? false) === span4;
};

/**
 * Opening a day from the overview goes back (pops) iff this overview entry was opened from the room of exactly this
 * date and no row (`item`) is asked for.
 */
export const popsToDay = (state: unknown, date: string, item?: string): boolean => {
  const l = levelOf(state);
  return !item && l?.plannerUp === 'room' && l.day === date;
};

/**
 * The room last shown in this run of the app, with the day it was shown on – memory only, never stored: a reload or a
 * new day starts on today again. Bare `/planner` returns to it, so a trip into a module and back through the
 * navigation does not cost the way to that day again (planner-hub-2 D1).
 */
const lastShown: { date?: string; on?: string } = {};
export function rememberRoom(date: string, today: string): void {
  lastShown.date = date;
  lastShown.on = today;
}
/** The room to return to on bare `/planner`: the one shown today in this run, if it is not before today. */
export function lastRoom(today: string): string | undefined {
  return lastShown.on === today && lastShown.date && lastShown.date >= today
    ? lastShown.date
    : undefined;
}

/**
 * The mode of `/planner` for its search string (hand-off 01a, table „URL“). A `redirect` is applied with
 * `replace` (no history entry, nothing written); every other parameter the table does not name is carried along.
 */
export function modeOf(
  search: URLSearchParams,
  today: string,
  openWith?: OpenWith,
  returnTo?: string,
): Mode {
  const q = new URLSearchParams(search);
  const thisWeek = bandStart(today);
  const redirect = (next: URLSearchParams): Mode => ({ kind: 'redirect', search: `?${next}` });
  const overviewWord = OVERVIEW_WORDS.some((w) => q.has(w));
  const dayRaw = q.get('day');
  const week = q.get('week');

  // `close` (package 5, `CLOSE_PATH`): the sheet „Tag abschließen“ belongs to today's room – also when the address was
  // built yesterday or names another day. Read once by the page and removed.
  if (q.has('close') && dayRaw !== today) {
    for (const k of ['week', 'at', 'span', ...OVERVIEW_WORDS]) q.delete(k);
    q.set('day', today);
    return redirect(order(q));
  }

  if (dayRaw !== null) {
    // An invalid date is today (hand-off „Edge cases“).
    if (!valid(dayRaw)) {
      q.set('day', today);
      return redirect(q);
    }
    const day = dayRaw;
    if (day < thisWeek) {
      // The band never shows it: what is open there lies under „Noch offen“.
      q.delete('day');
      q.delete('week');
      q.delete('at');
      q.delete('span');
      q.set('week', thisWeek);
      q.set('tab', 'open');
      return redirect(order(q));
    }
    if (day < today || overviewWord) {
      // A passed day of this band week (it has no room), or a word of the overview: the overview of the day's week.
      q.delete('day');
      q.delete('span');
      q.set('week', weekOf(day, today));
      q.set('at', day);
      return redirect(order(q));
    }
    return { kind: 'room', date: day };
  }

  if (week !== null) {
    const at = q.get('at');
    const start = valid(week) ? weekOf(week, today) : thisWeek;
    return {
      kind: 'overview',
      week: start,
      span4: q.get('span') === '4',
      ...(valid(at) ? { at } : {}),
    };
  }

  // No day, no week: `?item=` alone and every word of the overview land on this week; `?new=1` on today's room; bare
  // `/planner` on the setting's choice.
  // `run` (package 1b: a round or „Los“ at a row) belongs to today's room, also with `item`.
  if (q.has('run') && !overviewWord) {
    q.set('day', today);
    return redirect(order(q));
  }
  if (q.has('new') && !q.has('item') && !overviewWord) {
    q.set('day', today);
    return redirect(order(q));
  }
  if (q.has('item') || overviewWord || openWith === 'week') {
    q.set('week', thisWeek);
    return redirect(order(q));
  }
  // Bare: today's room – or, later the same day, the room shown last in this run (`lastRoom`).
  q.set('day', returnTo && returnTo >= today ? returnTo : today);
  return redirect(order(q));
}

/** `day` / `week` first, the rest in its order (readable URLs; the table test compares strings). */
function order(q: URLSearchParams): URLSearchParams {
  const out = new URLSearchParams();
  for (const k of ['day', 'week', 'span', 'at']) {
    const v = q.get(k);
    if (v !== null) out.set(k, v);
  }
  for (const [k, v] of q) if (!['day', 'week', 'span', 'at'].includes(k)) out.append(k, v);
  return out;
}

/** What the room's day holds, in its regions (hand-off 01a „Room – what is rendered, in DOM order“). */
export interface RoomParts {
  /** The first open row that is no fixed block (`BoardDay.rows` order). */
  next?: BoardRow;
  /** „Heute noch“: every further row that is no fixed block, in board order. */
  later: BoardRow[];
  /** Fixed blocks (S4) of the day, in time order. */
  fixed: BoardRow[];
  /** COPY R10 / R10b / R10c: which empty state the day shows, when it shows one. */
  empty?: 'today' | 'onlyFixed' | 'later';
}

/** Splits a day into the room's regions; `unfolded` = „n weitere“ was opened for this date. */
export function roomParts(
  day: Pick<BoardDay, 'rows' | 'blockers' | 'isToday' | 'rest'>,
): RoomParts {
  // Today's plan rest (QA 8 H3) stands after the day's own rows: today is never „Noch nichts geplant“ while it is open.
  const things = [...day.rows.filter((r) => !r.fixed), ...(day.rest ?? [])];
  const fixed = day.rows
    .filter((r) => r.fixed)
    .sort((a, b) => (a.fixed!.from < b.fixed!.from ? -1 : a.fixed!.from > b.fixed!.from ? 1 : 0));
  const [next, ...later] = things;
  const empty =
    things.length > 0
      ? undefined
      : !day.isToday
        ? 'later'
        : fixed.length > 0 || day.blockers.length > 0
          ? 'onlyFixed'
          : 'today';
  return { ...(next ? { next } : {}), later, fixed, ...(empty ? { empty } : {}) };
}

/**
 * One hint at most (CONCEPT §1), by rank: the pass offer (package 3) → a day off or no time window → overload of this
 * day → day end near / closing the day (package 5) → passed trainings (today only). Lower rank wins; a candidate
 * without content is no candidate.
 */
export interface HintCandidate<T> {
  rank: number;
  id: string;
  value: T;
}
export const HINT_RANK = {
  // The daily check-in (gap review package 4): the morning's offer first – it changes what the day counts with – then
  // a medication answered „Noch nicht“; the low-energy line after the overload line (which it explains).
  checkIn: 0.5,
  medsOpen: 0.6,
  pass: 1,
  dayOff: 2,
  overload: 3,
  lowEnergy: 3.5,
  dayEnd: 4,
  // Package 2a: the one-time offer of daily routines not in the plan – before the passed trainings, whose candidate
  // stands on every today (it draws nothing when none passed) and would hide it.
  routinesOffer: 5,
  // QA 7 P10: the next deadline in the room, a quiet line – after the one-time offer, before the passed trainings
  // (whose candidate stands on every today).
  deadline: 5.5,
  trainings: 6,
} as const;

export function pickHint<T>(candidates: readonly (HintCandidate<T> | undefined | false)[]) {
  return candidates.filter((c): c is HintCandidate<T> => !!c).sort((a, b) => a.rank - b.rank)[0];
}

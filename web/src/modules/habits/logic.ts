import { addDaysStr, daysBetween, isoWeekday, startOfWeekStr } from '@/core/time/dates';
import { toDateString } from '@/core/time/now';
import type { PlannableItem } from '@/core/modules/types';
import type { Entry, Goal } from './schema';

type G = Pick<Goal, 'kind' | 'target' | 'period'> & {
  weekdays?: readonly number[];
  weeklyTimes?: number;
};
type E = Pick<Entry, 'goalId' | 'date' | 'count' | 'skipped'>;

/** Entries of one goal by day. */
export function byDate(entries: readonly E[], goalId: string): Map<string, E> {
  const map = new Map<string, E>();
  for (const e of entries) if (e.goalId === goalId) map.set(e.date, e);
  return map;
}

/** The numbers of the history wait for a first week (QA 7 M2): "0 of 29" on day one reads like a debt. */
export const HISTORY_AFTER_DAYS = 7;

/**
 * Days since the goal exists: from its creation day, or from its oldest entry when that is earlier
 * (imported or backdated history counts).
 */
export function daysTracked(createdAt: number, map: ReadonlyMap<string, E>, today: string): number {
  return Math.max(0, daysBetween(trackedSince(createdAt, map), today));
}

/** The first day the goal counts: its creation day, or its oldest entry when that is earlier. */
export function trackedSince(createdAt: number, map: ReadonlyMap<string, E>): string {
  let first = toDateString(new Date(createdAt));
  for (const d of map.keys()) if (d < first) first = d;
  return first;
}

/** Is the goal planned on `date`? "x times a week" goals count on any day. */
export function isScheduled(goal: G, date: string): boolean {
  if (goal.period === 'week') return true;
  const days = goal.weekdays;
  return !days || days.length === 0 || days.includes(isoWeekday(date));
}

/** What the goal asks of one day (1 for yes/no). */
export const dailyTarget = (goal: G): number => (goal.kind === 'count' ? goal.target : 1);

export type DayState = 'done' | 'partial' | 'open' | 'rest' | 'off';

/**
 * State of one day:
 * `off` not planned · `rest` a rest day (never counts against) · `done` target reached ·
 * `partial` something done · `open` nothing yet.
 */
export function dayState(goal: G, entry: E | undefined, date: string): DayState {
  if (entry?.skipped && (entry.count ?? 0) === 0) return 'rest';
  const count = entry?.count ?? 0;
  if (count >= dailyTarget(goal)) return 'done';
  if (!isScheduled(goal, date)) return count > 0 ? 'partial' : 'off';
  return count > 0 ? 'partial' : 'open';
}

/** 0..1 progress of the day (capped), for the ring. */
export function dayProgress(goal: G, entry: E | undefined): number {
  const target = dailyTarget(goal);
  return Math.min(1, (entry?.count ?? 0) / target);
}

/** Times done in the week of `date` against the weekly goal. */
export function weekDone(
  goal: G,
  map: ReadonlyMap<string, E>,
  date: string,
  weekStart: 1 | 7 = 1,
): { done: number; of: number } {
  const first = startOfWeekStr(date, weekStart);
  let done = 0;
  let planned = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDaysStr(first, i);
    const state = dayState(goal, map.get(d), d);
    if (state === 'done') done += 1;
    if (state !== 'off' && state !== 'rest') planned += 1;
  }
  return { done, of: goal.period === 'week' ? (goal.weeklyTimes ?? 3) : Math.max(planned, done) };
}

/**
 * Share of planned days that were done in [from, to]. Rest days and days that are not planned do
 * not count at all: a pause never lowers the number. `to` is today: still open, it does not count
 * against (nor does a week of a weekly goal only partly in the range – the running one, or the one the
 * goal began in – until it is met). `null` when no day counts. Callers start `from` no earlier than
 * `trackedSince`: days before the goal existed are no misses.
 */
export function rate(
  goal: G,
  map: ReadonlyMap<string, E>,
  from: string,
  to: string,
  weekStart: 1 | 7 = 1,
): { done: number; of: number } | null {
  let done = 0;
  let of = 0;
  for (let d = from; d <= to; d = addDaysStr(d, 1)) {
    const state = dayState(goal, map.get(d), d);
    if (state === 'off' || state === 'rest') continue;
    if (d === to && state !== 'done') continue;
    of += 1;
    if (state === 'done') done += 1;
  }
  // A weekly goal is judged by the week, not by single days.
  if (goal.period === 'week') {
    let weeks = 0;
    let met = 0;
    for (let d = startOfWeekStr(from, weekStart); d <= to; d = addDaysStr(d, 7)) {
      const isMet = weekDone(goal, map, d, weekStart).done >= (goal.weeklyTimes ?? 3);
      if (!isMet && (addDaysStr(d, 6) >= to || d < from)) continue; // a week only partly in range
      weeks += 1;
      if (isMet) met += 1;
    }
    return weeks === 0 ? null : { done: met, of: weeks };
  }
  return of === 0 ? null : { done, of };
}

/** Share done per ISO weekday (1–7) over [from, to]; `null` for a weekday that never counted. */
export function perWeekday(
  goal: G,
  map: ReadonlyMap<string, E>,
  from: string,
  to: string,
): (number | null)[] {
  const done = Array<number>(8).fill(0);
  const of = Array<number>(8).fill(0);
  for (let d = from; d <= to; d = addDaysStr(d, 1)) {
    const state = dayState(goal, map.get(d), d);
    if (state === 'off' || state === 'rest') continue;
    const wd = isoWeekday(d);
    of[wd] = (of[wd] ?? 0) + 1;
    if (state === 'done') done[wd] = (done[wd] ?? 0) + 1;
  }
  return [1, 2, 3, 4, 5, 6, 7].map((wd) => (of[wd] ? (done[wd] ?? 0) / of[wd]! : null));
}

/**
 * Longest run of done days ending anywhere in [from, to]. Rest days and unplanned days neither
 * extend nor break a run, so a pause never costs anything. Shown only when the streak setting is on.
 */
export function longestRun(goal: G, map: ReadonlyMap<string, E>, from: string, to: string): number {
  let best = 0;
  let run = 0;
  for (let d = from; d <= to; d = addDaysStr(d, 1)) {
    const state = dayState(goal, map.get(d), d);
    if (state === 'off' || state === 'rest') continue;
    if (state === 'done') {
      run += 1;
      best = Math.max(best, run);
    } else if (d < to) run = 0; // today, still open, does not break anything
  }
  return best;
}

export interface HeatCell {
  date: string;
  state: DayState;
  count: number;
}

/** Weeks (columns of 7 days, `weekStart` first) ending with the week of `end`, for the year grid. */
export function heatmap(
  goal: G,
  map: ReadonlyMap<string, E>,
  end: string,
  weeks = 53,
  weekStart: 1 | 7 = 1,
): HeatCell[][] {
  const lastWeek = startOfWeekStr(end, weekStart);
  const firstWeek = addDaysStr(lastWeek, -7 * (weeks - 1));
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, i) => {
      const date = addDaysStr(firstWeek, w * 7 + i);
      const entry = map.get(date);
      return { date, state: dayState(goal, entry, date), count: entry?.count ?? 0 };
    }),
  );
}

/** A goal as the plan reads it (planner day room 2b). */
export type TurnGoal = G &
  Pick<Goal, 'name' | 'archived' | 'minutes'> & { id: string; planner?: boolean };

/** The weekly turn's key part: `w` and the first day of this week (per `weekStart`). */
export const weekPart = (date: string, weekStart: 1 | 7 = 1): string =>
  `w${startOfWeekStr(date, weekStart)}`;

/**
 * The turns of the goals switched on for the plan, `today` … `until` (pure). A daily goal: one per scheduled day that
 * is no rest day, done only on today; minutes only when the goal keeps no block (the block keeps them). A weekly goal:
 * one on today while this week's count is short (the week begins on `weekStart`), or done once today's entry is there.
 */
export function goalTurns(
  goals: readonly TurnGoal[],
  entries: readonly Pick<Entry, 'goalId' | 'date' | 'count' | 'skipped'>[],
  day: string,
  until: string,
  weekStart: 1 | 7 = 1,
): PlannableItem[] {
  const out: PlannableItem[] = [];
  for (const g of goals) {
    if (g.archived || g.planner !== true) continue;
    const map = byDate(entries, g.id);
    const base = {
      entityId: g.id,
      kind: 'habit',
      title: g.name,
      to: `/habits?open=${encodeURIComponent(g.id)}`,
      recurring: true as const,
    };
    if (g.period === 'week') {
      const doneToday = dayState(g, map.get(day), day) === 'done';
      const week = weekDone(g, map, day, weekStart);
      const of = g.weeklyTimes ?? 3;
      // Reached before today: the turn leaves for the rest of the week (reached today: done today, counted).
      if (!doneToday && week.done >= of) continue;
      out.push({
        ...base,
        id: `${g.id}:${weekPart(day, weekStart)}`,
        day,
        // G5 „{m} von {n}“, formatted by the planner when drawn. Never minutes: a weekly goal keeps no block.
        week: {
          done: week.done,
          of,
          until: addDaysStr(startOfWeekStr(day, weekStart), 6),
        },
        ...(doneToday ? { done: true } : {}),
      });
      continue;
    }
    for (let date = day; date <= until; date = addDaysStr(date, 1)) {
      if (!isScheduled(g, date)) continue;
      const entry = map.get(date);
      const state = dayState(g, entry, date);
      if (state === 'rest') continue;
      // Done is said for today only (the group's count); a later day's turn is open until its day.
      const done = date === day && state === 'done';
      out.push({
        ...base,
        id: `${g.id}:${date}`,
        day: date,
        ...(done ? { done: true } : {}),
      });
    }
  }
  return out;
}

/**
 * The next open turn of a goal in the plan (the mark „Im Plan · Di“, L5): the first turn `goalTurns` lists from `day` on
 * that is not done – none when the goal is off, archived, done for the week or resting, and none after today's tick of
 * a weekly goal until tomorrow (its turn stands on today only).
 */
export function nextTurn(
  g: TurnGoal,
  entries: readonly E[],
  day: string,
  weekStart: 1 | 7 = 1,
): { day: string; key: string } | undefined {
  const turn = goalTurns([g], entries, day, addDaysStr(day, 6), weekStart).find((x) => !x.done);
  return turn?.day ? { day: turn.day, key: `habits:${turn.id}` } : undefined;
}

import { addDaysStr } from '@/core/time/dates';
import { patternOf, type Pattern } from '../catalog';
import { isLogged, sessionMinutes, weekOf } from '../logic';
import { measuredSets } from '../sets';
import type { Exercise, Meal, Session, Template } from '../schema';

/**
 * Pure parts of the F2 stage (CONCEPT ui-ideas-2026-12 §2 "Fitness"): the week strip's days, a session's three
 * figures, the weeks the cards are grouped by and the meals by time of day. No clock, no database.
 */

/** The kind of a session for its pictogram: its first exercise's movement, else the dumbbell. */
export const sessionPattern = (s: Pick<Session, 'exercises'>): Pattern =>
  s.exercises[0] ? patternOf(s.exercises[0].name) : 'other';

/**
 * Lifted kilograms of a session: reps × weight of every working set (a warm-up never counts), a row without
 * single sets as sets × reps × weight. Rows without a weight (a run, push-ups) add nothing.
 */
export function sessionVolume(s: Pick<Session, 'exercises'>): number {
  let kg = 0;
  for (const e of s.exercises as readonly Exercise[]) {
    if (e.log) {
      for (const set of measuredSets(e)) kg += (set.reps ?? 0) * (set.weightKg ?? 0);
    } else kg += (e.sets ?? 1) * (e.reps ?? 0) * (e.weightKg ?? 0);
  }
  return Math.round(kg);
}

/** One plate of the week strip. `rest` is a day without anything: a pause, never a miss. */
export interface StripDay {
  date: string;
  state: 'done' | 'planned' | 'rest';
  /** The pictogram the plate carries: the first session of the day (logged before planned). */
  pattern?: Pattern;
  /** Logged sessions and their minutes. */
  count: number;
  minutes: number;
  /** Title and time of the first plan of the day (a planned session or a template of the training plan). */
  plan?: { title: string; time?: string };
}

/**
 * The seven days from `from`: logged sessions make a day done; a planned session or a plan day of a template
 * makes a day from `today` on planned. A plan whose day has passed is no state of its own (it waits in the list).
 */
export function stripDays(
  from: string,
  sessions: readonly Pick<
    Session,
    'date' | 'time' | 'title' | 'planned' | 'exercises' | 'durationMin'
  >[],
  plan: readonly { date: string; template: Pick<Template, 'title' | 'exercises'> }[],
  today: string,
  titleOf: (s: Pick<Session, 'title' | 'exercises'>) => string,
): StripDay[] {
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDaysStr(from, i);
    const own = sessions.filter((s) => s.date === date);
    const logged = own.filter(isLogged);
    const minutes = logged.reduce((m, s) => m + sessionMinutes(s), 0);
    if (logged.length)
      return {
        date,
        state: 'done',
        pattern: sessionPattern(logged[0]!),
        count: logged.length,
        minutes,
      };
    if (date >= today) {
      const planned = own
        .filter((s) => !isLogged(s))
        .sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''))[0];
      if (planned)
        return {
          date,
          state: 'planned',
          pattern: sessionPattern(planned),
          count: 0,
          minutes: 0,
          plan: { title: titleOf(planned), ...(planned.time ? { time: planned.time } : {}) },
        };
      const tpl = plan.find((p) => p.date === date)?.template;
      if (tpl)
        return {
          date,
          state: 'planned',
          pattern: sessionPattern(tpl),
          count: 0,
          minutes: 0,
          plan: { title: tpl.title },
        };
    }
    return { date, state: 'rest', count: 0, minutes: 0 };
  });
}

/** Logged sessions by week, newest week first; `this` and `last` name the two latest weeks. */
export function byWeek<T extends Pick<Session, 'date'>>(
  items: readonly T[],
  day: string,
  weekStart: 1 | 7,
): { from: string; to: string; which: 'this' | 'last' | 'older'; items: T[] }[] {
  const current = weekOf(day, weekStart).from;
  const previous = addDaysStr(current, -7);
  const map = new Map<string, T[]>();
  for (const s of items) {
    const from = weekOf(s.date, weekStart).from;
    map.set(from, [...(map.get(from) ?? []), s]);
  }
  return [...map.entries()]
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([from, list]) => ({
      from,
      to: addDaysStr(from, 6),
      which: from === current ? 'this' : from === previous ? 'last' : 'older',
      items: list,
    }));
}

/** Times of day a meal falls in; a meal without a time has none. */
export const DAYPARTS = ['morning', 'midday', 'afternoon', 'evening'] as const;
export type Daypart = (typeof DAYPARTS)[number] | 'none';

/** Morning until 10:59, midday 11–14:59, afternoon 15–17:59, evening from 18:00 (and the night until 4:59). */
export function daypartOf(time: string | undefined): Daypart {
  if (!time) return 'none';
  const h = Number(time.slice(0, 2));
  if (h >= 5 && h < 11) return 'morning';
  if (h >= 11 && h < 15) return 'midday';
  if (h >= 15 && h < 18) return 'afternoon';
  return 'evening';
}

/** The meals of `day` by time of day, in the day's order (morning first); empty parts are left out. */
export function mealsByDaypart<T extends Pick<Meal, 'date' | 'time' | 'kcal'>>(
  meals: readonly T[],
  day: string,
): { part: Daypart; kcal: number; items: T[] }[] {
  const order: Daypart[] = [...DAYPARTS, 'none'];
  return order.flatMap((part) => {
    const items = meals
      .filter((m) => m.date === day && daypartOf(m.time) === part)
      .sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''));
    return items.length ? [{ part, kcal: items.reduce((s, m) => s + m.kcal, 0), items }] : [];
  });
}

/**
 * The day ring's arcs as fractions of the circle: against the goal while the day is under it, against the day's
 * sum once past it (the ring is then simply full – eating is never "over"). Without a goal the sum is the whole.
 */
export function ringArcs(
  parts: readonly { part: Daypart; kcal: number }[],
  goal: number,
): { part: Daypart; start: number; length: number }[] {
  const sum = parts.reduce((s, p) => s + p.kcal, 0);
  const whole = Math.max(goal, sum) || 1;
  let at = 0;
  return parts.map((p) => {
    const arc = { part: p.part, start: at, length: p.kcal / whole };
    at += arc.length;
    return arc;
  });
}

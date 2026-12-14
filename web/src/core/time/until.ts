/** Time until the next appointment: pure helpers for the "Als Nächstes" widget. */
import { toEpoch } from './dates';

/**
 * Minutes from `nowHhmm` to `timeHhmm` on the local day `date`; negative = already past. Measured
 * between real instants (`toEpoch`), so the day the clocks change counts the hour it gains or loses.
 */
export const minutesUntil = (date: string, nowHhmm: string, timeHhmm: string): number =>
  Math.round((toEpoch(date, timeHhmm) - toEpoch(date, nowHhmm)) / 60_000);

/** "in 20 Min", "in 1 Std", "in 1 Std 20", "jetzt" (under a minute). */
export function untilLabel(minutes: number): string {
  if (minutes <= 0) return 'jetzt';
  if (minutes < 60) return `in ${minutes} Min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `in ${h} Std` : `in ${h} Std ${m}`;
}

export interface NextItem {
  title: string;
  time?: string;
  allDay: boolean;
  done?: boolean;
  kind: string;
}

/**
 * The first timed, open item that has not started yet; `undefined` when the day is through. The
 * planner's timed work sessions (`kind: 'plan'`) are no appointments and never count.
 */
export function nextToday<T extends NextItem>(items: readonly T[], nowHhmm: string): T | undefined {
  return items
    .filter(
      (i) => !i.allDay && i.time !== undefined && !i.done && i.kind !== 'plan' && i.time > nowHhmm,
    )
    .sort((a, b) => a.time!.localeCompare(b.time!))[0];
}

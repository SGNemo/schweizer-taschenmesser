import { iterateOccurrences, occurrencesBetween } from '@/core/recurrence/expand';
import type { Recurrence } from '@/core/recurrence/types';
import { addDaysStr, daysBetween } from '@/core/time/dates';

interface Series {
  startDate: string;
  recurrence?: Recurrence;
}

const isOccurrence = (s: Series, day: string): boolean =>
  Boolean(s.recurrence) && occurrencesBetween(s.recurrence!, s.startDate, day, day).length > 0;

/** The first day on or after `from` the series really has: skipped days do not count. */
export function occurrenceFrom(
  s: Series & { exdates?: readonly string[] },
  from: string,
): string | undefined {
  if (!s.recurrence) return undefined;
  const skipped = new Set(s.exdates);
  for (const day of iterateOccurrences(s.recurrence, s.startDate))
    if (day >= from && !skipped.has(day)) return day;
  return undefined;
}

/**
 * Skipped days of a series after its start or rule changed (X18). A skipped day that is still a day
 * of the new series stays; when the start left the old series' days, a skipped day moves by as many
 * days as the start did (Monday series now on Tuesday: the skipped Monday becomes that Tuesday). A
 * day that matches neither is dropped, so no stale exception waits for a day the series never has.
 * `undefined` when nothing is left or the event no longer repeats.
 */
export function moveExdates(
  before: Series,
  exdates: readonly string[] | undefined,
  after: Series,
): string[] | undefined {
  if (!after.recurrence || !exdates?.length) return undefined;
  // A start moved along the old series' own days (later or earlier) stays in it: nothing shifts.
  const sameDays =
    isOccurrence(before, after.startDate) ||
    isOccurrence({ startDate: after.startDate, recurrence: before.recurrence }, before.startDate);
  const shift = sameDays ? 0 : daysBetween(before.startDate, after.startDate);
  const out = new Set<string>();
  for (const day of exdates) {
    if (isOccurrence(after, day)) out.add(day);
    else if (shift !== 0 && isOccurrence(after, addDaysStr(day, shift)))
      out.add(addDaysStr(day, shift));
  }
  return out.size ? [...out].sort() : undefined;
}

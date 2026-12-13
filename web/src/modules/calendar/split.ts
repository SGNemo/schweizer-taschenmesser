import { occurrencesBetween } from '@/core/recurrence/expand';
import type { Recurrence } from '@/core/recurrence/types';
import { addDaysStr, daysBetween } from '@/core/time/dates';
import { moveExdates } from './exdates';
import type { CalendarEvent } from './schema';

/** The parts of an event the split reads and writes (dates, rule, skipped days). */
type Series = Pick<CalendarEvent, 'startDate' | 'endDate' | 'recurrence' | 'exdates'>;

/**
 * Where the edited entry lands for the occurrence `day`: the form shows the series' own start, so a
 * changed day moves the occurrence by as many days, and a multi-day entry keeps its length.
 */
function datesFor<T extends Series>(
  series: Series,
  day: string,
  changed: T,
): Pick<T, 'startDate' | 'endDate'> {
  const startDate = addDaysStr(day, daysBetween(series.startDate, changed.startDate));
  const endDate = changed.endDate
    ? addDaysStr(startDate, daysBetween(changed.startDate, changed.endDate))
    : undefined;
  return { startDate, endDate } as Pick<T, 'startDate' | 'endDate'>;
}

/**
 * The first day of the occurrence that covers `day` (a multi-day entry is clicked on any of its days);
 * `undefined` when no occurrence covers it.
 */
export function occurrenceStart(series: Series, day: string): string | undefined {
  if (!series.recurrence) return undefined;
  const span = series.endDate ? daysBetween(series.startDate, series.endDate) : 0;
  return occurrencesBetween(series.recurrence, series.startDate, addDaysStr(day, -span), day).at(
    -1,
  );
}

/** The rule without its end (`count`, `until`). */
function endless(rule: Recurrence): Recurrence {
  const out = { ...rule };
  delete out.count;
  delete out.until;
  return out;
}

export interface SeriesSplit<T extends Series> {
  /**
   * The patch that ends the old series the day before `day` (`until`, or with `count` the number of days
   * before), keeping only its skipped days before `day`. `null` when `day` is its first day: then the
   * whole series takes the changes and nothing is split.
   */
  head: Partial<Series> | null;
  /** The new series from `day` on: the changes, `count` shortened, the skipped days from `day` on moved along. */
  tail: T;
}

/**
 * "Diesen und folgende": splits `series` at its occurrence `day`. `changed` is the record as the editor
 * would save it (dates as the form shows them, i.e. relative to the series' start). Pure: no I/O.
 */
export function splitSeries<T extends Series>(
  series: Series,
  day: string,
  changed: T,
): SeriesSplit<T> {
  const rule = series.recurrence;
  const before = rule
    ? occurrencesBetween(rule, series.startDate, series.startDate, addDaysStr(day, -1)).length
    : 0;
  const { startDate, endDate } = datesFor(series, day, changed);
  const later = (series.exdates ?? []).filter((d) => d >= day);
  const earlier = (series.exdates ?? []).filter((d) => d < day);

  let recurrence = changed.recurrence;
  // A count the user left as it was counts the whole series: the tail gets what is left of it.
  if (recurrence?.count && rule?.count === recurrence.count && before > 0)
    recurrence = { ...recurrence, count: Math.max(1, recurrence.count - before) };

  const open = rule ? endless(rule) : undefined;
  const tailExdates =
    before > 0
      ? moveExdates({ startDate: day, recurrence: open }, later, { startDate, recurrence })
      : changed.exdates;
  const tail = { ...changed, startDate, endDate, recurrence, exdates: tailExdates } as T;
  if (before === 0 || !rule || !open) return { head: null, tail };

  const head: Partial<Series> = {
    recurrence: rule.count ? { ...open, count: before } : { ...open, until: addDaysStr(day, -1) },
    exdates: earlier.length ? earlier : undefined,
  };
  return { head, tail };
}

/** Where a link of the old series goes (`relinkTo`): `null` stays, `{ on }` moves to the new entry with that day. */
export type LinkDayPick = (on: string | undefined) => { on?: string } | null;

/**
 * "Diesen und folgende": the links made for an occurrence from `day` on follow it to the new series, their day moved
 * along with the occurrences (`tailStart` is where the occurrence `day` landed). A link without a day is the whole
 * series' and stays with the old one.
 */
export function followingLinkDay(day: string, tailStart: string): LinkDayPick {
  const shift = daysBetween(day, tailStart);
  return (on) => (on && on >= day ? { on: addDaysStr(on, shift) } : null);
}

/**
 * "Nur diesen": the links made for the occurrence `day` (any of its days, a multi-day entry) follow it to the single
 * entry, without a day – it is the whole of that entry now. Every other link stays with the series.
 */
export function onlyLinkDay(series: Series, day: string): LinkDayPick {
  const last = series.endDate
    ? addDaysStr(day, daysBetween(series.startDate, series.endDate))
    : day;
  return (on) => (on && on >= day && on <= last ? {} : null);
}

/**
 * "Nur diesen": the occurrence `day` leaves the series (a skipped day) and becomes a single entry with
 * the changes. Pure: no I/O.
 */
export function detachOccurrence<T extends Series>(
  series: Series,
  day: string,
  changed: T,
): { exdates: string[]; single: T } {
  const exdates = [...new Set([...(series.exdates ?? []), day])].sort();
  const single = {
    ...changed,
    ...datesFor(series, day, changed),
    recurrence: undefined,
    exdates: undefined,
  } as T;
  return { exdates, single };
}

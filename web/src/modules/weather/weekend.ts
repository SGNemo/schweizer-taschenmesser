import type { DayRow } from '@/core/weather/api';

/** Weekday of a local `YYYY-MM-DD`, 0 = Sunday … 6 = Saturday (calendar arithmetic, no time zone involved). */
export function weekdayOf(date: string): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

/**
 * The days of this or the coming weekend in the forecast (QA round 7, W3: "regnet es am Wochenende?"): Saturday and
 * Sunday from `today` on; on a Sunday only that Sunday. Empty when the forecast does not reach them.
 */
export function weekendDays(days: readonly DayRow[], today: string): DayRow[] {
  const ahead = days.filter((d) => d.date >= today);
  const first = ahead.findIndex((d) => {
    const w = weekdayOf(d.date);
    return w === 6 || w === 0;
  });
  if (first < 0) return [];
  const out = [ahead[first]!];
  const next = ahead[first + 1];
  if (weekdayOf(out[0]!.date) === 6 && next && weekdayOf(next.date) === 0) out.push(next);
  return out;
}

/**
 * Budget periods (pure): which months belong to a period, the periods before it, how far into it we are.
 *
 * A budget month is either the calendar month (`payday` null) or runs from payday to payday (`payday` = the main
 * income's day of the month, 1–31, the same day "Noch frei" counts to). A payday past a month's end falls on its
 * last day (31 → 28/29 Feb, 30 Apr). A payday month carries the name of the calendar month most of its days are in:
 * up to the 15th the month it starts in (10 Dec – 9 Jan = December), after it the month it ends in
 * (25 Nov – 24 Dec = December). Payday 1 is the calendar month.
 */
import {
  addDaysStr,
  addMonthsToMonth,
  daysBetween,
  endOfMonthStr,
  monthOf,
  pad2,
} from '@/core/time/dates';
import type { BudgetPeriod } from './schema';

export interface PeriodInfo {
  period: BudgetPeriod;
  /** 'YYYY-MM' of every (budget) month in the period, in order. */
  months: string[];
  /** First and last day, 'YYYY-MM-DD'. */
  from: string;
  to: string;
  /** Calendar year of the period; `index` is the quarter (1–4) or the month (1–12), 1 for a year. */
  year: number;
  index: number;
}

/** The main income's day of the month (1–31) budget months run from, or null for calendar months. */
export type Payday = number | null;

/** The payday in `month` ('YYYY-MM'): its day, or the month's last day when the month is shorter. */
export function paydayIn(month: string, payday: number): string {
  const last = endOfMonthStr(`${month}-01`);
  return Number(last.slice(8, 10)) <= payday ? last : `${month}-${pad2(payday)}`;
}

/** First and last day of the budget month `month`. */
export function monthRange(month: string, payday: Payday): { from: string; to: string } {
  if (payday === null || payday <= 1)
    return { from: `${month}-01`, to: endOfMonthStr(`${month}-01`) };
  const start = payday <= 15 ? month : addMonthsToMonth(month, -1);
  return {
    from: paydayIn(start, payday),
    to: addDaysStr(paydayIn(addMonthsToMonth(start, 1), payday), -1),
  };
}

/** The budget month ('YYYY-MM') that contains `day`. */
export function budgetMonthOf(day: string, payday: Payday): string {
  const month = monthOf(day);
  if (payday === null || payday <= 1) return month;
  const { from, to } = monthRange(month, payday);
  if (day < from) return addMonthsToMonth(month, -1);
  if (day > to) return addMonthsToMonth(month, 1);
  return month;
}

/** The period that contains `month` ('YYYY-MM'): the month itself, its quarter or its year (of budget months). */
export function periodOf(month: string, period: BudgetPeriod, payday: Payday = null): PeriodInfo {
  const year = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  const first = period === 'month' ? m : period === 'quarter' ? Math.floor((m - 1) / 3) * 3 + 1 : 1;
  const count = period === 'month' ? 1 : period === 'quarter' ? 3 : 12;
  const months = Array.from(
    { length: count },
    (_, i) => `${year}-${String(first + i).padStart(2, '0')}`,
  );
  return {
    period,
    months,
    from: monthRange(months[0]!, payday).from,
    to: monthRange(months[count - 1]!, payday).to,
    year,
    index: period === 'month' ? m : period === 'quarter' ? (first - 1) / 3 + 1 : 1,
  };
}

/** A month inside the period before the one that contains `month`. */
export const previousPeriodMonth = (month: string, period: BudgetPeriod): string =>
  addMonthsToMonth(
    periodOf(month, period).months[0]!,
    -(period === 'month' ? 1 : period === 'quarter' ? 3 : 12),
  );

/** A month in each of the last `count` periods, oldest first, the last one in the period of `month`. */
export function pastPeriodMonths(month: string, period: BudgetPeriod, count: number): string[] {
  const step = period === 'month' ? 1 : period === 'quarter' ? 3 : 12;
  const start = periodOf(month, period).months[0]!;
  return Array.from({ length: count }, (_, i) => addMonthsToMonth(start, -step * (count - 1 - i)));
}

export interface Elapsed {
  /** Days in the period. */
  total: number;
  /** Days gone including today (0 before the period, `total` after it). */
  elapsed: number;
  /** The period contains today. */
  running: boolean;
}

export function elapsedIn(info: Pick<PeriodInfo, 'from' | 'to'>, today: string): Elapsed {
  const total = daysBetween(info.from, info.to) + 1;
  if (today < info.from) return { total, elapsed: 0, running: false };
  if (today > info.to) return { total, elapsed: total, running: false };
  return { total, elapsed: daysBetween(info.from, today) + 1, running: true };
}

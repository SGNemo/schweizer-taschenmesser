import { compareText } from '@/core/i18n/format';
/**
 * The arithmetic of budgets (pure, integer cents): what a period spent (children of a category
 * included), the carry-over, the status against a warning threshold, the forecast to the end of the
 * period and the plan of a savings goal.
 */
import { addDaysStr, addMonthsStr, daysBetween } from '@/core/time/dates';
import type { Deposit, Goal } from './schema';

type Cat = { id: string; parentId?: string };

/** The category and its children (one level). */
export function familyOf(categories: readonly Cat[], categoryId: string): Set<string> {
  const ids = new Set([categoryId]);
  for (const c of categories) if (c.parentId === categoryId) ids.add(c.id);
  return ids;
}

/** Spending per category id of several months (each map: category id → cents) summed for a category and its children. */
export function spentInMonths(
  months: readonly (ReadonlyMap<string, number> | undefined)[],
  categories: readonly Cat[],
  categoryId: string,
): number {
  const family = familyOf(categories, categoryId);
  let sum = 0;
  for (const month of months)
    if (month) for (const [id, cents] of month) if (family.has(id)) sum += cents;
  return sum;
}

/**
 * What moves into the next period: the unspent amount (or the overspent one, negative) of the
 * previous period, never more than one limit either way. Only the period right before counts, so a
 * long past never builds up.
 */
export const carryIn = (limit: number, previousSpent: number): number =>
  Math.max(-limit, Math.min(limit, limit - previousSpent));

/** The limit that applies in the period: limit plus carry-over, never below 0. */
export const effectiveLimit = (limit: number, carry = 0): number => Math.max(0, limit + carry);

export type Tone = 'ok' | 'warn' | 'over';

export interface BudgetStatus {
  spent: number;
  limit: number;
  /** Negative when over budget. */
  remaining: number;
  pct: number;
  tone: Tone;
}

export const DEFAULT_WARN_PERCENT = 80;

/** "Over" beyond the limit, "warn" from `warnAt` percent (the exact percent counts), otherwise "ok". */
export function budgetStatus(
  limit: number,
  spent: number,
  warnAt: number = DEFAULT_WARN_PERCENT,
): BudgetStatus {
  const pct = limit > 0 ? Math.round((spent / limit) * 100) : spent > 0 ? 100 : 0;
  return {
    spent,
    limit,
    remaining: limit - spent,
    pct,
    tone: spent > limit ? 'over' : limit > 0 && spent * 100 >= warnAt * limit ? 'warn' : 'ok',
  };
}

/**
 * The forecast waits for the period's 10th day (QA 7 G6): on the 1st, one rent booked made "spent ÷ 1 day × 31" a
 * five-figure overrun beside a calm rest. Before that day there is no forecast at all, not a smaller one.
 */
const FORECAST_FROM_DAY = 10;

export const forecastReady = (elapsed: number): boolean => elapsed >= FORECAST_FROM_DAY;

/**
 * Where the period ends up: the larger of the run rate so far (spent / days gone × days in the
 * period) and what is spent plus what is already planned (repeating bookings not yet booked), so a
 * planned rent is not counted twice. Only for the running period; a past period is what it spent.
 */
export function projectedSpend(input: {
  spent: number;
  planned: number;
  elapsed: number;
  total: number;
}): number {
  const { spent, planned, elapsed, total } = input;
  if (elapsed <= 0) return spent + planned;
  if (elapsed >= total) return spent;
  return Math.max(spent + planned, Math.round((spent / elapsed) * total));
}

export interface GoalProgress {
  saved: number;
  remaining: number;
  pct: number;
  reached: boolean;
  /** Amount to put aside per month to reach the goal by its deadline (cents), if there is one ahead. */
  perMonth?: number;
}

const DAYS_PER_MONTH = 30.4375;

/**
 * The months a deadline leaves for saving: whole calendar months from today until the deadline's day is over (a goal
 * reached on today plus that many months is in time), at least one. The rate per month and the plan's "months late"
 * both count with it, so saving the suggested rate is never "1 Monat zu spät".
 */
export function monthsUntil(today: string, deadline: string): number {
  const limit = addDaysStr(deadline, 1);
  let months = 0;
  while (addMonthsStr(today, months + 1) <= limit) months++;
  return Math.max(1, months);
}

export function goalProgress(
  goal: Pick<Goal, 'targetMinor' | 'deadline'>,
  deposits: readonly Pick<Deposit, 'amountMinor'>[],
  today: string,
): GoalProgress {
  const saved = deposits.reduce((sum, d) => sum + d.amountMinor, 0);
  const remaining = Math.max(0, goal.targetMinor - saved);
  const reached = saved >= goal.targetMinor;
  let perMonth: number | undefined;
  if (!reached && goal.deadline && goal.deadline >= today) {
    perMonth = Math.ceil(remaining / monthsUntil(today, goal.deadline));
  }
  return {
    saved,
    remaining,
    pct: Math.max(0, Math.min(100, Math.round((saved / goal.targetMinor) * 100))),
    reached,
    perMonth,
  };
}

export interface GoalPlan {
  /** Months until the goal is reached with the planned rate (rounded up). */
  months: number;
  /** The date the goal is reached ('YYYY-MM-DD', today plus the months). */
  reachedOn: string;
  /** Whole months the plan needs beyond the deadline (0 = in time, or no deadline). */
  monthsLate: number;
}

/** What the planned monthly rate means: when the goal is reached and whether that is before the deadline. */
export function goalPlan(
  goal: Pick<Goal, 'targetMinor' | 'deadline' | 'monthlyRateMinor'>,
  saved: number,
  today: string,
): GoalPlan | undefined {
  const rate = goal.monthlyRateMinor;
  if (!rate || rate < 1 || saved >= goal.targetMinor) return undefined;
  const months = Math.ceil((goal.targetMinor - saved) / rate);
  const reachedOn = addMonthsStr(today, months);
  // Late in whole months: the months the plan needs beyond the months the deadline leaves (counted as for the rate).
  const monthsLate = goal.deadline
    ? goal.deadline < today
      ? months
      : Math.max(0, months - monthsUntil(today, goal.deadline))
    : 0;
  return { months, reachedOn, monthsLate };
}

/** What a goal has gained per month on average since its start; none without a start or without savings. */
export function goalPace(
  goal: Pick<Goal, 'startDate'>,
  saved: number,
  today: string,
): number | undefined {
  if (!goal.startDate || saved <= 0 || goal.startDate > today) return undefined;
  const months = Math.max(1, Math.round(daysBetween(goal.startDate, today) / DAYS_PER_MONTH));
  return Math.round(saved / months);
}

/** The month the target is reached at the pace so far (none when the goal is already met). */
export function paceReachedOn(
  goal: Pick<Goal, 'targetMinor'>,
  saved: number,
  pace: number,
  today: string,
): string | undefined {
  if (pace < 1 || saved >= goal.targetMinor) return undefined;
  return addMonthsStr(today, Math.ceil((goal.targetMinor - saved) / pace));
}

/**
 * Open goals, the one nearest to its target first – the order of the goal rows on the card "Geld" (`sortMoneyRows`):
 * the highest share saved, then the name. Reached goals are left out.
 */
export function openGoalsByNearest<T extends Pick<Goal, 'name' | 'targetMinor'> & { id: string }>(
  goals: readonly T[],
  savedOf: (goalId: string) => number,
): T[] {
  const share = (g: T) => (savedOf(g.id) * 10000) / g.targetMinor;
  return goals
    .filter((g) => g.targetMinor > 0 && savedOf(g.id) < g.targetMinor)
    .sort((a, b) => share(b) - share(a) || compareText(a.name, b.name));
}

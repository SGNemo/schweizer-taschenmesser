/**
 * The saving proposal and the rest (finance & saving CONCEPT §6, hand-off 03), pure: no Dexie, no clock. Integer
 * cents. `saving.ts` gathers the inputs and stores the answers.
 */
import { compareText } from '@/core/i18n/format';
import { daysBetween, monthOf } from '@/core/time/dates';

export interface ProposalGoal {
  id: string;
  name: string;
  targetMinor: number;
  monthlyRateMinor?: number;
  /** Sum of the goal's deposits. */
  savedMinor: number;
  currency: string;
}

/** The proposal's stored answers (budgets settings, synced). */
export interface ProposalAnswers {
  /** The income the ids in `answeredGoalIds` belong to. */
  proposalIncomeId: string;
  answeredGoalIds: readonly string[];
  /** An income answered in full: never asked again. */
  answeredIncomeId: string;
  /** 'YYYY-MM' of the last answered income's booking: one income per calendar month. */
  answeredMonth: string;
}

export interface Proposal {
  incomeId: string;
  /** The income's booking date: its month is the one an answer closes. */
  incomeDate: string;
  goalId: string;
  amountMinor: number;
}

/** An arrived income older than this (booked two weeks ago) is history, not news: no proposal for it. */
export const PROPOSAL_DAYS = 14;

const remainingOf = (g: ProposalGoal) => Math.max(0, g.targetMinor - g.savedMinor);

/** Goals still short of their target in `currency`, nearest to it first (smallest remaining; tie: name). */
export function nearestGoals(goals: readonly ProposalGoal[], currency: string): ProposalGoal[] {
  return goals
    .filter((g) => g.currency === currency && g.savedMinor < g.targetMinor)
    .sort((a, b) => remainingOf(a) - remainingOf(b) || compareText(a.name, b.name));
}

/**
 * One proposal per arrived main income and at most one income per calendar month: for the goal with a monthly rate
 * nearest to its target; the next goal with a rate follows only after an answer (one at a time, never a list).
 */
export function proposalFor(p: {
  income: { id: string; date: string } | null;
  goals: readonly ProposalGoal[];
  answers: ProposalAnswers;
  currency: string;
  today: string;
}): Proposal | undefined {
  const { income, answers, today } = p;
  if (!income) return undefined;
  if (answers.answeredIncomeId === income.id) return undefined;
  if (income.date > today || daysBetween(income.date, today) > PROPOSAL_DAYS) return undefined;
  // Another income was answered this calendar month (a weekly main income): not again before the next month.
  if (answers.answeredMonth === monthOf(income.date) && answers.proposalIncomeId !== income.id)
    return undefined;
  const answered = new Set(answers.proposalIncomeId === income.id ? answers.answeredGoalIds : []);
  const goal = nearestGoals(p.goals, p.currency).find(
    (g) => g.monthlyRateMinor && g.monthlyRateMinor > 0 && !answered.has(g.id),
  );
  if (!goal) return undefined;
  return {
    incomeId: income.id,
    incomeDate: income.date,
    goalId: goal.id,
    amountMinor: Math.min(goal.monthlyRateMinor!, remainingOf(goal)),
  };
}

/** The answers after one answer to `proposal`; `all` closes the income ("Diesen Monat nicht", or the last goal). */
export function answered(
  answers: ProposalAnswers,
  proposal: Proposal,
  all: boolean,
): ProposalAnswers {
  const same = answers.proposalIncomeId === proposal.incomeId;
  return {
    proposalIncomeId: proposal.incomeId,
    answeredGoalIds: [...(same ? answers.answeredGoalIds : []), proposal.goalId],
    answeredIncomeId: all ? proposal.incomeId : answers.answeredIncomeId,
    answeredMonth: monthOf(proposal.incomeDate),
  };
}

export interface RestOffer {
  incomeId: string;
  amountMinor: number;
  /** The two goals nearest to their target, at most. */
  goalIds: string[];
}

/** The rest of the period (stored on the device that settled the income), offered once for that income. */
export function restFor(p: {
  income: { id: string } | null;
  rest: number;
  goals: readonly ProposalGoal[];
  currency: string;
  /** The income whose rest was already answered on this device. */
  answeredIncomeId?: string;
}): RestOffer | undefined {
  if (!p.income || p.rest <= 0 || p.answeredIncomeId === p.income.id) return undefined;
  const goals = nearestGoals(p.goals, p.currency).slice(0, 2);
  if (goals.length === 0) return undefined;
  return { incomeId: p.income.id, amountMinor: p.rest, goalIds: goals.map((g) => g.id) };
}

/** The month the plan reaches the goal, as the COPY line wants it. */
export type PlanWhen =
  { kind: 'thisMonth' } | { kind: 'month'; month: string } | { kind: 'year'; month: string };

/** Within the next twelve months the month's name is enough ("im Februar"); beyond, the year follows. */
export function planWhen(reachedOn: string, today: string): PlanWhen {
  const a = monthOf(today);
  const b = monthOf(reachedOn);
  if (a === b) return { kind: 'thisMonth' };
  const months =
    (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 +
    Number(b.slice(5, 7)) -
    Number(a.slice(5, 7));
  return months <= 11 ? { kind: 'month', month: b } : { kind: 'year', month: b };
}

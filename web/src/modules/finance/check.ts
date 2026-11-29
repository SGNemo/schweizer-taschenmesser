/**
 * "Geht das?" (CONCEPT §4, handoff 02): what is free after one expense. No arithmetic on free money of its own – it
 * runs `free.ts` once as it is and once with one hypothetical expense of the amount today, and compares. Pure.
 */
import type { Stored } from '@/core/db/types';
import type { MoneyRow } from '@/core/modules/types';
import { currencyOf } from '@/core/money';
import { accountCounts, computeFree, type FreeInput, type FreeResult } from './free';
import type { Transaction } from './schema';

export type CheckAnswer = 'today' | 'week' | 'horizon' | 'over' | 'waiting';

export interface CheckResult {
  answer: CheckAnswer;
  /** Heute after the expense, never below 0. */
  todayAfter: number;
  /** Diese Woche after the expense, never below 0. */
  weekAfter: number;
  /** Noch frei until the horizon after the expense (may be below 0). */
  freeAfter: number;
  /** "over" (or waiting above what is there): how much is missing. */
  missingMinor?: number;
  /** Waiting state: what is still there afterwards, never below 0. */
  stillAfter?: number;
  /** With a budget for the category: what is left of it afterwards (below 0 = over). */
  budgetAfterMinor?: number;
  /** The result before the expense (for the horizon date and the income name). */
  before: FreeResult;
}

/** The hypothetical booking's id: never stored. */
const PROBE_ID = 'check-probe';

/** Where the hypothetical expense lands: the card's account if it counts, else the first counting account. */
function probeAccount(input: FreeInput, accountId?: string): string | undefined {
  const counting = input.accounts.filter(
    (a) => accountCounts(a) && currencyOf(a) === input.currency,
  );
  return (counting.find((a) => a.id === accountId) ?? counting[0])?.id;
}

export function checkAfford(
  input: FreeInput,
  amountMinor: number,
  opts: { accountId?: string; budget?: Extract<MoneyRow, { kind: 'budget' }> } = {},
): CheckResult | undefined {
  if (!Number.isInteger(amountMinor) || amountMinor < 1) return undefined;
  const before = computeFree(input);
  const accountId = probeAccount(input, opts.accountId);
  if (before.state === 'noAccount' || !accountId) return undefined;
  const probe = {
    id: PROBE_ID,
    createdAt: 0,
    updatedAt: 0,
    deviceId: '',
    deletedAt: null,
    _f: {},
    accountId,
    kind: 'expense',
    amountMinor,
    date: input.today,
  } as unknown as Stored<Transaction>;
  const after = computeFree({ ...input, txs: [...input.txs, probe] });
  const budget =
    opts.budget !== undefined ? { budgetAfterMinor: opts.budget.remainingMinor - amountMinor } : {};
  const base = {
    todayAfter: after.todayMinor,
    weekAfter: after.weekMinor,
    freeAfter: after.freeMinor,
    before,
    ...budget,
  };
  if (before.state === 'waiting') {
    const there = before.stillThereMinor ?? 0;
    return {
      ...base,
      answer: 'waiting',
      stillAfter: Math.max(0, there - amountMinor),
      ...(amountMinor > there ? { missingMinor: amountMinor - there } : {}),
    };
  }
  if (amountMinor <= before.todayMinor) return { ...base, answer: 'today' };
  if (amountMinor <= before.weekMinor) return { ...base, answer: 'week' };
  if (amountMinor <= before.freeMinor) return { ...base, answer: 'horizon' };
  // What the horizon row shows below zero, as a positive amount ("Es fehlen …").
  return { ...base, answer: 'over', missingMinor: -after.freeMinor };
}

/** Button weights of the sheet: "Ausgeben und buchen" is primary only when it fits today and values show. */
export function checkButtons(
  answer: CheckAnswer | undefined,
  hidden: boolean,
): { spend: 'primary' | 'secondary'; think: 'secondary'; close: 'ghost' } {
  return {
    spend: answer === 'today' && !hidden ? 'primary' : 'secondary',
    think: 'secondary',
    close: 'ghost',
  };
}

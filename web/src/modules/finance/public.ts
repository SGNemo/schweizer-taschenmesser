/**
 * Read-only API for modules that are allowed to look at finance data (budgets).
 * Everything else must use the event bus or manifest contributions.
 */
import { notDeleted } from '@/core/db/repo';
import { compareText } from '@/core/i18n/format';
import { monthOf } from '@/core/time/dates';
import { currencyOf, DEFAULT_CURRENCY } from '@/core/money';
import { accountRepo, categoryRepo, transactionRepo } from './repo';
import { today as todayStr } from '@/core/time/dates';
import { getMeta } from '@/core/db/metaKv';
import type { FreeResult } from './free';
import { accountCounts, mainIncomeOf } from './free';
import { incomeCategoryName, incomeName } from './incomeName';
import { loadFree } from './freeData';
import { lastArrivedIncomeOf, PERIOD_REST_KEY, type StoredPeriodRest } from './income';
import {
  categoryParts,
  currenciesOf,
  isTransfer,
  nextRepeatDate,
  occurrenceDue,
  seriesAnchor,
  seriesAnchors,
  sortAccounts,
} from './logic';

export type { FreeResult };

/** "Noch frei" in the main currency – the `free.ts` result (for Budgets). */
export async function freeToSpend(today?: string): Promise<FreeResult> {
  return (await loadFree(today ?? todayStr())).free;
}

/** The accounts of the main currency (or every one) with whether they count towards spending, and their currency. */
export async function listAccounts(
  /** Every currency, not only the main one (Budgets names a goal's account in another currency). */
  opts: { allCurrencies?: boolean } = {},
): Promise<{ id: string; name: string; counts: boolean; currency: string }[]> {
  const accounts = sortAccounts(await accountRepo.active().toArray());
  const main = currenciesOf(accounts)[0];
  return accounts
    .filter((a) => opts.allCurrencies || currencyOf(a) === main)
    .map((a) => ({ id: a.id, name: a.name, counts: accountCounts(a), currency: currencyOf(a) }));
}

/** The main income's last settled occurrence, or null. */
export const lastArrivedIncome = (): Promise<{ id: string; date: string } | null> =>
  lastArrivedIncomeOf();

/**
 * max(0, Noch frei) just before the main income was last settled on this device (device-local); 0 when none, and 0
 * when the last arrived income was settled elsewhere (an older stored rest belongs to an earlier income).
 */
export async function periodRest(): Promise<number> {
  const stored = await getMeta<StoredPeriodRest>(PERIOD_REST_KEY);
  if (!stored) return 0;
  const last = await lastArrivedIncomeOf();
  return last && last.id === stored.incomeId ? stored.minor : 0;
}

/** `{income}` (COPY head) for a sentence start: the main income's category name, default „Gehalt“. */
export async function mainIncomeName(): Promise<string> {
  const [accounts, txs, categories] = await Promise.all([
    accountRepo.active().toArray(),
    transactionRepo.active().toArray(),
    categoryRepo.active().toArray(),
  ]);
  const main = mainIncomeOf(accounts, txs, currenciesOf(accounts)[0]);
  return incomeName(incomeCategoryName(main?.head.categoryId, categories), true);
}

export interface ExpenseCategory {
  id: string;
  name: string;
  /** Parent category (one level); budgets for the parent include its children. */
  parentId?: string;
}

export async function listExpenseCategories(): Promise<ExpenseCategory[]> {
  return (await categoryRepo.active().toArray())
    .filter((c) => c.kind === 'expense')
    .map(({ id, name, parentId }) => ({ id, name, ...(parentId ? { parentId } : {}) }))
    .sort((a, b) => compareText(a.name, b.name));
}

/**
 * Expenses (cents) of a month ('YYYY-MM') per category id; uncategorised bookings use the key ''.
 * Only accounts in `currency` (default euro) count: nothing is converted. With `until`
 * ('YYYY-MM-DD'), only bookings dated on or before that day count (the budget forecast's run rate
 * leaves bookings entered ahead of time out and counts them as planned).
 */
export async function expensesByCategory(
  month: string,
  currency: string = DEFAULT_CURRENCY,
  until?: string,
): Promise<Map<string, number>> {
  const sums = new Map<string, number>();
  const accountIds = new Set(
    (await accountRepo.active().toArray())
      .filter((a) => currencyOf(a) === currency)
      .map((a) => a.id),
  );
  // Only the month's bookings are read (index `date`), not the whole table.
  const inMonth = await transactionRepo.table
    .where('date')
    .between(`${month}-01`, `${month}-31`, true, true)
    .filter(notDeleted)
    .toArray();
  for (const tx of inMonth) {
    if (
      tx.kind !== 'expense' ||
      isTransfer(tx) ||
      monthOf(tx.date) !== month ||
      (until !== undefined && tx.date > until) ||
      !accountIds.has(tx.accountId)
    )
      continue;
    // A split booking counts per part; transfers between own accounts are no expense.
    for (const part of categoryParts(tx)) {
      const key = part.categoryId ?? '';
      sums.set(key, (sums.get(key) ?? 0) + part.amountMinor);
    }
  }
  return sums;
}

/**
 * Expenses (cents) per category id that are already planned between `from` and `to` (inclusive)
 * by repeating bookings that have not been booked yet. Budgets add them to the spending so far
 * for the forecast to the end of the period. Uncategorised ones use the key ''.
 */
export async function plannedExpensesByCategory(
  from: string,
  to: string,
  currency: string = DEFAULT_CURRENCY,
): Promise<Map<string, number>> {
  const sums = new Map<string, number>();
  const accountIds = new Set(
    (await accountRepo.active().toArray())
      .filter((a) => currencyOf(a) === currency)
      .map((a) => a.id),
  );
  const txs = await transactionRepo.active().toArray();
  const anchors = seriesAnchors(txs);
  for (const head of txs) {
    if (!head.repeat || head.kind !== 'expense' || !accountIds.has(head.accountId)) continue;
    const anchor = seriesAnchor(head, anchors);
    let date = occurrenceDue(head);
    for (let i = 0; i < 60; i++) {
      date = nextRepeatDate(date, head.repeat, anchor);
      if (date > to) break;
      if (date < from) continue;
      for (const part of categoryParts(head)) {
        const key = part.categoryId ?? '';
        sums.set(key, (sums.get(key) ?? 0) + part.amountMinor);
      }
    }
  }
  return sums;
}

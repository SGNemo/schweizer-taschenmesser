/**
 * Booking an expense the way the card "Geld" does (CONCEPT §3): today, on the card's account (the last one an expense
 * was recorded on from the card, else the first that counts), one undoable action. The card's capture row and
 * "Ausgeben und buchen" in "Geht das?" both book through here; `useCardConfirmation` lets the sheet hand the booking
 * to the card, which shows its confirmation row.
 */
import { create } from 'zustand';
import { getMeta, setMeta } from '@/core/db/metaKv';
import type { Stored } from '@/core/db/types';
import { currencyOf } from '@/core/money';
import { today } from '@/core/time/now';
import { undoable } from '@/core/undo';
import { accountCounts } from './free';
import { sortAccounts } from './logic';
import { transactionRepo } from './repo';
import type { Account } from './schema';
import { tFinance } from '@/strings.finance';

export const CARD_ACCOUNT_KEY = 'finance.cardAccount';

/** The account the card books on: the remembered one if it still counts, else the first that counts. */
export async function cardAccountId(
  accounts: readonly Stored<Account>[],
  currency: string,
): Promise<string | undefined> {
  const counting = sortAccounts([...accounts]).filter(
    (a) => accountCounts(a) && currencyOf(a) === currency,
  );
  const remembered = await getMeta<string>(CARD_ACCOUNT_KEY);
  return counting.find((a) => a.id === remembered)?.id ?? counting[0]?.id ?? accounts[0]?.id;
}

export interface Recorded {
  id: string;
  /** The undo journal's entry of this booking. */
  undoId?: number;
  amountMinor: number;
  categoryId?: string;
}

export async function recordExpense(o: {
  accounts: readonly Stored<Account>[];
  currency: string;
  amountMinor: number;
  payee?: string;
  categoryId?: string;
  /** The day of the payment (a suggestion from a notification); the card books today. */
  date?: string;
}): Promise<Recorded | undefined> {
  const accountId = await cardAccountId(o.accounts, o.currency);
  if (!accountId) return undefined;
  // One undoable action: "Rückgängig" in the row and Ctrl+Z take the same booking back (A11Y §3).
  const { result: created, entry } = await undoable(tFinance.capture.submit, () =>
    transactionRepo.create({
      accountId,
      kind: 'expense',
      amountMinor: o.amountMinor,
      date: o.date ?? today(),
      ...(o.payee ? { payee: o.payee } : {}),
      ...(o.categoryId ? { categoryId: o.categoryId } : {}),
    }),
  );
  await setMeta(CARD_ACCOUNT_KEY, accountId);
  return {
    id: created.id,
    undoId: entry?.id,
    amountMinor: o.amountMinor,
    ...(o.categoryId ? { categoryId: o.categoryId } : {}),
  };
}

/** A booking from "Geht das?" the card shows as its confirmation row (taken once by the card's capture row). */
export const useCardConfirmation = create<{
  pending: (Recorded & { text: string }) | null;
  hand(r: Recorded & { text: string }): void;
  take(): (Recorded & { text: string }) | null;
}>((set, get) => ({
  pending: null,
  hand: (r) => set({ pending: r }),
  take: () => {
    const p = get().pending;
    if (p) set({ pending: null });
    return p;
  },
}));

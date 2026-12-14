/**
 * "Buchen" and "Verwerfen" of a payment suggestion (package 5). "Buchen" books like the card's capture (`record.ts`:
 * the card's account, category guessed from the merchant, payee = merchant, date = the payment's day); the booking keeps
 * nothing else of the notification – no source app. Both are undoable: the suggestion comes back at its place.
 */
import { undoEntry } from '@/core/undo';
import type { Stored } from '@/core/db/types';
import { guessCategory } from '../capture';
import { recordExpense, type Recorded } from '../record';
import { loadRules } from '../rulesStore';
import type { Account, Category, Transaction } from '../schema';
import {
  readSuggestions,
  removeSuggestion,
  restoreSuggestion,
  type Suggestion,
} from './suggestions';

export interface BookContext {
  accounts: readonly Stored<Account>[];
  categories: readonly Stored<Category>[];
  txs: readonly Stored<Transaction>[];
  currency: string;
}

export interface Booked {
  recorded: Recorded;
  index: number;
}

export async function bookSuggestion(s: Suggestion, ctx: BookContext): Promise<Booked | undefined> {
  const index = (await readSuggestions()).findIndex((x) => x.id === s.id);
  if (index < 0) return undefined;
  const categoryId = guessCategory(s.merchant, {
    rules: await loadRules(),
    txs: ctx.txs,
    categoryIds: new Set(ctx.categories.filter((c) => c.kind === 'expense').map((c) => c.id)),
  });
  const recorded = await recordExpense({
    accounts: ctx.accounts,
    currency: ctx.currency,
    amountMinor: s.amountMinor,
    payee: s.merchant,
    date: s.day,
    ...(categoryId ? { categoryId } : {}),
  });
  if (!recorded) return undefined;
  await removeSuggestion(s.id);
  return { recorded, index };
}

/** "Rückgängig" of "Buchen": the booking goes (undo journal), the suggestion comes back. */
export async function unbookSuggestion(s: Suggestion, booked: Booked): Promise<boolean> {
  const ok = booked.recorded.undoId === undefined ? false : await undoEntry(booked.recorded.undoId);
  if (ok) await restoreSuggestion(s, booked.index);
  return ok;
}

export async function dismissSuggestion(s: Suggestion): Promise<number> {
  const index = (await readSuggestions()).findIndex((x) => x.id === s.id);
  await removeSuggestion(s.id);
  return index;
}

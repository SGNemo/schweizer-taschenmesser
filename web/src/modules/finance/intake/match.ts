/**
 * Matching of an imported bank file against what is stored (CONCEPT-INTAKE §2): per row the first case that fits
 * wins, so nothing is booked twice and the user's own entries are joined instead of doubled. Pure: every input is
 * passed in, nothing is read or written here.
 *
 * 1 same `bankRef` on the account (live → known; deleted by the last undo → restored; deleted otherwise → shown
 *   unticked) · 2 today's dedupe key · 3 the main income's next occurrence · 4 a planned booking (series occurrence,
 *   subscription or invoice booking) · 5 an own booking · 6 a subscription charge · 7 an open invoice · 8 new.
 */
import type { BankTransaction } from '@/core/io/bank';
import type { Stored } from '@/core/db/types';
import { daysBetween } from '@/core/time/dates';
import { chargeCovered, paidByBooking, type FreeCharge, type FreeInvoice } from '../free';
import { occurrenceDue } from '../logic';
import { normalizePayee } from '../rules';
import type { Transaction } from '../schema';
import { isKeyRef } from './bankRef';

export interface MatchRow {
  tx: BankTransaction;
  /** `refOf(tx, n)`: the bank's reference or the `key:` hash. */
  ref: string;
  /** Today's dedupe key of the target account with its occurrence number (`accountKey(account, bankDedupeKey(tx)#n)`). */
  key: string;
}

export interface MatchInput {
  rows: readonly MatchRow[];
  /** Every booking, tombstones included (a deleted one is told apart by `deletedAt`). */
  txs: readonly Stored<Transaction>[];
  accountId: string;
  /** The last import undone on this device: every id it created, restored or settled. */
  lastUndone?: { batchId: string; ids: readonly string[] };
  /** The main income: its series root, head and next occurrence that has not arrived. */
  main?: { root: string; due: string; head: Stored<Transaction> };
  charges: readonly FreeCharge[];
  invoices: readonly FreeInvoice[];
  /** Today's keys of the live bookings (`existingKeys`), for case 2. */
  liveKeys: ReadonlySet<string>;
}

export type MatchResult =
  /** Known by its reference; `deletedId`: a deleted booking (shown unticked, ticking restores it). */
  | { case: 1; deletedId?: string }
  | { case: 2 }
  /** Settles the main income's occurrence `due`; `ask`: the amount differs by more than 10 %. */
  | { case: 3; root: string; due: string; ask: boolean }
  /** Joins the planned booking `joinId`; `ask`: an expense with another amount (starts unticked). */
  | { case: 4; joinId: string; ask: boolean }
  | { case: 5; joinId: string }
  | { case: 6; subscriptionId: string; restoreId?: string }
  | { case: 7; invoiceId: string; restoreId?: string }
  | { case: 8; restoreId?: string };

const JOIN_DAYS_PLANNED = 5;
const JOIN_DAYS_OWN = 3;

const kindOf = (tx: Pick<BankTransaction, 'amountMinor'>): Transaction['kind'] =>
  tx.amountMinor < 0 ? 'expense' : 'income';

/** The first word (3+ letters) of a payee, folded like the bank rules ("Bäckerei" → "backerei"). */
function payeeWord(payee: string | undefined): string | undefined {
  return normalizePayee(payee ?? '')
    .split(' ')
    .find((w) => w.length >= 3);
}

/** Is the word of `payee` contained, as a whole word, in the bank's payee and purpose? */
function wordIn(
  row: Pick<BankTransaction, 'payee' | 'purpose'>,
  payee: string | undefined,
): boolean {
  const word = payeeWord(payee);
  return (
    word !== undefined && ` ${normalizePayee(`${row.payee} ${row.purpose}`)} `.includes(` ${word} `)
  );
}

/**
 * Case 5's predicate: an own booking `b` stands for the bank row – same kind and amount, its payee (if any) in the
 * row's text, at most three days apart. The days apart, or `undefined`. Package 5 uses it too: a payment suggestion
 * (as the row) is covered by an imported or typed booking.
 */
export function ownFits(
  b: Pick<Transaction, 'kind' | 'amountMinor' | 'date' | 'payee'>,
  row: Pick<BankTransaction, 'amountMinor' | 'date' | 'payee' | 'purpose'>,
): number | undefined {
  if (b.kind !== kindOf(row) || b.amountMinor !== Math.abs(row.amountMinor)) return undefined;
  if (b.payee?.trim() && !wordIn(row, b.payee)) return undefined;
  const d = Math.abs(daysBetween(b.date, row.date));
  return d <= JOIN_DAYS_OWN ? d : undefined;
}

/** Cases 4 and 5 take only bookings without a reference – or with a `key:` one, when the row has a real one. */
const joinable = (b: Stored<Transaction>, row: MatchRow): boolean =>
  !b.bankRef || (isKeyRef(b.bankRef) && !isKeyRef(row.ref));

const isPlanned = (b: Pick<Transaction, 'repeatOf' | 'sourceRef'>): boolean =>
  Boolean(b.repeatOf) ||
  Boolean(b.sourceRef?.startsWith('subscription:') || b.sourceRef?.startsWith('invoice:'));

/** The row as a booking, for the subscription and invoice predicates of `free.ts`. */
const asBooking = (tx: BankTransaction) => ({
  kind: kindOf(tx),
  amountMinor: Math.abs(tx.amountMinor),
  date: tx.date,
  payee: tx.payee,
  note: tx.purpose,
});

/**
 * Pairs rows with candidates, nearest date first (two equal coffees: each row takes the booking of its own day);
 * every row and every candidate at most once.
 */
function assign<T>(
  open: readonly number[],
  candidates: readonly T[],
  fits: (row: number, c: T) => number | undefined,
): Map<number, T> {
  const pairs: { row: number; c: T; d: number; ci: number }[] = [];
  for (const row of open)
    candidates.forEach((c, ci) => {
      const d = fits(row, c);
      if (d !== undefined) pairs.push({ row, c, d, ci });
    });
  pairs.sort((a, b) => a.d - b.d || a.row - b.row || a.ci - b.ci);
  const out = new Map<number, T>();
  const used = new Set<number>();
  for (const p of pairs) {
    if (out.has(p.row) || used.has(p.ci)) continue;
    out.set(p.row, p.c);
    used.add(p.ci);
  }
  return out;
}

export function matchRows(input: MatchInput): MatchResult[] {
  const { rows, accountId } = input;
  const results: (MatchResult | undefined)[] = rows.map(() => undefined);
  const onAccount = input.txs.filter((b) => b.accountId === accountId && !b.transferId);
  const undone = new Set(input.lastUndone?.ids ?? []);
  /** Restores per row (case 1 by the last undo); the row still goes through its case. */
  const restore = new Map<number, string>();

  // 1 – the reference, live or deleted; one record per reference. Transfers count here too: a giro row booked as a
  // transfer to PayPal (`intake/paypal.ts`) carries its reference like every imported row.
  const byRef = new Map<string, Stored<Transaction>[]>();
  for (const b of input.txs.filter((x) => x.accountId === accountId))
    if (b.bankRef) byRef.set(b.bankRef, [...(byRef.get(b.bankRef) ?? []), b]);
  const takenRestore = new Set<string>();
  rows.forEach((row, i) => {
    const same = byRef.get(row.ref);
    if (!same) return;
    if (same.some((b) => b.deletedAt === null)) return (results[i] = { case: 1 });
    // A salary occurrence (`rep-…`) comes back only through case 3 (`settleIncome` hands the series on).
    const back = same.find(
      (b) => undone.has(b.id) && !takenRestore.has(b.id) && !b.id.startsWith('rep-'),
    );
    if (back) {
      takenRestore.add(back.id);
      restore.set(i, back.id);
      return;
    }
    // The salary settle of the undone import: the row goes through case 3 again.
    if (same.some((b) => undone.has(b.id) && b.id.startsWith('rep-'))) return;
    results[i] = { case: 1, deletedId: same[0]!.id };
  });

  // 2 – today's key, for every row (bookings from before the reference existed).
  rows.forEach((row, i) => {
    if (!results[i] && !restore.has(i) && input.liveKeys.has(row.key)) results[i] = { case: 2 };
  });

  const live = onAccount.filter((b) => b.deletedAt === null);
  const open = () => rows.map((_, i) => i).filter((i) => !results[i]);

  // 3 – the main income's oldest occurrence that has not arrived, due or not yet due.
  const main = input.main;
  if (main && main.head.accountId === accountId) {
    const income = assign(open(), [main], (i, m) => {
      const tx = rows[i]!.tx;
      if (kindOf(tx) !== 'income' || !wordIn(tx, m.head.payee)) return undefined;
      const d = Math.abs(daysBetween(m.due, tx.date));
      return d <= JOIN_DAYS_PLANNED ? d : undefined;
    });
    for (const [i, m] of income) {
      const amount = Math.abs(rows[i]!.tx.amountMinor);
      // More than 10 % off: the preview asks (integer cents: |a − b| · 10 > b).
      const ask = Math.abs(amount - m.head.amountMinor) * 10 > m.head.amountMinor;
      // The occurrence's id is fixed: `settleIncome` restores an undone settle's tombstone, never doubles it.
      results[i] = { case: 3, root: m.root, due: m.due, ask };
    }
  }

  // 4 – a planned booking of the same series, subscription or invoice.
  const planned = live.filter((b) => isPlanned(b));
  const joined4 = assign(
    open().filter((i) => !restore.has(i)),
    planned,
    (i, b) => {
      const row = rows[i]!;
      if (b.kind !== kindOf(row.tx) || !joinable(b, row) || !wordIn(row.tx, b.payee))
        return undefined;
      const d = Math.abs(daysBetween(occurrenceDue(b), row.tx.date));
      return d <= JOIN_DAYS_PLANNED ? d : undefined;
    },
  );
  for (const [i, b] of joined4) {
    const ask = b.kind === 'expense' && b.amountMinor !== Math.abs(rows[i]!.tx.amountMinor);
    results[i] = { case: 4, joinId: b.id, ask };
  }

  // 5 – an own booking: same amount, ±3 days, its payee (if any) in the bank's text; nearest date.
  const own = live.filter((b) => !isPlanned(b));
  const joined5 = assign(
    open().filter((i) => !restore.has(i)),
    own,
    (i, b) => {
      const row = rows[i]!;
      return joinable(b, row) ? ownFits(b, row.tx) : undefined;
    },
  );
  for (const [i, b] of joined5) results[i] = { case: 5, joinId: b.id };

  // 6 – a subscription charge nothing stands for yet; 7 – an open invoice paid by this booking; 8 – new.
  const charges = input.charges.filter((c) => !chargeCovered(c, live));
  const usedCharge = new Set<number>();
  const usedInvoice = new Set<string>();
  for (const i of open()) {
    const booking = asBooking(rows[i]!.tx);
    const restoreId = restore.get(i);
    const extra = restoreId ? { restoreId } : {};
    const ci = charges.findIndex((c, n) => !usedCharge.has(n) && chargeCovered(c, [booking]));
    if (ci >= 0) {
      usedCharge.add(ci);
      results[i] = { case: 6, subscriptionId: charges[ci]!.subscriptionId, ...extra };
      continue;
    }
    const invoice = input.invoices.find((v) => !usedInvoice.has(v.id) && paidByBooking(v, booking));
    if (invoice) {
      usedInvoice.add(invoice.id);
      results[i] = { case: 7, invoiceId: invoice.id, ...extra };
      continue;
    }
    results[i] = { case: 8, ...extra };
  }
  return results as MatchResult[];
}

/**
 * PayPal between the giro and the PayPal account. PayPal pays a purchase from the bank account; the giro statement
 * shows that debit as "PayPal …", the PayPal file shows the merchant. Booked as spending twice, every purchase would
 * count twice. So once a PayPal account is known, a giro row that pays PayPal (or a payout from PayPal) is a transfer
 * between the two accounts – the spending is the PayPal file's merchant row. Without a PayPal account nothing changes.
 *
 * The PayPal account: the one the last PayPal file went to on this device (`_meta`, written on "Übernehmen"), else
 * the one account whose name says "PayPal".
 */
import type { BankTransaction } from '@/core/io/bank';
import { getMeta, setMeta } from '@/core/db/metaKv';
import type { Stored } from '@/core/db/types';
import type { Account, Transaction } from '../schema';

export const PAYPAL_ACCOUNT_KEY = 'finance.paypalAccount';

type Database = NonNullable<Parameters<typeof getMeta>[1]>;

const PAYPAL = /\bpaypal\b/i;

/** A bank row that moves money between the account and PayPal: "PayPal" in the payee or the purpose. */
export const isPaypalRow = (tx: Pick<BankTransaction, 'payee' | 'purpose'>): boolean =>
  PAYPAL.test(tx.payee) || PAYPAL.test(tx.purpose);

/** The PayPal account among the live accounts, or undefined. */
export function paypalAccountOf<A extends Pick<Stored<Account>, 'id' | 'name'>>(
  accounts: readonly A[],
  remembered: string | undefined,
): A | undefined {
  const known = accounts.find((a) => a.id === remembered);
  if (known) return known;
  const named = accounts.filter((a) => PAYPAL.test(a.name));
  return named.length === 1 ? named[0] : undefined;
}

export const loadPaypalAccount = (database?: Database): Promise<string | undefined> =>
  getMeta<string>(PAYPAL_ACCOUNT_KEY, database);

export const rememberPaypalAccount = (id: string, database?: Database): Promise<void> =>
  setMeta(PAYPAL_ACCOUNT_KEY, id, database);

/** The transfer id of a giro row: derived from its reference, so a re-import finds the same pair. */
export const paypalTransferId = (bankRef: string): string => `pp-${bankRef}`;

/** The id of the PayPal account's half, derived from the giro half's id. */
export const paypalHalfId = (bookingId: string): string => `${bookingId}-pp`;

/** The PayPal account's half of a giro transfer row: the other direction, same amount, day, note and transfer id. */
export function paypalHalf(giro: Transaction, paypalAccountId: string): Transaction {
  return {
    accountId: paypalAccountId,
    kind: giro.kind === 'expense' ? 'income' : 'expense',
    amountMinor: giro.amountMinor,
    date: giro.date,
    ...(giro.note ? { note: giro.note } : {}),
    ...(giro.transferId ? { transferId: giro.transferId } : {}),
  };
}

/** Shared fixtures of the "Noch frei" tables (free.test.ts, check.test.ts). All data invented, amounts in cents. */
import type { Stored } from '@/core/db/types';
import type { Reserve } from '@/core/modules/types';
import type { FreeCharge, FreeInput, FreeInvoice } from '../free';
import type { Account, Transaction } from '../schema';

export const sync = { createdAt: 1, updatedAt: 1, deviceId: 'd', deletedAt: null, _f: {} } as const;

export type AccSpec = {
  id: string;
  name: string;
  kind?: Account['kind'];
  balance: number;
  counts?: boolean;
  currency?: string;
};
export type TxSpec = Partial<Transaction> & {
  id: string;
  accountId: string;
  amountMinor: number;
  date: string;
};

export const tx = (s: TxSpec): Stored<Transaction> =>
  ({ kind: 'expense', ...sync, ...s }) as Stored<Transaction>;

/** Accounts hold `balance` on `today` after the base bookings; `extra` bookings come on top. */
export function scenario(o: {
  today: string;
  accounts: AccSpec[];
  base?: TxSpec[];
  extra?: TxSpec[];
  charges?: FreeCharge[];
  invoices?: FreeInvoice[];
  reserves?: Reserve[];
  weekStart?: 1 | 7;
}): FreeInput {
  const base = (o.base ?? []).map(tx);
  const accounts = o.accounts.map((a) => {
    const sum = base
      .filter((t) => t.accountId === a.id && t.date <= o.today)
      .reduce((s, t) => s + (t.kind === 'income' ? t.amountMinor : -t.amountMinor), 0);
    return {
      ...sync,
      id: a.id,
      name: a.name,
      order: 0,
      openingBalanceMinor: a.balance - sum,
      ...(a.kind ? { kind: a.kind } : {}),
      ...(a.counts !== undefined ? { counts: a.counts } : {}),
      ...(a.currency ? { currency: a.currency } : {}),
    } as Stored<Account>;
  });
  return {
    today: o.today,
    weekStart: o.weekStart ?? 1,
    accounts,
    txs: [...base, ...(o.extra ?? []).map(tx)],
    charges: o.charges ?? [],
    invoices: o.invoices ?? [],
    reserves: o.reserves ?? [],
    currency: 'EUR',
  };
}

export const eur = (n: number) => Math.round(n * 100);
export const charge = (
  subscriptionId: string,
  name: string,
  amount: number,
  date: string,
): FreeCharge => ({
  subscriptionId,
  name,
  amountMinor: eur(amount),
  currency: 'EUR',
  date,
});
export const invoice = (
  id: string,
  payee: string,
  amount: number,
  dueDate: string,
  date: string,
  reference?: string,
): FreeInvoice => ({
  id,
  payee,
  amountMinor: eur(amount),
  currency: 'EUR',
  dueDate,
  date,
  reference,
});

export const GIRO = {
  id: 'giro',
  name: 'Girokonto',
  kind: 'checking' as const,
  balance: eur(1034.3),
};
export const CASH = { id: 'cash', name: 'Bargeld', kind: 'cash' as const, balance: eur(35) };
export const SAVE = { id: 'save', name: 'Sparkonto', kind: 'savings' as const, balance: eur(2750) };
export const salary = (
  due: string,
  amount = 2400,
  id = 'sal',
  repeat: Transaction['repeat'] = 'monthly',
): TxSpec => ({
  id: `rep-${id}-${due}`,
  accountId: 'giro',
  kind: 'income',
  amountMinor: eur(amount),
  date: due,
  repeat,
  repeatOf: id,
  payee: 'Arbeitgeber',
});
export const E1_CHARGES = [
  charge('streamly', 'Streamly', 12.99, '2026-11-15'),
  charge('fitwerk', 'Fitwerk', 29.9, '2026-11-20'),
  charge('wolke', 'Wolkenplatz', 2.99, '2026-11-28'),
  charge('streamly', 'Streamly', 12.99, '2026-12-15'),
];
export const E1_INVOICES = [
  invoice('rad', 'Radladen Kette & Co', 45, '2026-11-10', '2026-11-01', 'RE-0815'),
  invoice('stw', 'Stadtwerke Musterstadt', 86.4, '2026-11-17', '2026-11-03'),
  invoice('zahn', 'Zahnarzt Dr. Beispiel', 120, '2026-11-24', '2026-11-05'),
];
export const E1_RESERVES: Reserve[] = [
  { goalId: 'rad', accountId: 'giro', amountMinor: eur(80), currency: 'EUR' },
  { goalId: 'urlaub', accountId: 'save', amountMinor: eur(790), currency: 'EUR' },
];
export const TODAY1 = '2026-11-12';

export function e1(o: Partial<Parameters<typeof scenario>[0]> = {}) {
  return scenario({
    today: TODAY1,
    accounts: [GIRO, CASH, SAVE],
    base: [salary('2026-11-01')],
    charges: E1_CHARGES,
    invoices: E1_INVOICES,
    reserves: E1_RESERVES,
    ...o,
  });
}

export function e2(today: string, extra: TxSpec[] = []) {
  return scenario({
    today,
    accounts: [{ id: 'giro', name: 'Girokonto', kind: 'checking', balance: eur(212.4) }],
    base: [salary('2026-10-15')],
    extra,
    invoices: [invoice('stw', 'Stadtwerke Musterstadt', 86.4, '2026-11-12', '2026-11-01')],
  });
}

/**
 * The formula "Noch frei" as a table (docs/design/finance-saving/handoff/01-free-card.md "Tests", CONCEPT §1.4,
 * PROPOSAL §1 examples). Every amount in cents; all data invented.
 */
import { describe, expect, it } from 'vitest';
import type { Stored } from '@/core/db/types';
import type { Reserve } from '@/core/modules/types';
import {
  computeFree,
  paidByBooking,
  periodRestAt,
  type FreeCharge,
  type FreeInput,
  type FreeInvoice,
} from '../free';
import type { Account, Transaction } from '../schema';

const sync = { createdAt: 1, updatedAt: 1, deviceId: 'd', deletedAt: null, _f: {} } as const;

type AccSpec = {
  id: string;
  name: string;
  kind?: Account['kind'];
  balance: number;
  counts?: boolean;
  currency?: string;
};
type TxSpec = Partial<Transaction> & {
  id: string;
  accountId: string;
  amountMinor: number;
  date: string;
};

const tx = (s: TxSpec): Stored<Transaction> =>
  ({ kind: 'expense', ...sync, ...s }) as Stored<Transaction>;

/** Accounts hold `balance` on `today` after the base bookings; `extra` bookings come on top. */
function scenario(o: {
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

const eur = (n: number) => Math.round(n * 100);
const charge = (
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
const invoice = (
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

const GIRO = { id: 'giro', name: 'Girokonto', kind: 'checking' as const, balance: eur(1034.3) };
const CASH = { id: 'cash', name: 'Bargeld', kind: 'cash' as const, balance: eur(35) };
const SAVE = { id: 'save', name: 'Sparkonto', kind: 'savings' as const, balance: eur(2750) };
const salary = (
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
const E1_CHARGES = [
  charge('streamly', 'Streamly', 12.99, '2026-11-15'),
  charge('fitwerk', 'Fitwerk', 29.9, '2026-11-20'),
  charge('wolke', 'Wolkenplatz', 2.99, '2026-11-28'),
  charge('streamly', 'Streamly', 12.99, '2026-12-15'),
];
const E1_INVOICES = [
  invoice('rad', 'Radladen Kette & Co', 45, '2026-11-10', '2026-11-01', 'RE-0815'),
  invoice('stw', 'Stadtwerke Musterstadt', 86.4, '2026-11-17', '2026-11-03'),
  invoice('zahn', 'Zahnarzt Dr. Beispiel', 120, '2026-11-24', '2026-11-05'),
];
const E1_RESERVES: Reserve[] = [
  { goalId: 'rad', accountId: 'giro', amountMinor: eur(80), currency: 'EUR' },
  { goalId: 'urlaub', accountId: 'save', amountMinor: eur(790), currency: 'EUR' },
];
const TODAY1 = '2026-11-12';

function e1(o: Partial<Parameters<typeof scenario>[0]> = {}) {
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

function e2(today: string, extra: TxSpec[] = []) {
  return scenario({
    today,
    accounts: [{ id: 'giro', name: 'Girokonto', kind: 'checking', balance: eur(212.4) }],
    base: [salary('2026-10-15')],
    extra,
    invoices: [invoice('stw', 'Stadtwerke Musterstadt', 86.4, '2026-11-12', '2026-11-01')],
  });
}

const spend = (amount: number, extra: Partial<TxSpec> = {}): TxSpec => ({
  id: `x-${amount}-${extra.payee ?? ''}`,
  accountId: 'giro',
  amountMinor: eur(amount),
  date: TODAY1,
  ...extra,
});

type Row = [
  string,
  FreeInput,
  {
    free?: number;
    still?: number;
    days?: number;
    today?: number;
    week?: number;
    horizon?: string;
    state?: string;
    lastDay?: boolean;
    noIncome?: boolean;
    leftOut?: number;
  },
];

const rows: Row[] = [
  [
    '1 E1',
    e1(),
    { free: 692.02, days: 19, today: 36.42, week: 145.68, horizon: '2026-11-30', state: 'normal' },
  ],
  [
    '2 E2',
    e2('2026-11-10'),
    { free: 126, days: 5, today: 25.2, week: 126, horizon: '2026-11-14', state: 'normal' },
  ],
  [
    '3 E3',
    scenario({
      today: '2026-11-24',
      accounts: [
        { id: 'giro', name: 'Girokonto', kind: 'checking', balance: eur(640) },
        { id: 'cash', name: 'Bargeld', kind: 'cash', balance: eur(45) },
        { id: 'card', name: 'Kreditkarte', kind: 'card', balance: eur(-180.5) },
        {
          id: 'joint',
          name: 'Gemeinschaftskonto',
          kind: 'checking',
          balance: eur(500),
          counts: false,
        },
        { id: 'save', name: 'Sparkonto', kind: 'savings', balance: eur(1000) },
      ],
      base: [salary('2026-11-01')],
      charges: [charge('wolke', 'Wolkenplatz', 2.99, '2026-11-28')],
      invoices: [invoice('zahn', 'Zahnarzt Dr. Beispiel', 120, '2026-11-30', '2026-11-05')],
      reserves: [{ goalId: 'not', accountId: 'giro', amountMinor: eur(100), currency: 'EUR' }],
    }),
    { free: 281.51, days: 7, today: 40.21, week: 241.26, horizon: '2026-11-30', leftOut: 2 },
  ],
  [
    '4 + 12,90',
    e1({ extra: [spend(12.9)] }),
    { free: 679.12, days: 19, today: 23.52, week: 132.78, state: 'normal' },
  ],
  [
    '5 + 60,00',
    e1({ extra: [spend(60)] }),
    { free: 632.02, days: 19, today: 0, week: 85.68, state: 'todayUsedUp' },
  ],
  [
    '6 + 750,00',
    e1({ extra: [spend(750)] }),
    { free: -57.98, days: 19, today: 0, week: 0, state: 'belowZero' },
  ],
  ['7 waiting, due today', e2('2026-11-15'), { still: 126, state: 'waiting' }],
  ['8 waiting, due 3 days ago', e2('2026-11-18'), { still: 126, state: 'waiting' }],
  [
    '9 early salary',
    scenario({
      today: '2026-11-30',
      accounts: [{ id: 'giro', name: 'Girokonto', kind: 'checking', balance: eur(100) }],
      base: [salary('2026-11-01')].map((s) => ({ ...s, repeat: undefined })),
      extra: [{ ...salary('2026-12-01'), date: '2026-11-30' }],
    }),
    { free: 2500, days: 32, today: 78.12, week: 546.84, horizon: '2026-12-31', state: 'normal' },
  ],
  [
    '10 several incomes',
    e1({
      base: [
        salary('2026-11-01'),
        { ...salary('2026-11-06', 120, 'week', 'weekly') },
        { ...salary('2025-11-20', 2500, 'bonus', 'yearly') },
      ],
    }),
    { free: 692.02, days: 19, today: 36.42, week: 145.68, horizon: '2026-11-30', state: 'normal' },
  ],
  [
    '11 weekly main',
    e1({ base: [salary('2026-11-01'), salary('2026-11-06', 600, 'week', 'weekly')] }),
    { free: 944.3, days: 1, today: 944.3, week: 944.3, horizon: '2026-11-12', lastDay: true },
  ],
  [
    '12 two equal incomes',
    e1({ base: [salary('2026-11-01', 1200, 'a'), salary('2026-10-15', 1200, 'b')] }),
    { free: 944.3, days: 3, today: 314.76, week: 944.28, horizon: '2026-11-14' },
  ],
  [
    '13 invoice paid today',
    e1({
      invoices: E1_INVOICES.filter((i) => i.id !== 'stw'),
      extra: [
        spend(86.4, { id: 'inv-stw', sourceRef: 'invoice:stw', payee: 'Stadtwerke Musterstadt' }),
      ],
    }),
    { free: 692.02, days: 19, today: 36.42, week: 145.68 },
  ],
  [
    '14 transfer to cash',
    e1({
      extra: [
        spend(50, { id: 't1', transferId: 't' }),
        {
          id: 't2',
          accountId: 'cash',
          kind: 'income',
          amountMinor: eur(50),
          date: TODAY1,
          transferId: 't',
        },
      ],
    }),
    { free: 692.02, today: 36.42, week: 145.68 },
  ],
  [
    '15 transfer to savings',
    e1({
      extra: [
        spend(100, { id: 't1', transferId: 't' }),
        {
          id: 't2',
          accountId: 'save',
          kind: 'income',
          amountMinor: eur(100),
          date: TODAY1,
          transferId: 't',
        },
      ],
    }),
    { free: 592.02, days: 19, today: 31.15, week: 124.6 },
  ],
  [
    '16 account without kind',
    e1({ accounts: [GIRO, CASH, SAVE, { id: 'misc', name: 'Dose', balance: eur(10) }] }),
    { free: 702.02, today: 36.94, week: 147.76 },
  ],
  [
    '17 savings off',
    e1({ accounts: [GIRO, CASH, { ...SAVE, counts: false }] }),
    { free: 692.02, today: 36.42 },
  ],
  [
    '18 savings on',
    e1({ accounts: [GIRO, CASH, { ...SAVE, counts: true }] }),
    { free: 2652.02, today: 139.58, week: 558.32 },
  ],
  [
    '19a goal without account',
    e1({ reserves: [{ goalId: 'rad', amountMinor: eur(80), currency: 'EUR' }, E1_RESERVES[1]!] }),
    { free: 772.02, today: 40.63, week: 162.52 },
  ],
  [
    '19b goal on a deleted account',
    e1({ reserves: [{ goalId: 'rad', accountId: 'gone', amountMinor: eur(80), currency: 'EUR' }] }),
    { free: 772.02, today: 40.63, week: 162.52 },
  ],
  [
    // Package 3 (hand-off 03 "Tests"): the same goal on the savings account sets nothing aside (it is out already).
    '19c goal on the savings account',
    e1({
      reserves: [
        { goalId: 'rad', accountId: 'save', amountMinor: eur(80), currency: 'EUR' },
        E1_RESERVES[1]!,
      ],
    }),
    { free: 772.02, today: 40.63, week: 162.52 },
  ],
  [
    '20 subscription with repeating twin',
    e1({
      base: [
        salary('2026-11-01'),
        {
          id: 'fit',
          accountId: 'giro',
          amountMinor: eur(29.9),
          date: '2026-10-20',
          repeat: 'monthly',
          payee: 'Fitwerk',
        },
      ],
    }),
    { free: 692.02, today: 36.42, week: 145.68 },
  ],
  [
    '21 subscription under another name',
    e1({
      extra: [spend(12.99, { payee: 'PAYPAL *STRMLY 8812', sourceRef: 'subscription:streamly' })],
    }),
    { free: 692.02, today: 36.42, week: 145.68 },
  ],
  [
    '22 invoice paid by import',
    e1({ extra: [spend(45, { payee: 'RADLADEN KETTE', note: 'RE-0815' })] }),
    { free: 692.02, today: 36.42, week: 145.68 },
  ],
  [
    '23 other currency',
    e1({
      accounts: [
        GIRO,
        CASH,
        SAVE,
        { id: 'usd', name: 'Dollar', kind: 'checking', balance: 50000, currency: 'USD' },
      ],
      charges: [
        ...E1_CHARGES,
        { ...charge('cloud', 'Cloud', 9.99, '2026-11-14'), currency: 'USD' },
      ],
    }),
    { free: 692.02, today: 36.42, week: 145.68 },
  ],
  [
    '24 no salary',
    e1({ base: [] }),
    { free: 692.02, days: 19, today: 36.42, week: 145.68, horizon: '2026-11-30', noIncome: true },
  ],
  ['25 no account', scenario({ today: TODAY1, accounts: [] }), { state: 'noAccount' }],
  [
    '26 exactly zero',
    e1({ extra: [spend(692.02)] }),
    { free: 0, days: 19, today: 0, week: 0, state: 'zero' },
  ],
  [
    '27 invoice paid early',
    e1({ extra: [spend(120, { payee: 'ZAHNARZT DR BEISPIEL' })] }),
    { free: 692.02, today: 36.42, week: 145.68 },
  ],
  [
    '28 row 7, then "Ist da"',
    e2('2026-11-15', [{ ...salary('2026-11-15'), date: '2026-11-15' }]),
    { free: 2526, days: 30, today: 84.2, week: 84.2, horizon: '2026-12-14', state: 'normal' },
  ],
];

describe('computeFree – CONCEPT §1.4', () => {
  it.each(rows)('%s', (_name, input, want) => {
    // Row 28's settle hands `repeat` on: the old head no longer carries it.
    if (_name.startsWith('28'))
      input = {
        ...input,
        txs: input.txs.map((x) =>
          x.id === 'rep-sal-2026-10-15' ? { ...x, repeat: undefined } : x,
        ),
      };
    const r = computeFree(input);
    if (want.free !== undefined) expect(r.freeMinor).toBe(eur(want.free));
    if (want.still !== undefined) expect(r.stillThereMinor).toBe(eur(want.still));
    if (want.days !== undefined) expect(r.days).toBe(want.days);
    if (want.today !== undefined) expect(r.todayMinor).toBe(eur(want.today));
    if (want.week !== undefined) expect(r.weekMinor).toBe(eur(want.week));
    if (want.horizon !== undefined) expect(r.horizon).toBe(want.horizon);
    if (want.state !== undefined) expect(r.state).toBe(want.state);
    if (want.lastDay !== undefined) expect(r.lastDay).toBe(want.lastDay);
    if (want.noIncome !== undefined) expect(r.noIncome).toBe(want.noIncome);
    if (want.leftOut !== undefined) expect(r.parts.leftOut).toHaveLength(want.leftOut);
    for (const v of [r.freeMinor, r.todayMinor, r.weekMinor, r.dayRateMinor])
      expect(Number.isInteger(v)).toBe(true);
  });

  it('PROPOSAL §1 example 1 parts: 1.069,30 − 297,28 − 80,00', () => {
    const r = computeFree(e1());
    expect(r.spendableMinor).toBe(106930);
    expect(r.goingMinor).toBe(29728);
    expect(r.reservedMinor).toBe(8000);
    expect(r.parts.going.find((g) => g.ref === 'rad')?.overdue).toBe(true);
  });

  it('week starting on Sunday ends on Saturday', () => {
    const r = computeFree({ ...e1(), weekStart: 7 });
    // Thu → Sat: 3 days.
    expect(r.weekMinor).toBe(3642 * 3);
  });

  it('period rest at the settle: Noch da while waiting', () => {
    expect(periodRestAt(e2('2026-11-15'))).toBe(12600);
    expect(periodRestAt(e1({ extra: [spend(750)] }))).toBe(0);
    expect(periodRestAt(e1())).toBe(69202);
  });
});

describe('review cases', () => {
  it('a part payment leaves the rest of the invoice in "Geht sicher ab"', () => {
    const r = computeFree(
      e1({
        invoices: [invoice('stw', 'Stadtwerke Musterstadt', 60, '2026-11-17', '2026-11-03')],
        extra: [spend(40, { id: 'inv-stw-p1', sourceRef: 'invoice:stw', date: '2026-11-05' })],
      }),
    );
    expect(r.parts.going.some((g) => g.ref === 'stw' && g.minor === 6000)).toBe(true);
  });

  it('a first booking dated after today counts on its date (expense) and sets the horizon (income)', () => {
    const rent = scenario({
      today: '2026-11-29',
      accounts: [{ id: 'giro', name: 'Girokonto', kind: 'checking', balance: eur(1000) }],
      extra: [
        {
          id: 'rent',
          accountId: 'giro',
          amountMinor: eur(800),
          date: '2026-11-30',
          repeat: 'monthly',
          payee: 'Miete',
        },
      ],
    });
    expect(computeFree(rent).goingMinor).toBe(eur(800));
    const sal = scenario({
      today: '2026-11-29',
      accounts: [{ id: 'giro', name: 'Girokonto', kind: 'checking', balance: eur(100) }],
      extra: [{ ...salary('2026-12-01'), id: 'first', repeatOf: undefined }],
    });
    const r = computeFree(sal);
    expect(r.horizon).toBe('2026-11-30');
    expect(r.days).toBe(2);
  });

  it('an invoice its repeating twin already stands for counts once', () => {
    const r = computeFree(
      e1({
        base: [
          salary('2026-11-01'),
          {
            id: 'rent',
            accountId: 'giro',
            amountMinor: eur(800),
            date: '2026-10-25',
            repeat: 'monthly',
            payee: 'Hausverwaltung',
          },
        ],
        invoices: [
          ...E1_INVOICES,
          invoice('hv', 'Hausverwaltung', 800, '2026-11-25', '2026-11-01'),
        ],
      }),
    );
    expect(r.goingMinor).toBe(29728 + 80000);
  });
});

describe('paidByBooking', () => {
  const rad = invoice('rad', 'Radladen Kette & Co', 45, '2026-11-10', '2026-11-01', 'RE-0815');
  const b = (date: string, amount = 45) => ({
    kind: 'expense' as const,
    amountMinor: eur(amount),
    date,
    payee: 'RADLADEN KETTE',
  });
  it('two weeks late counts, a day more does not', () => {
    expect(paidByBooking(rad, b('2026-11-24'))).toBe(true);
    expect(paidByBooking(rad, b('2026-11-25'))).toBe(false);
  });
  it('before the invoice date does not count', () => {
    expect(paidByBooking(rad, b('2026-10-31'))).toBe(false);
  });
  it('a wrong amount does not count', () => {
    expect(paidByBooking(rad, b('2026-11-05', 44))).toBe(false);
  });
  it('the reference alone is enough', () => {
    expect(paidByBooking(rad, { ...b('2026-11-05'), payee: 'UEBERWEISUNG', note: 'RE 0815' })).toBe(
      true,
    );
  });
});

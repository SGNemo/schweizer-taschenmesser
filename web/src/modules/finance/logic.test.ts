import { describe, expect, it } from 'vitest';
import {
  accountBalance,
  openingForBalance,
  nextRepeatDate,
  occurrenceDue,
  balances,
  changeSinceMonthEnd,
  currenciesOf,
  expensesByCategory,
  filterByCurrency,
  monthSummary,
  monthlyTrend,
  OTHERS,
  planRepeats,
  UNCATEGORISED,
} from './logic';

const tx = (over: Record<string, unknown>) => ({
  accountId: 'a1',
  kind: 'expense' as const,
  amountMinor: 1000,
  date: '2026-09-10',
  ...over,
});

describe('balances', () => {
  it('opening balance plus income minus expenses, up to the given day', () => {
    const txs = [
      tx({ kind: 'income', amountMinor: 250000, date: '2026-09-01' }),
      tx({ amountMinor: 4550, date: '2026-09-05' }),
      tx({ amountMinor: 9999, date: '2026-10-01' }), // in the future
    ];
    expect(accountBalance({ openingBalanceMinor: 10000 }, txs, '2026-09-29')).toBe(
      10000 + 250000 - 4550,
    );
    expect(accountBalance({ openingBalanceMinor: 10000 }, txs, '2026-10-01')).toBe(
      10000 + 250000 - 4550 - 9999,
    );
    expect(accountBalance({ openingBalanceMinor: -500 }, [], '2026-09-29')).toBe(-500);
  });

  it('computes per account', () => {
    const map = balances(
      [
        { id: 'a1', openingBalanceMinor: 0 },
        { id: 'a2', openingBalanceMinor: 1000 },
      ],
      [
        tx({ accountId: 'a1', kind: 'income', amountMinor: 500 }),
        tx({ accountId: 'a2', amountMinor: 300 }),
      ],
      '2026-09-29',
    );
    expect(map.get('a1')).toBe(500);
    expect(map.get('a2')).toBe(700);
  });
});

describe('changeSinceMonthEnd', () => {
  const accounts = [
    { id: 'a1', openingBalanceMinor: 10000 },
    { id: 'a2', openingBalanceMinor: 50000 },
  ];

  it('is the balance today minus the balance on the last day of the previous month', () => {
    const txs = [
      tx({ kind: 'income', amountMinor: 3000, date: '2026-10-31' }), // before: in both balances
      tx({ kind: 'income', amountMinor: 250000, date: '2026-11-01' }),
      tx({ accountId: 'a2', amountMinor: 4550, date: '2026-11-15' }),
      tx({ amountMinor: 9999, date: '2026-11-20' }), // later this month: not yet
    ];
    expect(changeSinceMonthEnd(accounts, txs, '2026-11-16')).toEqual({
      change: 250000 - 4550,
      since: '2026-10-31',
    });
  });

  it('counts transfers as zero and a new account’s opening balance not at all', () => {
    const txs = [
      tx({ accountId: 'a1', amountMinor: 2000, date: '2026-11-02', transferId: 't' }),
      tx({
        accountId: 'a2',
        kind: 'income',
        amountMinor: 2000,
        date: '2026-11-02',
        transferId: 't',
      }),
    ];
    const withNew = [...accounts, { id: 'a3', openingBalanceMinor: 777700 }];
    expect(changeSinceMonthEnd(withNew, txs, '2026-11-05').change).toBe(0);
  });

  it('crosses the year: on 1 January the reference is 31 December', () => {
    expect(changeSinceMonthEnd(accounts, [], '2027-01-01')).toEqual({
      change: 0,
      since: '2026-12-31',
    });
  });
});

describe('month views', () => {
  const txs = [
    tx({ kind: 'income', amountMinor: 300000, date: '2026-09-01' }),
    tx({ amountMinor: 12000, date: '2026-09-15', categoryId: 'food' }),
    tx({ amountMinor: 3000, date: '2026-09-16', categoryId: 'food' }),
    tx({ amountMinor: 8000, date: '2026-09-20', categoryId: 'home' }),
    tx({ amountMinor: 500, date: '2026-09-21' }),
    tx({ amountMinor: 700, date: '2026-09-22', categoryId: 'deleted-category' }),
    tx({ amountMinor: 99999, date: '2026-08-31' }),
  ];
  const cats = [
    { id: 'food', name: 'Lebensmittel' },
    { id: 'home', name: 'Wohnen' },
  ];

  it('summarises a month', () => {
    expect(monthSummary(txs, '2026-09')).toEqual({ income: 300000, expense: 24200, net: 275800 });
    expect(monthSummary(txs, '2027-01')).toEqual({ income: 0, expense: 0, net: 0 });
  });

  it('groups expenses by category, largest first; unknown categories count as uncategorised', () => {
    expect(expensesByCategory(txs, '2026-09', cats)).toEqual([
      { categoryId: 'food', name: 'Lebensmittel', amountMinor: 15000 },
      { categoryId: 'home', name: 'Wohnen', amountMinor: 8000 },
      { categoryId: undefined, name: UNCATEGORISED, amountMinor: 1200 },
    ]);
  });

  it('folds the tail into "Weitere"', () => {
    const many = Array.from({ length: 5 }, (_, i) => ({ id: `c${i}`, name: `K${i}` }));
    const t = many.map((c, i) => tx({ categoryId: c.id, amountMinor: (5 - i) * 100 }));
    const rows = expensesByCategory(t, '2026-09', many, 3);
    expect(rows.map((r) => [r.name, r.amountMinor])).toEqual([
      ['K0', 500],
      ['K1', 400],
      [OTHERS, 300 + 200 + 100],
    ]);
  });

  it('builds a trend of the last N months including empty ones', () => {
    const trend = monthlyTrend(txs, '2026-09', 3);
    expect(trend.map((p) => p.month)).toEqual(['2026-07', '2026-08', '2026-09']);
    expect(trend.map((p) => p.expense)).toEqual([0, 99999, 24200]);
    expect(trend[2]!.income).toBe(300000);
    expect(trend[2]!.label).toMatch(/^Sep/);
  });
});

describe('occurrenceDue', () => {
  it('reads the due date from the id, so an early income keeps its place in the series', () => {
    // Booked on 11-30 for 12-01: the next due date is 2027-01-01, not 12-30.
    const early = { id: 'rep-sal-2026-12-01', date: '2026-11-30' };
    expect(occurrenceDue(early)).toBe('2026-12-01');
    expect(nextRepeatDate(occurrenceDue(early), 'monthly', '2026-01-01')).toBe('2027-01-01');
    expect(occurrenceDue({ id: 'abc', date: '2026-11-30' })).toBe('2026-11-30');
  });
});

describe('planRepeats', () => {
  const head = (over: Partial<Parameters<typeof planRepeats>[0][number]> = {}) => ({
    id: 'a1',
    accountId: 'acc',
    kind: 'expense' as const,
    amountMinor: 85000,
    date: '2026-07-15',
    payee: 'Miete',
    repeat: 'monthly' as const,
    ...over,
  });

  it('books every missed period up to today and hands the series on to the newest', () => {
    const { create, clear } = planRepeats([head()], '2026-09-29');
    expect(create.map((c) => c.data.date)).toEqual(['2026-08-15', '2026-09-15']);
    expect(create.map((c) => c.id)).toEqual(['rep-a1-2026-08-15', 'rep-a1-2026-09-15']);
    expect(create.map((c) => c.data.repeat)).toEqual([undefined, 'monthly']);
    expect(create.every((c) => c.data.repeatOf === 'a1')).toBe(true);
    expect(clear).toEqual(['a1']);
  });

  it('does nothing before the next date, and for bookings without repeat', () => {
    expect(planRepeats([head({ date: '2026-09-15' })], '2026-09-29').create).toEqual([]);
    expect(planRepeats([head({ repeat: undefined })], '2026-09-29').create).toEqual([]);
  });

  it('keeps ids stable from the series root and caps a long break', () => {
    const { create } = planRepeats(
      [head({ id: 'rep-a1-2026-08-15', repeatOf: 'a1', date: '2026-08-15' })],
      '2026-09-29',
    );
    expect(create[0]!.id).toBe('rep-a1-2026-09-15');
    const long = planRepeats([head({ date: '2020-01-01' })], '2026-09-29');
    expect(long.create).toHaveLength(12);
  });

  it('steps quarterly and yearly', () => {
    expect(
      planRepeats([head({ repeat: 'quarterly' })], '2026-12-31').create.map((c) => c.data.date),
    ).toEqual(['2026-10-15']);
    expect(
      planRepeats([head({ repeat: 'yearly', date: '2025-03-01' })], '2026-09-29').create.map(
        (c) => c.data.date,
      ),
    ).toEqual(['2026-03-01']);
  });
});

describe('currencies', () => {
  const accounts = [
    { id: 'a', openingBalanceMinor: 0 },
    { id: 'b', openingBalanceMinor: 0, currency: 'MXN' },
    { id: 'c', openingBalanceMinor: 0, currency: 'USD' },
  ];
  it('lists the currencies of the accounts, the euro first', () => {
    expect(currenciesOf(accounts)).toEqual(['EUR', 'MXN', 'USD']);
    expect(currenciesOf([{ currency: 'MXN' }])).toEqual(['MXN']);
    expect(currenciesOf([])).toEqual(['EUR']);
  });
  it('keeps only the accounts and bookings of one currency', () => {
    const data = {
      accounts,
      txs: [
        { accountId: 'a', amountMinor: 1 },
        { accountId: 'b', amountMinor: 2 },
        { accountId: 'b', amountMinor: 3 },
      ],
    };
    const mx = filterByCurrency(data, 'MXN');
    expect(mx.accounts.map((a) => a.id)).toEqual(['b']);
    expect(mx.txs).toHaveLength(2);
    expect(filterByCurrency(data, 'EUR').txs).toHaveLength(1);
  });
});

describe('balances: same result as the straightforward per-account sum', () => {
  it('matches accountBalance for random bookings, dates after asOf and unknown accounts', () => {
    let seed = 7;
    const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    const accounts = ['a', 'b', 'c'].map((id, i) => ({ id, openingBalanceMinor: i * 1000 - 500 }));
    const txs = Array.from({ length: 500 }, () => ({
      accountId: ['a', 'b', 'c', 'gone'][Math.floor(rnd() * 4)]!,
      kind: rnd() < 0.4 ? ('income' as const) : ('expense' as const),
      amountMinor: Math.floor(rnd() * 5000),
      date: `2026-${String(1 + Math.floor(rnd() * 12)).padStart(2, '0')}-${String(1 + Math.floor(rnd() * 28)).padStart(2, '0')}`,
    }));
    for (const asOf of ['2025-12-31', '2026-06-15', '2026-12-31']) {
      const result = balances(accounts, txs, asOf);
      for (const a of accounts)
        expect(result.get(a.id)).toBe(
          accountBalance(
            a,
            txs.filter((t) => t.accountId === a.id),
            asOf,
          ),
        );
      expect(result.has('gone')).toBe(false);
    }
  });
});

// B06 (round 5, person B): after importing older bookings the balance no longer matched the bank.
describe('openingForBalance', () => {
  it('sets the opening balance so that today shows what the bank says', () => {
    const txs = [
      tx({ amountMinor: 234_567, kind: 'income', date: '2026-10-31' }),
      tx({ amountMinor: 89_000, date: '2026-11-01' }),
      tx({ amountMinor: 999, date: '2026-11-20' }), // later: not part of today's balance
    ];
    const opening = openingForBalance(125_000, txs, '2026-11-08');
    expect(opening).toBe(125_000 - 234_567 + 89_000);
    expect(accountBalance({ openingBalanceMinor: opening }, txs, '2026-11-08')).toBe(125_000);
  });
});

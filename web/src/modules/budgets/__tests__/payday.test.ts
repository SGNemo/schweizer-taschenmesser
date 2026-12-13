import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { addDaysStr, addMonthsToMonth } from '@/core/time/dates';
import { setNow } from '@/core/time/now';
import { budgetPayday, loadBudgetRows, loadHistory } from '../data';
import { budgetMonthOf, monthRange, periodOf, previousPeriodMonth } from '../period';

describe('budget months from payday to payday', () => {
  it.each([
    // [payday, month, from, to]
    [null, '2026-02', '2026-02-01', '2026-02-28'],
    [1, '2026-02', '2026-02-01', '2026-02-28'],
    // Up to the 15th the month it starts in, after it the month it ends in (most of its days).
    [10, '2026-12', '2026-12-10', '2027-01-09'],
    [15, '2026-12', '2026-12-15', '2027-01-14'],
    [16, '2026-12', '2026-11-16', '2026-12-15'],
    [25, '2026-12', '2026-11-25', '2026-12-24'],
    // Month end: a payday past a month's end falls on its last day.
    [31, '2026-12', '2026-11-30', '2026-12-30'],
    [31, '2027-01', '2026-12-31', '2027-01-30'],
    [31, '2027-03', '2027-02-28', '2027-03-30'],
    [30, '2027-03', '2027-02-28', '2027-03-29'],
    [31, '2027-05', '2027-04-30', '2027-05-30'],
    // 29 February.
    [31, '2028-02', '2028-01-31', '2028-02-28'],
    [31, '2028-03', '2028-02-29', '2028-03-30'],
    [29, '2027-03', '2027-02-28', '2027-03-28'],
    [29, '2028-02', '2028-01-29', '2028-02-28'],
    [29, '2028-03', '2028-02-29', '2028-03-28'],
  ] as const)('payday %s: %s runs %s – %s', (payday, month, from, to) => {
    expect(monthRange(month, payday)).toEqual({ from, to });
    expect(budgetMonthOf(from, payday)).toBe(month);
    expect(budgetMonthOf(to, payday)).toBe(month);
  });

  it('leaves no day out and counts none twice (every payday, three years with a leap year)', () => {
    for (let payday = 1; payday <= 31; payday++) {
      let month = '2027-01';
      for (let i = 0; i < 36; i++) {
        const next = addMonthsToMonth(month, 1);
        const a = monthRange(month, payday);
        const b = monthRange(next, payday);
        expect(addDaysStr(a.to, 1)).toBe(b.from);
        expect(a.from <= a.to).toBe(true);
        month = next;
      }
    }
  });

  it('finds the budget month of a day around the payday', () => {
    expect(budgetMonthOf('2026-12-24', 25)).toBe('2026-12');
    expect(budgetMonthOf('2026-12-25', 25)).toBe('2027-01');
    expect(budgetMonthOf('2027-01-09', 10)).toBe('2026-12');
    expect(budgetMonthOf('2028-02-28', 31)).toBe('2028-02');
    expect(budgetMonthOf('2028-02-29', 31)).toBe('2028-03');
  });

  it('builds quarters and years from budget months', () => {
    expect(periodOf('2026-05', 'quarter', 25)).toMatchObject({
      months: ['2026-04', '2026-05', '2026-06'],
      from: '2026-03-25',
      to: '2026-06-24',
      index: 2,
    });
    expect(periodOf('2026-07', 'year', 25)).toMatchObject({ from: '2025-12-25', to: '2026-12-24' });
    const prev = periodOf(previousPeriodMonth('2026-05', 'quarter'), 'quarter', 25);
    expect(addDaysStr(prev.to, 1)).toBe('2026-03-25');
  });
});

/** Rows as another module stores them (written directly: modules never import each other). */
const row = (table: string, id: string, data: Record<string, unknown>) =>
  db
    .table(table)
    .put({ id, createdAt: 1, updatedAt: 1, deviceId: 'test', deletedAt: null, _f: {}, ...data });
const booking = (id: string, over: Record<string, unknown>) =>
  row('finance_transaction', id, { accountId: 'a', kind: 'expense', ...over });
const salary = (date: string, repeat = 'monthly') =>
  booking('salary', { kind: 'income', amountMinor: 300000, date, repeat });
const paydayMode = () =>
  row('_settings', 'module.budgets', {
    warnAtPercent: 80,
    showForecast: true,
    periodStart: 'payday',
  });

describe('budget rows from payday to payday', () => {
  beforeEach(async () => {
    for (const t of [
      'finance_account',
      'finance_category',
      'finance_transaction',
      'budgets_budget',
      '_settings',
    ])
      await db.table(t).clear();
    setNow(() => new Date(2026, 8, 15, 10, 0).getTime()); // 2026-09-15
    await row('finance_account', 'a', { name: 'Giro', openingBalanceMinor: 0, order: 0 });
    await row('finance_category', 'food', { name: 'Essen', kind: 'expense' });
    await row('budgets_budget', 'b', {
      categoryId: 'food',
      monthlyLimitMinor: 30000,
      carryOver: true,
    });
    await booking('e0', { categoryId: 'food', amountMinor: 1000, date: '2026-08-20' });
    await booking('e1', { categoryId: 'food', amountMinor: 5000, date: '2026-08-26' });
    await booking('e2', { categoryId: 'food', amountMinor: 7000, date: '2026-09-28' });
  });
  afterEach(() => setNow());

  it('reads the payday "Noch frei" counts to, keeping a month-end series day', async () => {
    await paydayMode();
    await salary('2026-08-25');
    expect(await budgetPayday('2026-09-15')).toBe(25);
    await salary('2026-10-31');
    // The next one falls on 30 November; the series day stays the 31st.
    expect(await budgetPayday('2026-11-15')).toBe(31);
    await salary('2026-08-25', 'weekly');
    expect(await budgetPayday('2026-09-15')).toBeNull();
  });

  it('stays on the calendar month by default', async () => {
    await salary('2026-08-25');
    const data = await loadBudgetRows(undefined, '2026-09-15', true);
    expect(data).toMatchObject({ month: '2026-09', current: '2026-09', payday: null });
    expect(data.rows[0]).toMatchObject({ spent: 7000, carry: 24000 });
  });

  it('runs period, carry-over and forecast from payday to payday', async () => {
    await salary('2026-08-25');
    await paydayMode();
    const data = await loadBudgetRows(undefined, '2026-09-15', true);
    expect(data).toMatchObject({ month: '2026-09', current: '2026-09', payday: 25 });
    const r = data.rows[0]!;
    expect(r.info).toMatchObject({ from: '2026-08-25', to: '2026-09-24' });
    expect(r).toMatchObject({ spent: 5000, carry: 29000, limit: 59000, running: true });
    // 5.000 over 22 of 31 days.
    expect(r.projected).toBe(Math.round((5000 / 22) * 31));
    // After payday the running budget month is the next one.
    const later = await loadBudgetRows(undefined, '2026-09-28', true);
    expect(later.current).toBe('2026-10');
    expect(later.rows[0]).toMatchObject({ spent: 7000, carry: 25000 });
  });

  it('falls back to the calendar month without a monthly main income', async () => {
    await paydayMode();
    const data = await loadBudgetRows(undefined, '2026-09-15', true);
    expect(data.payday).toBeNull();
    expect(data.rows[0]!.info).toMatchObject({ from: '2026-09-01', to: '2026-09-30' });
  });

  it('shows the history in budget months', async () => {
    await salary('2026-08-25');
    await paydayMode();
    const h = await loadHistory({ categoryId: 'food' }, '2026-09', [], 2);
    expect(h.map((x) => [x.info.from, x.spent])).toEqual([
      ['2026-07-25', 1000],
      ['2026-08-25', 5000],
    ]);
  });
});

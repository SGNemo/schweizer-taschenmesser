/** What the card "Geld" gets from Budgets, and the figures behind the charts. Invented data. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { MoneyRow } from '@/core/modules/types';
import { db } from '@/core/db/db';
import { disableModule, enableModule } from '@/core/modules/activation';
import { availableManifests } from '@/core/modules/available';
import { setNow } from '@/core/time/now';
import { loadBudgetRows, loadInsights } from '../data';
import source, { sortMoneyRows } from '../moneyRows';

const DAY = '2026-09-15';
/** Rows as another module stores them (written directly: modules never import each other). */
const row = (table: string, id: string, data: Record<string, unknown>) =>
  db
    .table(table)
    .put({ id, createdAt: 1, updatedAt: 1, deviceId: 'test', deletedAt: null, _f: {}, ...data });
const category = (id: string, name: string, parentId?: string) =>
  row('finance_category', id, { name, kind: 'expense', ...(parentId ? { parentId } : {}) });
const spend = (id: string, categoryId: string, amountMinor: number, date = '2026-09-02') =>
  row('finance_transaction', id, {
    accountId: 'a',
    kind: 'expense',
    categoryId,
    amountMinor,
    date,
  });
const budget = (categoryId: string, monthlyLimitMinor: number, over = {}) =>
  row('budgets_budget', `b-${categoryId}`, { categoryId, monthlyLimitMinor, ...over });

beforeEach(async () => {
  for (const t of [
    'finance_account',
    'finance_category',
    'finance_transaction',
    'budgets_budget',
    'budgets_goal',
    'budgets_deposit',
    '_settings',
    '_modules',
  ])
    await db.table(t).clear();
  setNow(() => new Date(`${DAY}T10:00:00`).getTime());
  await row('finance_account', 'a', { name: 'Giro', openingBalanceMinor: 0, order: 0 });
  await category('food', 'Essen');
  await category('super', 'Supermarkt', 'food');
  await category('home', 'Wohnen');
});
afterEach(() => setNow());

describe('sortMoneyRows', () => {
  const b = (title: string, pct: number): MoneyRow => ({
    kind: 'budget',
    key: title,
    title,
    to: '/budgets',
    categoryId: title,
    currency: 'EUR',
    limitMinor: 100,
    spentMinor: pct,
    remainingMinor: 100 - pct,
    pct,
    tone: 'ok',
  });
  const g = (title: string, savedMinor: number, targetMinor = 100): MoneyRow => ({
    kind: 'goal',
    key: title,
    title,
    to: '/budgets?tab=goals',
    currency: 'EUR',
    savedMinor,
    targetMinor,
  });

  it('budgets first by least left then name, goals nearest first, reached goals last', () => {
    const rows = [
      g('Reached', 100),
      g('Far', 10),
      b('Zoo', 50),
      g('Near', 900, 1000),
      b('Auto', 50),
      b('Rent', 99),
    ];
    const before = [...rows];
    expect(sortMoneyRows(rows).map((r) => r.title)).toEqual([
      'Rent',
      'Auto',
      'Zoo',
      'Near',
      'Far',
      'Reached',
    ]);
    expect(rows).toEqual(before);
  });
});

describe('moneyRows.list', () => {
  const enable = async () => {
    for (const id of ['finance', 'budgets'])
      await enableModule(availableManifests().find((m) => m.id === id)!);
  };

  it('gives a row per budget and per goal with its figures', async () => {
    await enable();
    await budget('food', 30000);
    await spend('t1', 'super', 12000);
    await row('budgets_goal', 'g1', { name: 'Urlaub', targetMinor: 100000 });
    await row('budgets_deposit', 'd1', { goalId: 'g1', amountMinor: 25000, date: '2026-09-01' });
    await row('budgets_deposit', 'd2', { goalId: 'other', amountMinor: 999, date: '2026-09-01' });
    const { rows } = await source.list({ today: DAY });
    expect(rows).toMatchObject([
      {
        kind: 'budget',
        title: 'Essen',
        currency: 'EUR',
        limitMinor: 30000,
        spentMinor: 12000,
        remainingMinor: 18000,
        pct: 40,
      },
      { kind: 'goal', title: 'Urlaub', currency: 'EUR', savedMinor: 25000, targetMinor: 100000 },
    ]);
  });

  it('shows goals but no budgets while finance is off', async () => {
    await disableModule(
      availableManifests().find((m) => m.id === 'finance')!,
      'keep',
    );
    await budget('food', 30000);
    await row('budgets_goal', 'g1', { name: 'Urlaub', targetMinor: 100000 });
    const { rows } = await source.list({ today: DAY });
    expect(rows.map((r) => r.kind)).toEqual(['goal']);
  });
});

describe('loadInsights', () => {
  it('counts a child with its own limit once, in the trend and in the plan', async () => {
    await budget('food', 30000);
    await budget('super', 20000);
    await spend('t1', 'super', 5000);
    await spend('t2', 'food', 1000);
    await spend('t3', 'home', 80000);
    await spend('t4', 'food', 700, '2026-08-10');
    const { budgets, categories } = await loadBudgetRows('2026-09', DAY, true);
    const i = await loadInsights('2026-09', budgets, categories, 'EUR', 3);
    expect(i.months).toEqual(['2026-07', '2026-08', '2026-09']);
    expect(i.spentPerMonth).toEqual([0, 700, 6000]);
    expect(i.hasSpending).toEqual([false, true, true]);
    expect(i.plannedPerMonth).toBe(30000);
    // every expense of the month, children under their parent, largest first
    expect(i.shares).toEqual([
      { id: 'home', value: 80000 },
      { id: 'food', value: 6000 },
    ]);
    expect(i.monthTotal).toBe(86000);
  });

  it('spreads quarter and year limits over months and leaves other currencies out', async () => {
    await budget('food', 30000, { period: 'quarter' });
    await budget('home', 120000, { period: 'year' });
    await budget('super', 5000, { currency: 'USD' });
    const { budgets, categories } = await loadBudgetRows('2026-09', DAY, true);
    const i = await loadInsights('2026-09', budgets, categories, 'EUR', 1);
    expect(i.plannedPerMonth).toBe(20000);
    expect(i.shares).toEqual([]);
  });
});

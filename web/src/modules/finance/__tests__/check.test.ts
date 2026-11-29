/**
 * "Geht das?" as a table (handoff 02 "Tests") on 01's E1: Heute 36,42 · Woche 145,68 · Noch frei 692,02. Boundaries:
 * exactly the day rate, exactly the week, exactly the horizon. All data invented, amounts in cents.
 */
import { describe, expect, it } from 'vitest';
import type { MoneyRow } from '@/core/modules/types';
import { checkAfford, checkButtons, type CheckAnswer } from '../check';
import { e1, e2, eur } from './freeFixtures';

type Budget = Extract<MoneyRow, { kind: 'budget' }>;
const budget = (title: string, remaining: number): Budget => ({
  kind: 'budget',
  key: title,
  title,
  to: '/budgets',
  categoryId: title,
  currency: 'EUR',
  limitMinor: eur(300),
  spentMinor: eur(300) - eur(remaining),
  remainingMinor: eur(remaining),
  pct: 0,
  tone: 'ok',
});

type Row = [
  amount: number,
  answer: CheckAnswer,
  after: [today: number, week: number, until: number],
  extra?: { budget?: Budget; budgetAfter?: number; missing?: number },
];

const rows: Row[] = [
  [
    12.9,
    'today',
    [23.52, 132.78, 679.12],
    { budget: budget('Lebensmittel', 201.8), budgetAfter: 188.9 },
  ],
  [36.42, 'today', [0, 109.26, 655.6]],
  [36.43, 'week', [0, 109.25, 655.59]],
  [60, 'week', [0, 85.68, 632.02], { budget: budget('Freizeit', 23.5), budgetAfter: -36.5 }],
  [145.68, 'week', [0, 0, 546.34]],
  [145.69, 'horizon', [0, 0, 546.33]],
  [200, 'horizon', [0, 0, 492.02]],
  [692.02, 'horizon', [0, 0, 0]],
  [692.03, 'over', [0, 0, -0.01], { missing: 0.01 }],
  [750, 'over', [0, 0, -57.98], { missing: 57.98 }],
];

describe('checkAfford on E1 (today 2026-11-12)', () => {
  it.each(rows)('%s € → %s', (amount, answer, [today, week, until], extra = {}) => {
    const r = checkAfford(e1(), eur(amount), { budget: extra.budget })!;
    expect(r.answer).toBe(answer);
    expect(r.todayAfter).toBe(eur(today));
    expect(r.weekAfter).toBe(eur(week));
    expect(r.freeAfter).toBe(eur(until));
    // Heute and Woche never below 0,00 €.
    expect(r.todayAfter).toBeGreaterThanOrEqual(0);
    expect(r.weekAfter).toBeGreaterThanOrEqual(0);
    if (extra.budgetAfter !== undefined) expect(r.budgetAfterMinor).toBe(eur(extra.budgetAfter));
    else expect(r.budgetAfterMinor).toBeUndefined();
    if (extra.missing !== undefined) expect(r.missingMinor).toBe(eur(extra.missing));
    else expect(r.missingMinor).toBeUndefined();
  });

  it('no amount, zero or a fraction of a cent: no answer', () => {
    expect(checkAfford(e1(), 0)).toBeUndefined();
    expect(checkAfford(e1(), -100)).toBeUndefined();
    expect(checkAfford(e1(), 12.5)).toBeUndefined();
  });

  it('no counting account: no answer', () => {
    expect(
      checkAfford({ ...e1(), accounts: e1().accounts.map((a) => ({ ...a, counts: false })) }, 100),
    ).toBeUndefined();
  });

  it('leaves the input untouched (the probe booking is never stored)', () => {
    const input = e1();
    const n = input.txs.length;
    checkAfford(input, eur(20));
    expect(input.txs).toHaveLength(n);
  });
});

describe('checkAfford while the main income waits (01 row 7: still there 126,00)', () => {
  it('20,00 → waiting, "Danach noch da" 106,00', () => {
    const r = checkAfford(e2('2026-11-15'), eur(20))!;
    expect(r.answer).toBe('waiting');
    expect(r.stillAfter).toBe(eur(106));
    expect(r.missingMinor).toBeUndefined();
  });

  it('above what is there → 0,00 and what is missing', () => {
    const r = checkAfford(e2('2026-11-15'), eur(130))!;
    expect(r.stillAfter).toBe(0);
    expect(r.missingMinor).toBe(eur(4));
  });
});

describe('checkButtons', () => {
  const answers: (CheckAnswer | undefined)[] = [
    undefined,
    'today',
    'week',
    'horizon',
    'over',
    'waiting',
  ];
  it.each(answers.flatMap((a) => [false, true].map((h) => [a, h] as const)))(
    '%s, hidden %s',
    (answer, hidden) => {
      const b = checkButtons(answer, hidden);
      // One primary only for "fits today" with values shown; never a primary otherwise.
      expect(b.spend).toBe(answer === 'today' && !hidden ? 'primary' : 'secondary');
      expect(b.think).toBe('secondary');
      expect(b.close).toBe('ghost');
    },
  );
});

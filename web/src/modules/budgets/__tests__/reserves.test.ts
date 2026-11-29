/**
 * `reserves` (hand-off 03 "Tests"): which goals set money aside. Finance's `free.ts` then keeps those on a counting
 * account (free.test.ts rows 1, 18, 19a–c): Neues Rad 80,00 on the Girokonto → Noch frei 692,02; on the Sparkonto
 * → 772,02; without an account → 772,02. Invented data.
 */
import { describe, expect, it } from 'vitest';
import { reservesOf } from '../reserves';
import type { Goal } from '../schema';

const goal = (id: string, over: Partial<Goal> = {}): Goal & { id: string } => ({
  id,
  name: id,
  targetMinor: 75000,
  ...over,
});

describe('reserves of savings goals', () => {
  it('names one reserve per goal on an account, with what it holds', () => {
    const r = reservesOf(
      [goal('rad', { accountId: 'giro' }), goal('urlaub', { accountId: 'save' })],
      [
        { goalId: 'rad', amountMinor: 8000 },
        { goalId: 'urlaub', amountMinor: 89000 },
        { goalId: 'urlaub', amountMinor: -10000 },
      ],
    );
    expect(r).toEqual([
      { goalId: 'rad', accountId: 'giro', amountMinor: 8000, currency: 'EUR' },
      { goalId: 'urlaub', accountId: 'save', amountMinor: 79000, currency: 'EUR' },
    ]);
  });

  it('sets nothing aside without an account (not answered) or for „Woanders“', () => {
    expect(
      reservesOf(
        [goal('rad'), goal('bar', { accountId: 'elsewhere' })],
        [
          { goalId: 'rad', amountMinor: 8000 },
          { goalId: 'bar', amountMinor: 5000 },
        ],
      ),
    ).toEqual([]);
  });

  it('never reserves below zero and keeps the goal currency', () => {
    expect(
      reservesOf(
        [goal('x', { accountId: 'giro', currency: 'CHF' })],
        [{ goalId: 'x', amountMinor: -500 }],
      ),
    ).toEqual([{ goalId: 'x', accountId: 'giro', amountMinor: 0, currency: 'CHF' }]);
  });
});

// @vitest-environment jsdom
/**
 * QA 8 T4-O11: each budget card carries its bar as a share of its own limit (`Bars` from `@/ui/charts`, labels off).
 * The mapping card → bar values, and the bar as drawn: 0 %, 96 %, 100 %, 134 % (red part), limit 0. Invented data.
 */
import { cleanup, render, screen } from '@testing-library/react';
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import type { Stored } from '@/core/db/types';
import { formatMoney } from '@/core/money';
import { CardBar, cardBar } from '../components/BudgetCharts';
import type { BudgetRow } from '../data';
import type { Budget } from '../schema';

afterEach(cleanup);

const row = (spent: number, limit: number, pct: number): BudgetRow =>
  ({
    budget: {
      id: 'b1',
      categoryId: 'food',
      monthlyLimitMinor: limit,
      createdAt: 1,
      updatedAt: 1,
      deviceId: 'd',
      deletedAt: null,
      _f: {},
    } as Stored<Budget>,
    period: 'month',
    spent,
    limit,
    carry: 0,
    warnAt: 80,
    running: true,
    status: {
      spent,
      limit,
      remaining: limit - spent,
      pct,
      tone: spent > limit ? 'over' : 'ok',
    },
  }) as unknown as BudgetRow;

describe('cardBar: a card → its bar', () => {
  it.each([
    ['0 %', 0, 2500, { fill: 0, over: false, overShare: 0 }],
    ['96 %', 2398, 2500, { fill: 2398 / 2500, over: false, overShare: 0 }],
    ['100 %', 2500, 2500, { fill: 1, over: false, overShare: 0 }],
    ['134 %', 6700, 5000, { fill: 1, over: true, overShare: 1 - 5000 / 6700 }],
    ['limit 0, nothing spent', 0, 0, { fill: 0, over: false, overShare: 0 }],
    ['limit 0, spent', 1200, 0, { fill: 1, over: true, overShare: 1 }],
  ])('%s', (_name, spent, limit, want) => {
    const got = cardBar(spent, limit);
    expect(got.fill).toBeCloseTo(want.fill);
    expect(got.over).toBe(want.over);
    expect(got.overShare).toBeCloseTo(want.overShare);
    expect(got.value).toBe(spent);
    expect(got.target).toBe(limit);
  });
});

describe('CardBar: the drawn bar', () => {
  const drawn = (spent: number, limit: number, pct: number) => {
    const { container } = render(<CardBar row={row(spent, limit, pct)} name="Lebensmittel" />);
    const li = container.querySelector('li') as HTMLElement;
    return {
      v: Number(li.style.getPropertyValue('--v')),
      red: container.querySelectorAll('[class*="overPart"]').length,
      zero: container.querySelector('[data-zero]') !== null,
    };
  };

  it('fills its own limit: 0 %, 96 %, 100 %', () => {
    expect(drawn(0, 2500, 0)).toEqual({ v: 0, red: 0, zero: true });
    expect(drawn(2398, 2500, 96).v).toBeCloseTo(0.9592);
    expect(drawn(2398, 2500, 96).red).toBe(0);
    expect(drawn(2500, 2500, 100)).toEqual({ v: 1, red: 0, zero: false });
  });

  it('134 %: full, with the red part beyond the mark', () => {
    expect(drawn(6700, 5000, 134)).toEqual({ v: 1, red: 1, zero: false });
  });

  it('limit 0: nothing drawn without spending; any spending is all red', () => {
    expect(drawn(0, 0, 0)).toEqual({ v: 0, red: 0, zero: true });
    expect(drawn(1200, 0, 0)).toEqual({ v: 1, red: 1, zero: false });
  });

  it('the bar has a name with its value', async () => {
    render(<CardBar row={row(2398, 2500, 96)} name="Lebensmittel" />);
    expect(
      await screen.findByRole('figure', {
        name: `Lebensmittel: ${formatMoney(2398, 'EUR')} von ${formatMoney(2500, 'EUR')}, 96 %`,
      }),
    ).toBeInTheDocument();
  });
});

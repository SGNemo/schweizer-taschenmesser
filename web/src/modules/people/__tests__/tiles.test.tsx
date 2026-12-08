// @vitest-environment jsdom
/** People page P1: the year strip's pure helpers, the gift track and the two components' words. */
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Stored } from '@/core/db/types';
import { GiftCard, giftSteps, NEXT_STEP } from '../components/GiftEditor';
import { monthKey, yearMonths, YearStrip } from '../components/YearStrip';
import type { Gift } from '../schema';

const DAY = '2026-09-29';
const bd = (month: number, day: number) => ({ birthday: { month, day } });

afterEach(cleanup);

describe('monthKey', () => {
  it('is the month of the next birthday', () => {
    expect(monthKey({ month: 9, day: 29 }, DAY)).toBe('2026-09');
    expect(monthKey({ month: 9, day: 1 }, DAY)).toBe('2027-09');
    expect(monthKey({ month: 1, day: 15 }, DAY)).toBe('2027-01');
  });
});

describe('yearMonths', () => {
  it('returns twelve keys from the current month on', () => {
    const keys = yearMonths([], DAY).map((m) => m.key);
    expect(keys).toHaveLength(12);
    expect(keys[0]).toBe('2026-09');
    expect(keys[11]).toBe('2027-08');
  });

  it('puts a birthday today into the current month with 0 days', () => {
    const m = yearMonths([bd(9, 29)], DAY);
    expect(m[0]!.days).toEqual([0]);
    expect(m[0]!.target).toBe('2026-09');
  });

  it('puts a passed birthday of this month in index 0 with the long wait and next year as target', () => {
    const m = yearMonths([bd(9, 1)], DAY);
    expect(m[0]!.days).toHaveLength(1);
    expect(m[0]!.days[0]).toBeGreaterThan(330);
    expect(m[0]!.target).toBe('2027-09');
  });

  it('targets the upcoming September birthday when one exists', () => {
    const m = yearMonths([bd(9, 1), bd(9, 29)], DAY);
    expect(m[0]!.days[0]).toBe(0);
    expect(m[0]!.target).toBe('2026-09');
  });

  it('puts a January birthday at index 4 with next year as target', () => {
    const m = yearMonths([bd(1, 10)], DAY);
    expect(m[4]!.key).toBe('2027-01');
    expect(m[4]!.days).toHaveLength(1);
    expect(m[4]!.target).toBe('2027-01');
  });

  it('sorts the days of a month soonest first and ignores people without a birthday', () => {
    const m = yearMonths([bd(10, 20), {}, bd(10, 5)], DAY);
    expect(m[1]!.days).toHaveLength(2);
    expect(m[1]!.days[0]!).toBeLessThan(m[1]!.days[1]!);
    expect(m.flatMap((x) => x.days)).toHaveLength(2);
    expect(m.filter((x) => x.target)).toHaveLength(1);
  });
});

describe('gift track', () => {
  it('draws the steps up to the status as done', () => {
    expect(giftSteps('idea')).toEqual(['done', 'open', 'open']);
    expect(giftSteps('bought')).toEqual(['done', 'done', 'open']);
    expect(giftSteps('given')).toEqual(['done', 'done', 'done']);
  });
  it('knows the next step', () => {
    expect(NEXT_STEP).toEqual({ idea: 'bought', bought: 'given', given: undefined });
  });
});

const gift = (over: Partial<Gift> = {}): Stored<Gift> =>
  ({
    id: 'g1',
    personId: 'p1',
    title: 'Kochbuch',
    status: 'idea',
    occasion: 'Geburtstag',
    date: '2026-10-03',
    priceCents: 1990,
    ...over,
  }) as Stored<Gift>;

describe('GiftCard', () => {
  it('shows name, two chips, step dots and the next step as a button', () => {
    render(
      <ul>
        <GiftCard gift={gift()} onEdit={vi.fn()} />
      </ul>,
    );
    expect(screen.getByRole('button', { name: 'Kochbuch' })).toBeInTheDocument();
    // Occasion and day share one chip, the price is the other.
    expect(screen.getByText(/Geburtstag · .*3/)).toBeInTheDocument();
    expect(screen.getByText(/19,90/)).toBeInTheDocument();
    expect(
      screen.getByRole('img', { name: /Kochbuch.*1 von 3 Schritten erledigt/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: '„Kochbuch“ als gekauft markieren' }),
    ).toHaveTextContent('Gekauft');
  });

  it('has no step button once given', () => {
    render(
      <ul>
        <GiftCard gift={gift({ status: 'given' })} onEdit={vi.fn()} />
      </ul>,
    );
    expect(screen.queryByRole('button', { name: /markieren/ })).toBeNull();
    expect(screen.getByRole('img', { name: /3 von 3 Schritten erledigt/ })).toBeInTheDocument();
  });
});

describe('YearStrip', () => {
  it('has buttons only for months with birthdays and says the counts in words', () => {
    const people = [bd(9, 30), bd(10, 5), bd(10, 20), bd(2, 14)];
    render(<YearStrip people={people} today={DAY} onPick={vi.fn()} />);
    const strip = screen.getByTestId('people-stage');
    const buttons = within(strip).getAllByRole('button');
    expect(buttons).toHaveLength(3);
    expect(
      within(strip).getByRole('button', { name: /Oktober: 2 Geburtstage/ }),
    ).toBeInTheDocument();
    expect(
      within(strip).getByRole('button', { name: /September: 1 Geburtstag/ }),
    ).toBeInTheDocument();
    expect(within(strip).getByText('2 Geburtstage diese Woche')).toBeInTheDocument();
    expect(within(strip).getByText('3 in den nächsten 30 Tagen')).toBeInTheDocument();
  });
});

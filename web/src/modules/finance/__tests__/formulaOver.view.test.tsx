// @vitest-environment jsdom
/**
 * "So entsteht die Zahl" (QA 7 G2 rest): where Heute or Woche went past 0, the per-day and per-week rows say
 * "… fehlen", the same words as the figure, never a clamped 0,00 €. Invented data.
 */
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it } from 'vitest';
import { formatMoney } from '@/core/money';
import { t } from '@/strings';
import { FormulaSheet } from '../components/FormulaSheet';
import { computeFree } from '../free';
import type { FinanceData } from '../types';
import { e1, TODAY1 } from './freeFixtures';

const money = (m: number) => formatMoney(m, 'EUR');

function sheet(extra: Parameters<typeof e1>[0]) {
  const input = e1(extra);
  const free = computeFree(input);
  const data: FinanceData = { accounts: [...input.accounts], txs: [...input.txs], categories: [] };
  render(
    <MemoryRouter>
      <FormulaSheet
        open
        onClose={() => {}}
        free={free}
        data={data}
        currency="EUR"
        hide={false}
        income="Gehalt"
        goals={[]}
        today={TODAY1}
      />
    </MemoryRouter>,
  );
  return free;
}

afterEach(cleanup);

describe('FormulaSheet per-day / per-week rows', () => {
  it('say "… fehlen" where the view went past 0', () => {
    const free = sheet({
      extra: [{ id: 'big', accountId: 'giro', amountMinor: 30000, date: TODAY1, payee: 'Laden' }],
    });
    expect(free.todayOverMinor).toBeGreaterThan(0);
    const text = screen.getByTestId('formula-sheet').textContent ?? '';
    expect(text).toContain(t.finance.free.over(money(free.todayOverMinor)));
    expect(free.weekOverMinor).toBeGreaterThan(0);
    expect(text).toContain(t.finance.free.over(money(free.weekOverMinor)));
  });

  it('show the plain amount while nothing went past 0', () => {
    const free = sheet({});
    expect(free.todayOverMinor).toBe(0);
    const text = screen.getByTestId('formula-sheet').textContent ?? '';
    expect(text).toContain(money(free.todayMinor));
    expect(text).not.toMatch(new RegExp(t.finance.free.over('\\d')));
  });
});

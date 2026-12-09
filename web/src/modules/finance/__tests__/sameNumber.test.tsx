// @vitest-environment jsdom
/**
 * One source (hand-off 06): the card "Geld" and the page's block "Noch frei" render the same figure and line from one
 * `useFree()` result, in every view of the shared switch, for the states of hand-off 01 rows 1, 5, 6 and 7. Invented
 * data.
 */
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import 'fake-indexeddb/auto';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { setHideValues } from '@/core/focus/hideValues';
import { formatMoney } from '@/core/money';
import { setNow } from '@/core/time/now';
import { computeFree, type FreeInput, type FreeResult } from '../free';
import { setFreeView, type FreeView } from '../freeView';
import { figureText } from '../components/FreeParts';
import type * as Summary from '../summary';
import type { FinanceData } from '../types';
import { e1, e2, eur, TODAY1 } from './freeFixtures';

let current: { input: FreeInput; free: FreeResult } | undefined;
let data: FinanceData | undefined;
vi.mock('../summary', async (orig) => ({
  ...(await orig<typeof Summary>()),
  useFree: () => current,
  useFinanceData: () => data,
}));

const { default: FreeWidget } = await import('../widgets/FreeWidget');
const { FreeBlock } = await import('../components/FreeBlock');

const spend = (n: number) => ({
  id: `spend-${n}`,
  accountId: 'giro',
  amountMinor: eur(n),
  date: TODAY1,
});

const ROWS: [string, string, () => FreeInput][] = [
  ['1 normal', '2026-11-12', () => e1()],
  ['5 todayUsedUp', '2026-11-12', () => e1({ extra: [spend(60)] })],
  ['6 belowZero', '2026-11-12', () => e1({ extra: [spend(750)] })],
  ['7 waiting', '2026-11-15', () => e2('2026-11-15')],
];

function use(input: FreeInput) {
  current = { input, free: computeFree(input) };
  data = { accounts: [...input.accounts], txs: [...input.txs], categories: [] };
}

const both = () =>
  render(
    <MemoryRouter>
      <div data-testid="card-host">
        <FreeWidget />
      </div>
      <div data-testid="page-host">
        {current && data ? <FreeBlock res={current} data={data} /> : null}
      </div>
    </MemoryRouter>,
  );

beforeEach(async () => {
  for (const t of ['_meta', '_settings']) await db.table(t).clear();
  await setHideValues(false);
});

afterEach(() => {
  cleanup();
  setNow();
});

describe('card and page show one figure', () => {
  for (const [name, day, input] of ROWS)
    for (const view of ['today', 'week', 'until'] as FreeView[])
      it(`${name}, view ${view}`, async () => {
        setNow(() => new Date(`${day}T10:00:00`).getTime());
        use(input());
        await setFreeView(view);
        both();
        const card = within(screen.getByTestId('card-host'));
        const page = within(screen.getByTestId('page-host'));
        // Past 0 the figure says "… fehlen" (QA 7 G2), else the amount.
        const want = figureText(current!.free, view, (m) => formatMoney(m, 'EUR')).text;
        await waitFor(() => expect(card.getByTestId('free-figure').textContent).toContain(want));
        await waitFor(() =>
          expect(page.getByTestId('free-figure').textContent).toBe(
            card.getByTestId('free-figure').textContent,
          ),
        );
        expect(page.getByTestId('free-line').textContent).toBe(
          card.getByTestId('free-line').textContent,
        );
        // QA 7 G1: the sentence about today stays under "Heute".
        if (view !== 'today')
          expect(card.getByTestId('free-line').textContent).not.toMatch(
            /Heute ist nichts mehr frei/,
          );
      });
});

describe('the page block with "Werte ausblenden"', () => {
  it('shows no amount', async () => {
    setNow(() => new Date('2026-11-12T10:00:00').getTime());
    use(e1());
    await setHideValues(true);
    render(
      <MemoryRouter>
        <FreeBlock res={current!} data={data!} />
      </MemoryRouter>,
    );
    const block = await screen.findByTestId('free-block');
    await waitFor(() =>
      expect(screen.getByTestId('free-line').textContent).toContain('Betrag ausgeblendet'),
    );
    expect(block.textContent).not.toMatch(/\d\s?€/);
  });
});

// @vitest-environment jsdom
/**
 * The finance page's other blocks (hand-off 06): the quiet mark "zählt nicht mit" on the Konten tab, budgets and one
 * goal from `moneyRows`, "So entsteht die Zahl" folded with its state kept; with "Werte ausblenden" none of them shows an
 * amount or a filled bar. Invented data.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import 'fake-indexeddb/auto';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { getMeta } from '@/core/db/metaKv';
import type * as Contributions from '@/core/modules/contributions';
import type { MoneyRow } from '@/core/modules/types';
import { AccountsTab } from '../components/Tabs';
import { FORMULA_OPEN_KEY, FormulaBlock } from '../components/FormulaBlock';
import { MoneyRowsBlock } from '../components/MoneyRowsBlock';
import { computeFree } from '../free';
import type { FinanceData } from '../types';
import { e1, eur } from './freeFixtures';

const ROWS: MoneyRow[] = [
  {
    kind: 'budget',
    key: 'b-food',
    title: 'Lebensmittel',
    to: '/budgets',
    categoryId: 'food',
    currency: 'EUR',
    limitMinor: eur(350),
    spentMinor: eur(400),
    remainingMinor: eur(-50),
    pct: 114,
    tone: 'over',
  },
  {
    kind: 'budget',
    key: 'b-fun',
    title: 'Freizeit',
    to: '/budgets',
    categoryId: 'fun',
    currency: 'EUR',
    limitMinor: eur(100),
    spentMinor: eur(20),
    remainingMinor: eur(80),
    pct: 20,
    tone: 'ok',
  },
  {
    kind: 'goal',
    key: 'g-rad',
    title: 'Fahrrad',
    to: '/budgets?tab=goals',
    currency: 'EUR',
    savedMinor: eur(80),
    targetMinor: eur(900),
  },
  {
    kind: 'goal',
    key: 'g-urlaub',
    title: 'Urlaub',
    to: '/budgets?tab=goals',
    currency: 'EUR',
    savedMinor: eur(790),
    targetMinor: eur(1200),
  },
];
let rows: { rows: MoneyRow[]; notices: [] } | undefined = { rows: ROWS, notices: [] };
vi.mock('@/core/modules/contributions', async (orig) => ({
  ...(await orig<typeof Contributions>()),
  useMoneyRows: () => rows,
}));

const input = e1();
const data: FinanceData = { accounts: [...input.accounts], txs: [...input.txs], categories: [] };
const wrap = (el: React.ReactNode) => render(<MemoryRouter>{el}</MemoryRouter>);

beforeEach(async () => {
  await db.table('_meta').clear();
  rows = { rows: ROWS, notices: [] };
});
afterEach(cleanup);

describe('Konten', () => {
  it('marks the savings account that does not count, not the cash', () => {
    wrap(<AccountsTab data={data} />);
    expect(screen.getByTestId('not-counted-Sparkonto').textContent).toBe('zählt nicht mit');
    expect(screen.queryByTestId('not-counted-Bargeld')).toBeNull();
    expect(screen.queryByTestId('not-counted-Girokonto')).toBeNull();
  });
});

describe('budgets and one goal', () => {
  it('shows every budget and only the first goal, each linking to Budgets', () => {
    wrap(<MoneyRowsBlock currency="EUR" hide={false} />);
    const block = screen.getByTestId('money-rows');
    const links = Array.from(block.querySelectorAll('a'));
    expect(links.map((a) => a.textContent)).toEqual([
      expect.stringContaining('Lebensmittel'),
      expect.stringContaining('Freizeit'),
      expect.stringContaining('Fahrrad'),
    ]);
    expect(block.textContent).toContain('über dem Budget');
  });

  it('is absent without rows (Budgets off)', () => {
    rows = { rows: [], notices: [] };
    wrap(<MoneyRowsBlock currency="EUR" hide={false} />);
    expect(screen.queryByTestId('money-rows')).toBeNull();
  });

  it('masks amounts and draws empty bars while values are hidden', () => {
    wrap(<MoneyRowsBlock currency="EUR" hide />);
    const block = screen.getByTestId('money-rows');
    expect(block.textContent).not.toMatch(/\d\s?€/);
    expect(block.textContent).not.toContain('über dem Budget');
    for (const bar of block.querySelectorAll<HTMLElement>('[role="progressbar"] > div'))
      expect(bar.style.transform).toBe('scaleX(0)');
  });
});

describe('So entsteht die Zahl', () => {
  const block = (hide: boolean) =>
    wrap(
      <FormulaBlock
        title="So entsteht die Zahl"
        free={computeFree(input)}
        data={data}
        currency="EUR"
        hide={hide}
        income="Gehalt"
        goals={ROWS}
        today={input.today}
      />,
    );

  it('is folded by default; a tap opens it and the state is kept on the device', async () => {
    block(false);
    const head = await screen.findByTestId('formula-block-toggle');
    expect(head.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByTestId('formula-sheet')).toBeNull();
    fireEvent.click(head);
    await waitFor(() => expect(head.getAttribute('aria-expanded')).toBe('true'));
    expect(screen.getByTestId('formula-sheet').textContent).toContain('Zum Ausgeben');
    expect(await getMeta<boolean>(FORMULA_OPEN_KEY)).toBe(true);
  });

  it('open with hidden values shows no amount', async () => {
    block(true);
    fireEvent.click(await screen.findByTestId('formula-block-toggle'));
    const sheet = await screen.findByTestId('formula-sheet');
    expect(sheet.textContent).toContain('Betrag ausgeblendet');
    expect(sheet.textContent).not.toMatch(/\d\s?€/);
  });
});

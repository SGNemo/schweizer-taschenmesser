// @vitest-environment jsdom
/**
 * "Werte ausblenden" on every budgets view: the page's cards and charts, the goal card, the history dialogs and the
 * overview card. Off, the amounts show; on, no amount is in the DOM (text, `aria-label`, `title`). Invented data.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import 'fake-indexeddb/auto';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import type { Stored } from '@/core/db/types';
import { setHideValues } from '@/core/focus/hideValues';
import { AMOUNT_IN_TEXT } from '@/core/focus/maskAmounts';
import { RevealScope } from '@/core/focus/reveal';
import { formatMoney } from '@/core/money';
import { monthOf, today } from '@/core/time/dates';
import { BudgetEditor, HistoryDialog } from '../components/Editors';
import { GoalCard } from '../components/GoalCard';
import type { BudgetData, BudgetInsights, BudgetRow, HistoryRow } from '../data';
import BudgetsPage from '../routes/BudgetsPage';
import OverviewWidget from '../widgets/OverviewWidget';
import type { Budget, Deposit, Goal } from '../schema';

const MONTH = monthOf(today());
const stored = <T,>(id: string, value: T): Stored<T> =>
  ({
    id,
    createdAt: 1,
    updatedAt: 1,
    deviceId: 'd',
    deletedAt: null,
    _f: {},
    ...value,
  }) as Stored<T>;

const BUDGET = stored<Budget>('b1', {
  categoryId: 'food',
  monthlyLimitMinor: 40000,
  currency: 'EUR',
} as Budget);
const ROW: BudgetRow = {
  budget: BUDGET,
  period: 'month',
  info: {
    period: 'month',
    months: [MONTH],
    from: `${MONTH}-01`,
    to: `${MONTH}-28`,
    year: Number(MONTH.slice(0, 4)),
    index: Number(MONTH.slice(5, 7)),
  },
  spent: 45120,
  carry: 2310,
  limit: 40000,
  warnAt: 80,
  status: { spent: 45120, limit: 40000, remaining: -5120, pct: 113, tone: 'over' },
  projected: 61230,
  running: true,
};
const DATA: BudgetData = {
  budgets: [BUDGET],
  categories: [{ id: 'food', name: 'Lebensmittel' }] as BudgetData['categories'],
  rows: [ROW],
  month: MONTH,
  current: MONTH,
  payday: null,
};
const INSIGHTS: BudgetInsights = {
  month: MONTH,
  currency: 'EUR',
  months: [MONTH],
  spentPerMonth: [45120],
  hasSpending: [true],
  plannedPerMonth: 40000,
  shares: [{ id: 'food', value: 45120 }],
  monthTotal: 52340,
};
const HISTORY: HistoryRow[] = [{ month: MONTH, info: ROW.info, spent: 37650 }];

vi.mock('../data', async (importOriginal) => {
  const real = await importOriginal<Record<string, unknown>>();
  return {
    ...real,
    useBudgetData: () => ({ data: DATA, financeOn: true, loading: false }),
    useBudgetInsights: () => INSIGHTS,
    loadHistory: async () => HISTORY,
  };
});

const AMOUNT = new RegExp(AMOUNT_IN_TEXT.source, 'i');

/** No amount anywhere: not in the text, not in any `aria-label`, `aria-valuetext` or `title`. */
function expectNoAmount(root: ParentNode, amounts: readonly string[]) {
  const text = root.textContent ?? '';
  expect(text).not.toMatch(AMOUNT);
  for (const a of amounts) expect(text).not.toContain(a);
  for (const el of root.querySelectorAll('[aria-label],[title],[aria-valuetext]'))
    for (const attr of ['aria-label', 'title', 'aria-valuetext']) {
      const v = el.getAttribute(attr);
      if (!v) continue;
      expect(v).not.toMatch(AMOUNT);
      for (const a of amounts) expect(v).not.toContain(a);
    }
}

const eur = (minor: number) => formatMoney(minor, 'EUR');
/** Waits until `text` is on screen (as text: `formatMoney` uses no-break spaces the text matchers fold). */
const shows = (text: string) => waitFor(() => expect(document.body.textContent).toContain(text));
const wrap = (node: ReactNode) =>
  render(
    <MemoryRouter>
      <RevealScope>{node}</RevealScope>
    </MemoryRouter>,
  );

beforeEach(async () => {
  for (const t of ['budgets_goal', 'budgets_deposit', '_meta', '_settings'])
    await db.table(t).clear();
  await setHideValues(false);
});
afterEach(async () => {
  cleanup();
  await setHideValues(false);
});

describe('"Werte ausblenden" in budgets', () => {
  it('the page: card lines, notes and charts; a tap on the head figure reveals them', async () => {
    const page = () => wrap(<BudgetsPage />);
    const amounts = [eur(45120), eur(40000), eur(5120), eur(2310), eur(61230)];
    const { unmount } = page();
    await shows(`${eur(45120)} von`);
    expect(screen.getByTestId('budget-card-note').textContent).toContain(eur(2310));
    unmount();

    await setHideValues(true);
    const { container } = page();
    await screen.findByTestId('budget-charts-more');
    await waitFor(() => expect(screen.getAllByTestId('sensitive-value').length).toBeGreaterThan(0));
    expect(screen.getAllByText('Lebensmittel').length).toBeGreaterThan(0);
    expectNoAmount(container, amounts);

    // One tap reveals every amount of the page.
    fireEvent.click(screen.getAllByTestId('sensitive-value')[0]!);
    await shows(`${eur(45120)} von`);
  });

  it('the goal card: figure, plan line and bar', async () => {
    const goal = stored<Goal>('g', {
      name: 'Urlaub',
      targetMinor: 120000,
      monthlyRateMinor: 15000,
    } as Goal);
    const deposits = [
      stored<Deposit>('d1', { goalId: 'g', amountMinor: 79000, date: '2026-10-01' }),
    ];
    const card = () =>
      wrap(
        <ul>
          <GoalCard
            goal={goal}
            deposits={deposits}
            accounts={undefined}
            today="2026-11-12"
            reachedNow={false}
            onEdit={() => {}}
            onDeposit={() => {}}
            onWithdraw={() => {}}
            onHistory={() => {}}
          />
        </ul>,
      );
    const { unmount } = card();
    expect((await screen.findByTestId('goal-figure')).textContent).toContain(eur(79000));
    unmount();

    await setHideValues(true);
    const { container } = card();
    await screen.findByTestId('sensitive-value');
    expectNoAmount(container, [eur(79000), eur(120000), eur(15000)]);
  });

  it('the deposit history dialog: one figure to reveal, every deposit masked', async () => {
    const goal = stored<Goal>('g', { name: 'Urlaub', targetMinor: 120000 } as Goal);
    const deposits = [
      stored<Deposit>('d1', { goalId: 'g', amountMinor: 79000, date: '2026-10-01' }),
      stored<Deposit>('d2', { goalId: 'g', amountMinor: -4550, date: '2026-10-05' }),
    ];
    const dialog = () => wrap(<HistoryDialog goal={goal} deposits={deposits} onClose={() => {}} />);
    const { unmount } = dialog();
    await shows(eur(-4550));
    unmount();

    await setHideValues(true);
    dialog();
    await screen.findByTestId('sensitive-value');
    expectNoAmount(document.body, [eur(79000), eur(4550), eur(74450), eur(120000)]);
    fireEvent.click(screen.getByTestId('sensitive-value'));
    await shows(eur(-4550));
  });

  it("the budget editor's history table (the form's inputs stay as they are)", async () => {
    const editor = () =>
      wrap(
        <BudgetEditor
          target={BUDGET}
          categories={DATA.categories}
          taken={new Set(['food'])}
          month={MONTH}
          onClose={() => {}}
        />,
      );
    const { unmount } = editor();
    await shows(eur(37650));
    unmount();

    await setHideValues(true);
    editor();
    const history = await screen.findByTestId('budget-history');
    await screen.findByTestId('sensitive-value');
    expectNoAmount(history, [eur(37650), eur(40000)]);
  });

  it('the overview card: an overrun says so without its amount, with a tap to reveal', async () => {
    const { unmount } = wrap(<OverviewWidget />);
    await shows(`${eur(5120)} drüber`);
    unmount();

    await setHideValues(true);
    const { container } = wrap(<OverviewWidget />);
    await screen.findByText('Lebensmittel');
    await screen.findByTestId('sensitive-value');
    expectNoAmount(container, [eur(5120)]);
    fireEvent.click(screen.getByTestId('sensitive-value'));
    await shows(`${eur(5120)} drüber`);
  });
});

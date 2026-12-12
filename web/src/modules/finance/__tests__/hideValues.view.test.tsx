// @vitest-environment jsdom
/**
 * "Werte ausblenden" on every money view of the finance module: with the setting off the formatted amount is shown;
 * with it on no amount is in the DOM at all (text, `aria-label`, `title`), and one tap on the view's `SensitiveValue`
 * reveals the amounts of that view. Invented data.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import 'fake-indexeddb/auto';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { setMeta } from '@/core/db/metaKv';
import { setHideValues } from '@/core/focus/hideValues';
import { AMOUNT_IN_TEXT } from '@/core/focus/maskAmounts';
import { RevealScope } from '@/core/focus/reveal';
import { formatMoney } from '@/core/money';
import { setNow } from '@/core/time/now';
import { CARD_DRAFT_KEY } from '../components/CaptureRow';
import { FORMULA_OPEN_KEY } from '../components/FormulaBlock';
import { FormulaSheet } from '../components/FormulaSheet';
import { NetWorthTab } from '../components/NetWorthTab';
import { OverviewTab } from '../components/OverviewTab';
import { AccountsTab, TransactionsTab } from '../components/Tabs';
import { TransactionDetail } from '../components/TransactionDetail';
import { YearView } from '../components/YearView';
import { computeFree } from '../free';
import { netWorthSeries } from '../netWorth';
import { accountRepo, transactionRepo } from '../repo';
import type { FinanceData } from '../types';
import FreeWidget from '../widgets/FreeWidget';
import { e1, TODAY1 } from './freeFixtures';

/** Amounts that only these bookings carry, so a leak is told apart from any other number. */
const SHOP = 5_678;
const OLD = 1_234;
const RENT = 65_432;
const input = e1({
  extra: [
    { id: 'shop', accountId: 'giro', amountMinor: SHOP, date: '2026-11-03', payee: 'Laden' },
    { id: 'old', accountId: 'giro', amountMinor: OLD, date: '2026-10-05', payee: 'Kiosk' },
    {
      id: 'rent',
      accountId: 'giro',
      amountMinor: RENT,
      date: '2026-10-20',
      repeat: 'monthly',
      payee: 'Miete',
    },
  ],
});
const data: FinanceData = { accounts: [...input.accounts], txs: [...input.txs], categories: [] };
const shop = data.txs.find((x) => x.id === 'shop')!;
const money = (m: number) => formatMoney(m, 'EUR');

const wrap = (el: ReactNode) =>
  render(
    <MemoryRouter>
      <RevealScope>{el}</RevealScope>
    </MemoryRouter>,
  );

const visible = () => (document.body.textContent ?? '').replace(/\s/g, ' ');
const norm = (s: string) => s.replace(/\s/g, ' ');

/** No amount anywhere in the document: text, `aria-label`, `title`. */
function expectNoAmount(...amounts: string[]) {
  const re = new RegExp(AMOUNT_IN_TEXT.source, 'i');
  const text = visible();
  expect(text).not.toMatch(re);
  for (const a of amounts) expect(text).not.toContain(norm(a));
  for (const el of document.body.querySelectorAll('[aria-label], [title]')) {
    for (const attr of ['aria-label', 'title']) {
      const v = el.getAttribute(attr);
      if (!v) continue;
      expect(v).not.toMatch(re);
      for (const a of amounts) expect(norm(v)).not.toContain(norm(a));
    }
  }
}

/**
 * The shared "Werte ausblenden" query may still hold the previous mount's `false` until Dexie re-runs it after
 * `setHideValues(true)`: wait until the view shows its placeholder before looking for leaks.
 */
async function masked() {
  await waitFor(() =>
    expect(
      document.querySelector('[data-testid="sensitive-value"], [data-testid="amount-hidden"]'),
    ).toBeTruthy(),
  );
}

async function shows(amount: string) {
  await waitFor(() => expect(visible()).toContain(norm(amount)));
}

beforeEach(async () => {
  setNow(() => new Date(`${TODAY1}T10:00:00`).getTime());
  for (const t of ['finance_account', 'finance_category', 'finance_transaction', '_meta'])
    await db.table(t).clear();
});
afterEach(() => {
  cleanup();
  setNow();
});

describe('"Werte ausblenden" on the finance views', () => {
  it('card "Geld": figure, line and sheet masked; one tap reveals the card', async () => {
    await accountRepo.create(
      { name: 'Girokonto', openingBalanceMinor: 123_456, order: 0, kind: 'checking' },
      { id: 'giro' },
    );
    await transactionRepo.create(
      { accountId: 'giro', kind: 'expense', amountMinor: SHOP, date: '2026-11-03', payee: 'Laden' },
      { id: 'shop' },
    );
    await setHideValues(false);
    const off = wrap(<FreeWidget />);
    await waitFor(() => expect(screen.getByTestId('free-figure').textContent).toMatch(/€/));
    off.unmount();

    await setHideValues(true);
    wrap(<FreeWidget />);
    await screen.findByTestId('free-card');
    await waitFor(() => expect(screen.getByTestId('sensitive-value')).toBeTruthy());
    expectNoAmount();
    // The sheet "So entsteht die Zahl" stays masked and offers its own reveal.
    fireEvent.click(screen.getByTestId('free-how'));
    await screen.findByTestId('formula-sheet');
    expectNoAmount();
    // One tap on the sheet's figure reveals every amount of the card.
    const masks = screen.getAllByTestId('sensitive-value');
    fireEvent.click(masks[masks.length - 1]!);
    await waitFor(() => expect(visible()).toMatch(new RegExp(AMOUNT_IN_TEXT.source, 'i')));
    expect(screen.getByTestId('free-figure').textContent).toMatch(/€/);
  });

  it('card "Geld": a tap on the kept draft reveals the card and keeps "Wieder ausblenden"', async () => {
    await accountRepo.create(
      { name: 'Girokonto', openingBalanceMinor: 123_456, order: 0, kind: 'checking' },
      { id: 'giro' },
    );
    await transactionRepo.create(
      { accountId: 'giro', kind: 'expense', amountMinor: SHOP, date: '2026-11-03', payee: 'Laden' },
      { id: 'shop' },
    );
    await setMeta(CARD_DRAFT_KEY, '12,34 Bäcker');
    await setHideValues(true);
    wrap(<FreeWidget />);
    await screen.findByTestId('free-card');
    // The draft's cover: the placeholder inside the capture form.
    const cover = await waitFor(() => {
      const el = document.querySelector<HTMLElement>('form [data-testid="sensitive-value"]');
      expect(el).toBeTruthy();
      return el!;
    });
    expectNoAmount();
    fireEvent.click(cover);
    await waitFor(() => expect(screen.getByTestId('free-figure').textContent).toMatch(/€/));
    // Editing the revealed draft keeps the same input, its focus and the reveal.
    const input = screen.getByTestId('capture-field');
    input.focus();
    fireEvent.focus(input);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('capture-field')));
    expect(screen.getByTestId('capture-field')).toBe(input);
    expect(screen.getByTestId('free-figure').textContent).toMatch(/€/);
    // A way back stays: the draft's cover is the reveal's owner.
    fireEvent.click(screen.getByTestId('sensitive-rehide'));
    await waitFor(() => expect(screen.queryByTestId('free-figure')).toBeNull());
    expectNoAmount();
  });

  it('"So entsteht die Zahl" sheet', async () => {
    const free = computeFree(input);
    const sheet = () => (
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
    );
    await setHideValues(false);
    const off = wrap(sheet());
    await shows(money(free.freeMinor));
    off.unmount();
    await setHideValues(true);
    // `hide` is the caller's masked state; the total is the sheet's own placeholder.
    wrap(
      <FormulaSheet
        open
        onClose={() => {}}
        free={free}
        data={data}
        currency="EUR"
        hide
        income="Gehalt"
        goals={[]}
        today={TODAY1}
      />,
    );
    await screen.findByTestId('formula-sheet');
    await waitFor(() => expect(screen.getByTestId('sensitive-value')).toBeTruthy());
    expectNoAmount(money(free.freeMinor));
  });

  it('page "Monat": KPIs, comparison, look ahead, forecast, charts and table', async () => {
    await setMeta(FORMULA_OPEN_KEY, true);
    const free = { input, free: computeFree(input) };
    const tab = () => (
      <OverviewTab data={data} month="2026-11" free={free} rows={{ rows: [], notices: [] }} />
    );
    await setHideValues(false);
    const off = wrap(tab());
    await shows(money(SHOP));
    expect(screen.getByTestId('kpi-expense').textContent).toBe(money(SHOP));
    off.unmount();

    await setHideValues(true);
    wrap(tab());
    await screen.findByTestId('kpi-expense');
    fireEvent.click(await screen.findByTestId('forecast-toggle'));
    await screen.findByTestId('forecast-curve');
    // The year/month table behind "Tabelle".
    fireEvent.click(screen.getByRole('button', { name: /Tabelle/ }));
    await screen.findByTestId('table-trend');
    await screen.findByTestId('formula-sheet');
    await masked();
    expectNoAmount(money(SHOP), money(RENT));
  });

  it('page "Jahr": KPIs, chart and month table', async () => {
    await setHideValues(false);
    const off = wrap(<YearView data={data} year={2026} />);
    await shows(money(SHOP + OLD + RENT));
    off.unmount();
    await setHideValues(true);
    wrap(<YearView data={data} year={2026} />);
    await screen.findByTestId('year-months');
    await masked();
    expectNoAmount(money(SHOP + OLD + RENT));
  });

  it('tab "Buchungen": every row amount', async () => {
    await setHideValues(false);
    const off = wrap(<TransactionsTab data={data} month="2026-11" onOpen={() => {}} />);
    await shows(money(SHOP));
    off.unmount();
    await setHideValues(true);
    wrap(<TransactionsTab data={data} month="2026-11" onOpen={() => {}} />);
    await screen.findByText('Laden');
    await masked();
    expectNoAmount(money(SHOP));
  });

  it('booking detail: its figure is the placeholder that reveals the view', async () => {
    const detail = () => (
      <TransactionDetail tx={shop} data={data} onEdit={() => {}} onClose={() => {}} />
    );
    await setHideValues(false);
    const off = wrap(detail());
    await shows(money(SHOP));
    off.unmount();
    await setHideValues(true);
    wrap(detail());
    await screen.findByTestId('booking-detail');
    await waitFor(() => expect(screen.getByTestId('sensitive-value')).toBeTruthy());
    expectNoAmount(money(SHOP));
    fireEvent.click(screen.getByTestId('sensitive-value'));
    await shows(money(SHOP));
  });

  it('tab "Konten": every balance', async () => {
    const giro = data.accounts.find((a) => a.id === 'giro')!;
    await setHideValues(false);
    const off = wrap(<AccountsTab data={data} />);
    await waitFor(() =>
      expect(screen.getByTestId(`balance-${giro.name}`).textContent).toMatch(/€/),
    );
    off.unmount();
    await setHideValues(true);
    wrap(<AccountsTab data={data} />);
    await screen.findByTestId(`balance-${giro.name}`);
    await masked();
    expectNoAmount();
  });

  it('tab "Verlauf": parts, chart and its change line', async () => {
    const points = netWorthSeries(data.accounts, data.txs, TODAY1, 12);
    await setHideValues(false);
    const off = wrap(<NetWorthTab data={data} all={data} points={points} />);
    await waitFor(() => expect(screen.getByTestId('net-worth-checking').textContent).toMatch(/€/));
    off.unmount();
    await setHideValues(true);
    wrap(<NetWorthTab data={data} all={data} points={points} />);
    await screen.findByTestId('net-worth-chart');
    await masked();
    expectNoAmount();
  });
});

// @vitest-environment jsdom
/**
 * QA round 8 G1, G2: what the head of "Noch frei" says. No balance entered yet: one sentence and "Kontostand
 * eintragen", no figure (block and card). In the plus: the amount. Past 0: "12,50 € fehlen" (never "über") with the
 * line under it kept. The per-day sentence of "So entsteht die Zahl" names both numbers it divides; "Monat" starts
 * with the month's sums. Invented data.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import 'fake-indexeddb/auto';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { setHideValues } from '@/core/focus/hideValues';
import { formatMoney } from '@/core/money';
import { setNow } from '@/core/time/now';
import { t } from '@/strings';
import { tFinance } from '@/strings.finance';
import { FormulaSheet } from '../components/FormulaSheet';
import { FreeBlock } from '../components/FreeBlock';
import { freeLine } from '../components/FreeParts';
import { OverviewTab } from '../components/OverviewTab';
import { asksForBalance, balanceAccountId } from '../emptyHead';
import { computeFree, noBalanceSet, type FreeInput } from '../free';
import { accountRepo, transactionRepo } from '../repo';
import type { FinanceData } from '../types';
import FreeWidget from '../widgets/FreeWidget';
import { e1, eur, scenario, TODAY1, type TxSpec } from './freeFixtures';

const money = (m: number) => formatMoney(m, 'EUR');
const nbsp = (s: string) => s.replace(/[\u00a0\u202f]/g, ' ');

/** T9-07: never a balance, two expenses (12,50 € today, 54,70 € yesterday). */
const SPENT: TxSpec[] = [
  { id: 'a', accountId: 'giro', amountMinor: eur(12.5), date: TODAY1, payee: 'Bäcker' },
  { id: 'b', accountId: 'giro', amountMinor: eur(54.7), date: '2026-11-11', payee: 'Tanken' },
];
const noBalance = () =>
  scenario({
    today: TODAY1,
    accounts: [{ id: 'giro', name: 'Girokonto', kind: 'checking', balance: 0 }],
    extra: SPENT,
  });
const plus = () => e1();
const short = () =>
  e1({
    extra: [{ id: 'big', accountId: 'giro', amountMinor: eur(300), date: TODAY1, payee: 'Laden' }],
  });

const dataOf = (input: FreeInput): FinanceData => ({
  accounts: [...input.accounts],
  txs: [...input.txs],
  categories: [],
});

function block(input: FreeInput) {
  const free = computeFree(input);
  render(
    <MemoryRouter>
      <FreeBlock res={{ input, free }} data={dataOf(input)} />
    </MemoryRouter>,
  );
  return free;
}

beforeEach(async () => {
  setNow(() => new Date('2026-11-12T10:00:00').getTime());
  for (const name of [
    'finance_account',
    'finance_category',
    'finance_transaction',
    '_meta',
    '_settings',
  ])
    await db.table(name).clear();
  await setHideValues(false);
});
afterEach(() => {
  cleanup();
  setNow();
});

describe('no balance entered (G1)', () => {
  it('is known from the accounts and bookings alone', () => {
    const r = computeFree(noBalance());
    expect(r.noBalance).toBe(true);
    expect(r.state).toBe('belowZero');
    expect(asksForBalance(r)).toBe(true);
    expect(computeFree(plus()).noBalance).toBe(false);
  });

  it('ends with an opening balance or with money coming in', () => {
    const acc = [{ id: 'giro', openingBalanceMinor: 0 }];
    const spent = SPENT.map((s) => ({ ...s, kind: 'expense' as const }));
    expect(noBalanceSet(acc, spent, TODAY1)).toBe(true);
    expect(noBalanceSet([{ id: 'giro', openingBalanceMinor: eur(5) }], spent, TODAY1)).toBe(false);
    const income = { accountId: 'giro', kind: 'income' as const, date: '2026-11-01' };
    expect(noBalanceSet(acc, [...spent, income], TODAY1)).toBe(false);
    // An income dated after today has not come in yet.
    expect(noBalanceSet(acc, [...spent, { ...income, date: '2026-11-30' }], TODAY1)).toBe(true);
  });

  it('"Kontostand eintragen" opens the counting account that has the bookings', () => {
    const input = scenario({
      today: TODAY1,
      accounts: [
        { id: 'cash', name: 'Bargeld', kind: 'cash', balance: 0 },
        { id: 'giro', name: 'Girokonto', kind: 'checking', balance: 0 },
      ],
      extra: SPENT,
    });
    const free = computeFree(input);
    expect(free.parts.spendable[0]!.accountId).toBe('cash');
    expect(balanceAccountId(free, input.txs)).toBe('giro');
  });

  it('the block says one sentence and offers "Kontostand eintragen", no figure', () => {
    block(noBalance());
    expect(screen.getByTestId('free-no-balance')).toHaveTextContent(t.finance.card.noBalance);
    expect(
      screen.getByRole('button', { name: t.finance.card.noBalanceAction }),
    ).toBeInTheDocument();
    expect(screen.queryByTestId('free-figure')).toBeNull();
    expect(document.body.textContent).not.toMatch(/fehlen|über/);
  });

  it('the card "Geld" says the same', async () => {
    await accountRepo.create(
      { name: 'Girokonto', openingBalanceMinor: 0, order: 0, kind: 'checking' },
      { id: 'giro' },
    );
    for (const s of SPENT) {
      const { id, ...rest } = s;
      await transactionRepo.create({ kind: 'expense', ...rest }, { id });
    }
    render(
      <MemoryRouter>
        <FreeWidget />
      </MemoryRouter>,
    );
    expect(await screen.findByTestId('free-no-balance')).toHaveTextContent(
      t.finance.card.noBalance,
    );
    expect(screen.queryByTestId('free-figure')).toBeNull();
    // The button opens the account with the focus in "Kontostand heute" (the bookings are there).
    fireEvent.click(screen.getByRole('button', { name: t.finance.card.noBalanceAction }));
    const field = await screen.findByLabelText(tFinance.balanceToday, { exact: false });
    await waitFor(() => expect(document.activeElement).toBe(field));
  });
});

describe('the head sentence with a balance (G1)', () => {
  it('in the plus: the amount, and its line', async () => {
    const free = block(plus());
    expect(free.state).toBe('normal');
    const figure = await screen.findByTestId('free-figure');
    await waitFor(() =>
      expect(nbsp(figure.textContent ?? '')).toContain(nbsp(money(free.todayMinor))),
    );
    expect(document.body.textContent).not.toMatch(/fehlen|über/);
    const line = freeLine(free, 'today', 'Gehalt', money);
    expect(line.amounts.length).toBeGreaterThan(0);
    expect(nbsp(screen.getByTestId('free-line').textContent ?? '')).toContain(
      nbsp(line.amounts[0]!),
    );
  });

  it('past 0: "… fehlen", never "über", and the line under it stays', async () => {
    const free = block(short());
    expect(free.todayOverMinor).toBeGreaterThan(0);
    const el = await screen.findByTestId('free-figure');
    await waitFor(() =>
      expect(nbsp(el.textContent ?? '')).toContain(nbsp(`${money(free.todayOverMinor)} fehlen`)),
    );
    expect(el.textContent).not.toContain('über');
    expect(screen.getByTestId('free-line').textContent).not.toBe('');
  });

  it('in English: "… short"', async () => {
    const { finance } = await import('@/i18n/locales/en/finance');
    expect(finance.free.over('€12.50')).toBe('€12.50 short');
  });
});

describe('the per-day sentence (G1)', () => {
  it('names the amount it divides, the days and what was spent today', () => {
    const input = short();
    const free = computeFree(input);
    render(
      <MemoryRouter>
        <FormulaSheet
          open
          onClose={() => {}}
          free={free}
          data={dataOf(input)}
          currency="EUR"
          hide={false}
          income="Gehalt"
          goals={[]}
          today={TODAY1}
        />
      </MemoryRouter>,
    );
    const text = nbsp(screen.getByTestId('formula-per-day').textContent ?? '');
    expect(text).toContain(nbsp(money(free.freeMinor + free.spentTodayMinor)));
    expect(text).toContain(`${free.days} Tage`);
    expect(text).toContain(nbsp(money(free.spentTodayMinor)));
  });
});

describe('"Monat" starts with the month\'s sums (G2)', () => {
  it('one line "Ausgegeben im November … · Eingenommen …" above "Noch frei"', async () => {
    const input = plus();
    const free = computeFree(input);
    render(
      <MemoryRouter>
        <OverviewTab
          data={dataOf(input)}
          month="2026-11"
          free={{ input, free }}
          rows={{ rows: [], notices: [] }}
        />
      </MemoryRouter>,
    );
    const line = screen.getByTestId('month-sums');
    await waitFor(() => expect(nbsp(line.textContent ?? '')).toContain(nbsp(money(eur(2400)))));
    const text = nbsp(line.textContent ?? '');
    expect(text).toMatch(/^Ausgegeben im November /);
    expect(text).toContain('Eingenommen');
    // Before the block "Noch frei" in the document.
    const blockEl = screen.getByTestId('free-block');
    expect(line.compareDocumentPosition(blockEl) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

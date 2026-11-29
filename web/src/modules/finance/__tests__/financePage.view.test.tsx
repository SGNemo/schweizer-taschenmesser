// @vitest-environment jsdom
/**
 * The finance page reordered (finance & saving package 6, hand-off 06 "Tests"): card and page draw "Noch frei" from
 * one result; "Was noch kommt" reads `parts.going` (rows, sum, "Alle ‹n› anzeigen", links, the only red); the account
 * row's mark; hidden values. All data invented.
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { setHideValues } from '@/core/focus/hideValues';
import { setNow } from '@/core/time/now';
import { ComingList } from '../components/ComingList';
import { FreeBlock } from '../components/FreeBlock';
import { accountMeta } from '../components/Tabs';
import { computeFree, type FreeInput } from '../free';
import type { FinanceData } from '../types';
import { FreeCore } from '../widgets/FreeWidget';
import { e1, e2, eur, TODAY1, type TxSpec } from './freeFixtures';

const spend = (amount: number): TxSpec => ({
  id: `x-${amount}`,
  accountId: 'giro',
  amountMinor: eur(amount),
  date: TODAY1,
});
const dataOf = (input: FreeInput): FinanceData => ({
  accounts: [...input.accounts],
  categories: [],
  txs: [...input.txs],
});
const resOf = (input: FreeInput) => ({ input, free: computeFree(input) });
const wrap = (node: React.ReactNode) => render(<MemoryRouter>{node}</MemoryRouter>);

beforeEach(async () => {
  for (const t of ['_meta', '_settings']) await db.table(t).clear();
  await setHideValues(false);
});
afterEach(() => setNow());

describe('one number: card and page', () => {
  it.each([
    ['1 E1', e1(), '2026-11-12'],
    ['5 + 60,00', e1({ extra: [spend(60)] }), '2026-11-12'],
    ['6 + 750,00', e1({ extra: [spend(750)] }), '2026-11-12'],
    ['7 waiting', e2('2026-11-15'), '2026-11-15'],
  ])('%s: the same figure and line', async (_name, input, day) => {
    setNow(() => new Date(`${day}T10:00:00`).getTime());
    const res = resOf(input);
    const data = dataOf(input);
    const card = wrap(
      <div data-testid="card">
        <FreeCore res={res} data={data} hide={false} />
      </div>,
    );
    const cardFigure = (await within(card.container).findByTestId('free-figure')).textContent;
    const cardLine = within(card.container).getByTestId('free-line').textContent;
    card.unmount();
    const page = wrap(<FreeBlock res={res} data={data} hide={false} />);
    expect((await within(page.container).findByTestId('free-figure')).textContent).toBe(cardFigure);
    expect(within(page.container).getByTestId('free-line').textContent).toBe(cardLine);
    // The page names its block with an h2 (A11Y §9).
    expect(screen.getByRole('heading', { level: 2 }).textContent).toMatch(/Noch (frei|da)/);
  });
});

describe('Was noch kommt', () => {
  beforeEach(() => setNow(() => new Date('2026-11-12T10:00:00').getTime()));

  it('E1: six rows by date, the passed deadline in words, the sum is "Geht sicher ab"', () => {
    const res = resOf(e1());
    wrap(<ComingList free={res.free} data={dataOf(res.input)} currency="EUR" hide={false} />);
    const rows = screen.getAllByTestId('coming-row');
    expect(rows.map((r) => r.querySelector('span span')?.textContent)).toEqual([
      'Radladen Kette & Co',
      'Streamly',
      'Stadtwerke Musterstadt',
      'Fitwerk',
      'Zahnarzt Dr. Beispiel',
      'Wolkenplatz',
    ]);
    expect(screen.getByTestId('coming-overdue').textContent).toMatch(/Frist war am 10\. Nov\./);
    expect(screen.queryByTestId('coming-all')).toBeNull();
    expect(screen.getByTestId('coming-sum').textContent).toMatch(/Zusammen.*297,28/);
    expect(res.free.goingMinor).toBe(29728);
    // Links per source; the name for screen readers carries the long date and the amount.
    expect(rows[0]!.getAttribute('href')).toBe('/invoices?open=rad');
    expect(rows[1]!.getAttribute('href')).toBe('/subscriptions?open=streamly');
    expect(rows[2]!.getAttribute('aria-label')).toMatch(
      /^Stadtwerke Musterstadt, Dienstag, 17\. November, 86,40/,
    );
  });

  it('a seventh row: six shown and "Alle 7 anzeigen", which opens all in place', () => {
    const base = e1();
    const rent = {
      id: 'rent',
      accountId: 'giro',
      kind: 'expense' as const,
      amountMinor: eur(30),
      date: '2026-10-25',
      repeat: 'monthly' as const,
      payee: 'Garage',
      createdAt: 1,
      updatedAt: 1,
      deviceId: 'd',
      deletedAt: null,
      _f: {},
    };
    const input = { ...base, txs: [...base.txs, rent] } as FreeInput;
    const res = resOf(input);
    wrap(<ComingList free={res.free} data={dataOf(input)} currency="EUR" hide={false} />);
    expect(screen.getAllByTestId('coming-row')).toHaveLength(6);
    fireEvent.click(screen.getByRole('button', { name: 'Alle 7 anzeigen' }));
    const rows = screen.getAllByTestId('coming-row');
    expect(rows).toHaveLength(7);
    const garage = rows.find((r) => r.textContent?.includes('Garage'))!;
    expect(garage.getAttribute('href')).toBe('/finance?tab=transactions&open=rent');
  });

  it('nothing planned: the one line', () => {
    const input = e1({ charges: [], invoices: [] });
    const res = resOf(input);
    wrap(<ComingList free={res.free} data={dataOf(input)} currency="EUR" hide={false} />);
    expect(screen.getByTestId('coming-empty').textContent).toBe(
      'Bis zum 30. Nov. ist nichts Geplantes eingetragen.',
    );
  });

  it('values hidden: no amount in the block', async () => {
    await setHideValues(true);
    const res = resOf(e1());
    const { container } = wrap(
      <ComingList free={res.free} data={dataOf(res.input)} currency="EUR" hide />,
    );
    expect(container.textContent).not.toMatch(/\d\s?€/);
    for (const row of screen.getAllByTestId('coming-row'))
      expect(row.getAttribute('aria-label')).toMatch(/Betrag ausgeblendet$/);
  });

  it('values hidden: the block "Noch frei" shows no amount', async () => {
    await setHideValues(true);
    const res = resOf(e1());
    const { container } = wrap(<FreeBlock res={res} data={dataOf(res.input)} hide />);
    await waitFor(() => expect(container.textContent).toContain('Betrag ausgeblendet'));
    expect(container.textContent).not.toMatch(/\d\s?€/);
  });
});

describe('Konten', () => {
  it('a savings account (unset) carries the mark "zählt nicht mit"; cash does not', () => {
    expect(accountMeta({ name: 'Sparkonto', kind: 'savings' })).toBe('zählt nicht mit');
    expect(accountMeta({ name: 'Bargeld', kind: 'cash' })).toBeUndefined();
    expect(accountMeta({ name: 'Tagesgeld', kind: 'savings', counts: true })).toBe('Sparkonto');
  });
});

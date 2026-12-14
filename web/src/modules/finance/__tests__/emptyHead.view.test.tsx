// @vitest-environment jsdom
/**
 * QA round 7 E4: a fresh account without any booking shows no big "0,00 €" on the page; the empty state (one sentence,
 * one button) carries it. The head figure itself is drawn by the frame (`HeroSlot`), so its rule is tested as a pure
 * function. Invented data.
 */
import { cleanup, render, screen } from '@testing-library/react';
import 'fake-indexeddb/auto';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { setNow } from '@/core/time/now';
import { tFinance } from '@/strings.finance';
import { headFigureHasNoBase } from '../emptyHead';
import { computeFree } from '../free';
import { accountRepo } from '../repo';
import FinancePage from '../routes/FinancePage';
import { e1, eur } from './freeFixtures';

beforeEach(async () => {
  setNow(() => new Date(2026, 10, 12, 10, 0).getTime());
  for (const table of db.tables) if (table.name.startsWith('finance_')) await table.clear();
});
afterEach(() => {
  cleanup();
  setNow();
});

describe('Finanzen without a booking (E4): the page', () => {
  it('shows one sentence and one button, no zero amount', async () => {
    await accountRepo.create({ name: 'Giro', openingBalanceMinor: 0, order: 0, kind: 'checking' });
    render(
      <MemoryRouter initialEntries={['/finance']}>
        <FinancePage />
      </MemoryRouter>,
    );
    const empty = await screen.findByTestId('finance-empty');
    expect(empty).toHaveTextContent(tFinance.emptyFirst);
    expect(screen.getAllByRole('button', { name: tFinance.emptyAction })).toHaveLength(1);
    expect(document.body.textContent).not.toMatch(/0,00\s€/);
  });
});

describe('Finanzen without a booking (E4): the head figure', () => {
  const base = e1();
  const free = (opening: number) =>
    computeFree({
      ...base,
      accounts: base.accounts.map((a) => ({ ...a, openingBalanceMinor: opening })),
      txs: [],
      charges: [],
      invoices: [],
      reserves: [],
    });

  it('has no base: an account at 0, no booking, nothing coming up', () => {
    expect(headFigureHasNoBase(true, free(0), 0)).toBe(true);
  });
  it('has a base once money is on the account', () => {
    expect(headFigureHasNoBase(true, free(eur(500)), eur(500))).toBe(false);
  });
  it('has a base once something was booked', () => {
    expect(headFigureHasNoBase(false, free(0), 0)).toBe(false);
  });
  it('another currency (no result of its own): its balance decides', () => {
    expect(headFigureHasNoBase(true, undefined, 0)).toBe(true);
    expect(headFigureHasNoBase(true, undefined, eur(5))).toBe(false);
  });
  it('"Verlauf" asks without a result of its own: a savings account with money is a base', () => {
    // free money says nothing (the savings account does not count), the net worth does
    expect(headFigureHasNoBase(true, free(0), 0)).toBe(true);
    expect(headFigureHasNoBase(true, undefined, eur(5000))).toBe(false);
  });
  it('no account: the head has its own branch', () => {
    expect(headFigureHasNoBase(true, { ...free(0), state: 'noAccount' }, undefined)).toBe(false);
  });
});

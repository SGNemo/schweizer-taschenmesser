// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import 'fake-indexeddb/auto';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { setHideValues } from '@/core/focus/hideValues';
import { setNow } from '@/core/time/now';
import { accountRepo, transactionRepo } from '../repo';
import FreeWidget from '../widgets/FreeWidget';

const card = () =>
  render(
    <MemoryRouter>
      <FreeWidget />
    </MemoryRouter>,
  );

beforeEach(async () => {
  setNow(() => new Date('2026-11-12T10:00:00').getTime());
  for (const t of [
    'finance_account',
    'finance_category',
    'finance_transaction',
    '_meta',
    '_settings',
  ])
    await db.table(t).clear();
  await accountRepo.create(
    { name: 'Girokonto', openingBalanceMinor: 103430 - 240000, order: 0, kind: 'checking' },
    { id: 'giro' },
  );
  await accountRepo.create(
    { name: 'Sparkonto', openingBalanceMinor: 275000, order: 1, kind: 'savings' },
    { id: 'save' },
  );
  await transactionRepo.create(
    {
      accountId: 'giro',
      kind: 'income',
      amountMinor: 240000,
      date: '2026-11-01',
      repeat: 'monthly',
      payee: 'Arbeitgeber',
    },
    { id: 'sal' },
  );
});

afterEach(() => setNow());

describe('card "Geld"', () => {
  it('shows "Noch frei" today and the line with the next salary', async () => {
    await setHideValues(false);
    card();
    const figure = await screen.findByTestId('free-figure');
    // 1.034,30 € for 19 days.
    await waitFor(() => expect(figure.textContent).toMatch(/54,43\s€/));
    expect(screen.getByTestId('free-line').textContent).toMatch(/Gehalt kommt am 1\. Dez\./);
  });

  it('with "Werte ausblenden" no amount and no bar width is shown', async () => {
    await setHideValues(true);
    const { container } = card();
    await screen.findByTestId('free-card');
    await waitFor(() =>
      expect(screen.getByTestId('free-line').textContent).toContain('Betrag ausgeblendet'),
    );
    expect(container.textContent).not.toMatch(/\d\s?€/);
    for (const bar of container.querySelectorAll<HTMLElement>('[role="progressbar"] > div'))
      expect(bar.style.transform).toBe('scaleX(0)');
  });
});

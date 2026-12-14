// @vitest-environment jsdom
/**
 * "Geht das?" as the person sees it (handoff 02, A11Y §4): the answer from `check.ts`, one primary only for "fits
 * today", the hidden answer with "Werte ausblenden". Invented data: Girokonto 1.034,30 €, salary on the 1st, today
 * 2026-11-12 (Heute 54,43 € · 19 days).
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import 'fake-indexeddb/auto';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { setHideValues } from '@/core/focus/hideValues';
import { setNow } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { CheckSheet } from '../components/CheckSheet';
import { accountRepo, categoryRepo, transactionRepo } from '../repo';

const sheet = (cents?: number, title?: string) =>
  render(
    <MemoryRouter>
      <CheckSheet open onClose={() => {}} initialCents={cents} initialTitle={title} />
    </MemoryRouter>,
  );

const primaries = () =>
  document.querySelectorAll('[data-testid="check-sheet"] [data-variant="primary"]');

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
  await transactionRepo.create(
    {
      accountId: 'giro',
      kind: 'income',
      amountMinor: 240000,
      date: '2026-11-01',
      repeat: 'monthly',
    },
    { id: 'sal' },
  );
});
afterEach(() => setNow());

describe('"Passt das?"', () => {
  it('nothing typed: the fields and the prompt, no rows, no primary', async () => {
    await setHideValues(false);
    sheet();
    await screen.findByText(
      'Passt ein Kauf noch in „Noch frei“? Ein Betrag reicht für die Antwort.',
    );
    expect(screen.queryByTestId('check-rows')).toBeNull();
    expect(primaries()).toHaveLength(0);
    // Visible labels, bound to their fields (A11Y open finding 7).
    expect(screen.getByLabelText('Betrag')).toBeTruthy();
    expect(screen.getByLabelText('Wofür? (optional)')).toBeTruthy();
  });

  it('fits today: sentence 1, three rows, "Ausgeben und buchen" is the one primary', async () => {
    await setHideValues(false);
    sheet(1290, 'Bäcker');
    const s = await screen.findByTestId('check-sentence');
    expect(s.textContent?.replace(/\s/g, ' ')).toBe('Passt. Danach sind heute noch 41,53 € frei.');
    expect(screen.getByTestId('check-rows').querySelectorAll('dt')).toHaveLength(3);
    expect(primaries()).toHaveLength(1);
    expect(screen.getByTestId('check-spend').getAttribute('data-variant')).toBe('primary');
  });

  it('the week carries it: sentence 2 and no primary', async () => {
    await setHideValues(false);
    sheet(6000);
    const s = await screen.findByTestId('check-sentence');
    expect(s.textContent).toMatch(/^Mehr als heute frei ist\./);
    expect(primaries()).toHaveLength(0);
  });

  it('over the horizon: only the horizon row with its minus read as a word', async () => {
    await setHideValues(false);
    sheet(200000);
    const s = await screen.findByTestId('check-sentence');
    expect(s.textContent?.replace(/\s/g, ' ')).toBe(
      'Das ist mehr, als bis zum 30. Nov. frei ist. Es fehlen 965,70 €.',
    );
    const rows = screen.getByTestId('check-rows');
    expect(rows.querySelectorAll('dt')).toHaveLength(1);
    expect(rows.textContent).toContain('minus');
    expect(primaries()).toHaveLength(0);
  });

  it('typing recomputes live', async () => {
    await setHideValues(false);
    sheet();
    fireEvent.change(await screen.findByLabelText('Betrag'), { target: { value: '12,90' } });
    await waitFor(() => expect(screen.getByTestId('check-sheet').dataset.answer).toBe('today'));
    fireEvent.change(screen.getByLabelText('Betrag'), { target: { value: '60' } });
    await waitFor(() => expect(screen.getByTestId('check-sheet').dataset.answer).toBe('week'));
  });

  it('with hidden values: the hidden answer instead of the verdict, no amount, no primary', async () => {
    await setHideValues(true);
    sheet(1290);
    await screen.findByTestId('check-hidden');
    const body = screen.getByTestId('check-sheet');
    expect(body.textContent).toContain('Die Antwort enthält Beträge. Zum Einblenden tippen');
    expect(screen.queryByTestId('check-sentence')).toBeNull();
    expect(body.textContent).not.toMatch(/\d\s?€/);
    expect(body.textContent).toContain('Betrag ausgeblendet');
    expect(primaries()).toHaveLength(0);
  });

  it('from a link ("toast"): "Ausgeben und buchen" books, and the toast takes it back', async () => {
    await setHideValues(false);
    useUiStore.setState({ toasts: [] });
    render(
      <MemoryRouter>
        <CheckSheet open onClose={() => {}} initialCents={1290} confirmIn="toast" />
      </MemoryRouter>,
    );
    await screen.findByTestId('check-sentence');
    fireEvent.click(screen.getByTestId('check-spend'));
    await waitFor(async () => expect(await transactionRepo.active().count()).toBe(2));
    const toast = useUiStore.getState().toasts.at(-1)!;
    expect(toast.message.replace(/\s/g, ' ')).toBe('12,90 € erfasst');
    toast.action!.run();
    await waitFor(async () => expect(await transactionRepo.active().count()).toBe(1));
  });

  it('the guessed category is a menu button ("Lebensmittel, ändern") with arrow keys and Esc', async () => {
    await setHideValues(false);
    await categoryRepo.create({ name: 'Lebensmittel', kind: 'expense' }, { id: 'food' });
    await categoryRepo.create({ name: 'Freizeit', kind: 'expense' }, { id: 'fun' });
    await transactionRepo.create({
      accountId: 'giro',
      kind: 'expense',
      amountMinor: 450,
      date: '2026-11-10',
      payee: 'Bäckerei Beispiel',
      categoryId: 'food',
    });
    sheet(1290, 'Bäckerei Beispiel');
    const chip = await screen.findByRole('button', { name: 'Lebensmittel, ändern' });
    expect(chip.getAttribute('aria-haspopup')).toBe('menu');
    expect(chip.getAttribute('aria-pressed')).toBeNull();
    fireEvent.click(chip);
    const menu = await screen.findByRole('menu', { name: 'Kategorie' });
    const checked = screen.getByRole('menuitemradio', { name: 'Lebensmittel' });
    await waitFor(() => expect(document.activeElement).toBe(checked));
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    fireEvent.click(document.activeElement as HTMLElement);
    await screen.findByRole('button', { name: 'Freizeit, ändern' });
    expect(screen.queryByRole('menu')).toBeNull();
  });
});

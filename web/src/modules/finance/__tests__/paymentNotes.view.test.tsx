// @vitest-environment jsdom
/**
 * Package 5 views: the group "Vorschläge" (names with the merchant, focus after an action, hidden values in rows and
 * the "… gebucht" toast) and the settings row (only with the service, turning it on opens the sheet and changes
 * nothing by itself; the apps are handed over only once Android grants the access). Invented data only.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { setMeta } from '@/core/db/metaKv';
import { setHideValues } from '@/core/focus/hideValues';
import { getPlatform, setPlatform } from '@/core/platform';
import { createFakePaymentNotes } from '@/core/platform/fakePaymentNotes';
import { createWebPlatform } from '@/core/platform/web';
import { setNow } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { accountRepo, categoryRepo, transactionRepo } from '../repo';
import NotesRow from '../notes/NotesRow';
import { SuggestionGroup } from '../notes/SuggestionGroup';
import { SUGGESTIONS_KEY, readSuggestions, type Suggestion } from '../notes/suggestions';
import type { FinanceData } from '../types';

const s = (o: Partial<Suggestion>): Suggestion => ({
  id: 'a',
  app: 'wallet',
  amountMinor: 1290,
  currency: 'EUR',
  merchant: 'Bäckerei Beispiel',
  day: '2026-11-12',
  ...o,
});
const LIST = [
  s({ id: 'a' }),
  s({ id: 'b', app: 'paypal', maybeSame: true }),
  s({ id: 'c', merchant: 'Buchladen Seitenweise', amountMinor: 1699, day: '2026-11-11' }),
];

const load = async (): Promise<FinanceData> => ({
  accounts: await accountRepo.active().toArray(),
  categories: await categoryRepo.active().toArray(),
  txs: await transactionRepo.active().toArray(),
});

type Win = { __tmPaymentNotes?: unknown };
const web = getPlatform();

beforeEach(async () => {
  setNow(() => new Date(2026, 10, 12, 10, 0).getTime());
  for (const c of ['account', 'category', 'transaction']) await db.table(`finance_${c}`).clear();
  await db.table('_meta').clear();
  await accountRepo.create({ name: 'Girokonto', openingBalanceMinor: 0, order: 0 });
  await setMeta(SUGGESTIONS_KEY, LIST);
  useUiStore.setState({ toasts: [] });
  delete (window as unknown as Win).__tmPaymentNotes;
});
afterEach(() => {
  cleanup();
  setNow();
  setPlatform(web);
});

describe('<SuggestionGroup>', () => {
  it('rows: merchant, amount, day word, "vielleicht dieselbe Zahlung"; buttons named with the merchant; the footnote', async () => {
    render(<SuggestionGroup data={await load()} />);
    const rows = await screen.findAllByTestId('payment-suggestion');
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringMatching(/12,90\s€/),
      expect.stringContaining('vielleicht dieselbe Zahlung'),
      expect.stringContaining('gestern'),
    ]);
    expect(rows[0]!.textContent).toContain('heute');
    expect(screen.getAllByRole('button', { name: 'Bäckerei Beispiel buchen' })).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'Buchladen Seitenweise verwerfen' })).toBeTruthy();
    expect(
      screen.getByText(
        'Aus Benachrichtigungen von PayPal und Google Wallet. Nichts wird von selbst gebucht.',
      ),
    ).toBeTruthy();
    expect(
      screen
        .getAllByRole('button', { name: /buchen$/ })
        .every((b) => b.className.includes('secondary') || !b.className.includes('primary')),
    ).toBe(true);
  });

  it('hidden values: no amount in the rows nor in the "… gebucht" toast', async () => {
    await setHideValues(true);
    render(<SuggestionGroup data={await load()} />);
    const box = await screen.findByTestId('payment-suggestions');
    expect(box.textContent).not.toMatch(/€|\d+,\d\d/);
    fireEvent.click(screen.getByRole('button', { name: 'Buchladen Seitenweise buchen' }));
    await waitFor(() => expect(useUiStore.getState().toasts).toHaveLength(1));
    const toast = useUiStore.getState().toasts[0]!;
    expect(toast.message).toBe('Betrag ausgeblendet gebucht');
    expect(toast.message).not.toMatch(/€|\d/);
    expect(toast.lead?.label).toBe('Ändern');
    expect(toast.action?.label).toBe('Rückgängig');
    await setHideValues(false);
  });

  it('"Buchen" books once, covers its twin and moves the focus to the next "Buchen"; "Verwerfen" gives an undo toast', async () => {
    const view = render(<SuggestionGroup data={await load()} />);
    await screen.findAllByTestId('payment-suggestion');
    fireEvent.click(screen.getAllByRole('button', { name: 'Bäckerei Beispiel buchen' })[0]!);
    await waitFor(async () => expect(await transactionRepo.active().count()).toBe(1));
    view.rerender(<SuggestionGroup data={await load()} />);
    await waitFor(() => expect(document.activeElement?.getAttribute('data-book')).toBe('c'));
    expect(useUiStore.getState().toasts[0]!.message).toMatch(/^12,90\s€ gebucht$/);
    fireEvent.click(screen.getByRole('button', { name: 'Buchladen Seitenweise verwerfen' }));
    await waitFor(() => expect(useUiStore.getState().toasts[0]!.message).toBe('Verworfen.'));
    await waitFor(async () => expect((await readSuggestions()).map((x) => x.id)).toEqual(['b']));
    act(() => useUiStore.getState().toasts[0]!.action!.run());
    await waitFor(async () =>
      expect((await readSuggestions()).map((x) => x.id)).toEqual(['b', 'c']),
    );
    expect(await transactionRepo.active().count()).toBe(1);
  });
});

describe('<NotesRow>', () => {
  it("does not exist without the service (web, desktop) nor while Nemo's list is empty", async () => {
    const { container } = render(<NotesRow />);
    expect(container.textContent).toBe('');
    cleanup();
    const empty = createFakePaymentNotes();
    setPlatform({
      ...createWebPlatform(),
      paymentNotes: { ...empty, status: async () => ({ granted: false, apps: [] }) },
    });
    const again = render(<NotesRow />);
    await new Promise((r) => setTimeout(r, 20));
    expect(again.container.textContent).toBe('');
  });

  it('off by default; switching on opens the sheet and changes nothing; not granted → still off; granted → the apps are set', async () => {
    setPlatform({ ...createWebPlatform(), paymentNotes: createFakePaymentNotes() });
    render(<NotesRow />);
    const sw = await screen.findByRole('switch', { name: 'Zahlungen aus Benachrichtigungen' });
    expect(sw.getAttribute('aria-checked')).toBe('false');
    expect(screen.getByText('Aus')).toBeTruthy();
    fireEvent.click(sw);
    await screen.findByText(/Android gibt Nemo dafür Zugriff auf alle Benachrichtigungen/);
    const fake = (
      window as unknown as {
        __tmPaymentNotes: {
          apps: { ticked: boolean }[];
          opened: number;
          granted: boolean;
          rebinds: number;
        };
      }
    ).__tmPaymentNotes;
    expect(fake.apps.every((a) => !a.ticked)).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }));
    expect(screen.getByRole('group', { name: 'Von welchen Apps?' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Google Wallet' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Weiter' }));
    fireEvent.click(screen.getByRole('button', { name: 'Zugriff erlauben' }));
    await waitFor(() => expect(fake.opened).toBe(1));
    expect(screen.getByText('Einstellungen → Apps → Nemo öffnen.')).toBeTruthy();
    // Back without the access: nothing changes.
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    await new Promise((r) => setTimeout(r, 20));
    expect(fake.apps.every((a) => !a.ticked)).toBe(true);
    // Allowed: back again, now on.
    fireEvent.click(screen.getByRole('button', { name: 'Zugriff erlauben' }));
    await waitFor(() => expect(fake.opened).toBe(2));
    fake.granted = true;
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    await screen.findByText('Eingeschaltet. Vorschläge erscheinen bei den Buchungen.');
    expect(fake.apps.every((a) => a.ticked)).toBe(true);
    expect(fake.rebinds).toBe(1);
  });

  it('switching off clears the suggestions and says Android still grants the access', async () => {
    const service = createFakePaymentNotes();
    setPlatform({ ...createWebPlatform(), paymentNotes: service });
    await service.setApps(['wallet', 'paypal']);
    (window as unknown as { __tmPaymentNotes: { granted: boolean } }).__tmPaymentNotes.granted =
      true;
    render(<NotesRow />);
    const sw = await screen.findByRole('switch', { name: 'Zahlungen aus Benachrichtigungen' });
    await waitFor(() => expect(sw.getAttribute('aria-checked')).toBe('true'));
    expect(screen.getByText('Google Wallet, PayPal')).toBeTruthy();
    fireEvent.click(sw);
    await screen.findByText(
      'Ausgeschaltet. Wartende Vorschläge sind gelöscht. Nemo liest keine Benachrichtigungen mehr.',
    );
    expect(screen.getByRole('button', { name: 'Android-Einstellungen öffnen' })).toBeTruthy();
    expect(await readSuggestions()).toEqual([]);
  });
});

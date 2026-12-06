import { expect, test, type Page } from '@playwright/test';
import { ready, showAllWidgets } from './helpers';

/**
 * Payment notifications as suggestions (finance & saving, package 5), Android build with the faked plugin
 * (`core/platform/fakePaymentNotes.ts`, E2E builds only): switched on through the explaining sheet, a note becomes a
 * suggestion on Buchungen and a line on the card "Geld"; nothing is booked before "Buchen". Invented data.
 */

const ENVELOPE = { createdAt: 1, updatedAt: 1, deviceId: 'e2e', deletedAt: null, _f: {} };

type Fake = {
  granted: boolean;
  queue: unknown[];
  opened: number;
};

async function putAccount(page: Page) {
  await page.evaluate(
    (envelope) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(['finance_account'], 'readwrite');
          tx.objectStore('finance_account').put({
            ...envelope,
            id: 'giro',
            name: 'Girokonto',
            openingBalanceMinor: 100000,
            order: 0,
          });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    ENVELOPE,
  );
}

async function bookings(page: Page): Promise<{ payee?: string; amountMinor: number }[]> {
  return page.evaluate(
    () =>
      new Promise<{ payee?: string; amountMinor: number }[]>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const req = open.result
            .transaction('finance_transaction')
            .objectStore('finance_transaction')
            .getAll();
          req.onsuccess = () => {
            open.result.close();
            resolve(
              (req.result as { deletedAt: number | null; payee?: string; amountMinor: number }[])
                .filter((r) => r.deletedAt === null)
                .map((r) => ({ payee: r.payee, amountMinor: r.amountMinor })),
            );
          };
          req.onerror = () => reject(req.error);
        };
      }),
  );
}

const fake = (page: Page, fn: (f: Fake) => void) =>
  page.evaluate((src) => {
    const w = window as unknown as { __tmPaymentNotes: Fake };
    new Function('f', src)(w.__tmPaymentNotes);
    document.dispatchEvent(new Event('visibilitychange'));
  }, `(${fn.toString()})(f)`);

test('Android: switched on through the sheet, a payment becomes a suggestion and is booked only by "Buchen"', async ({
  page,
}) => {
  await showAllWidgets(page);
  await page.addInitScript(() => localStorage.setItem('__tmPlatformKind', 'android'));
  await ready(page, '/');
  await putAccount(page);
  await ready(page, '/settings/modules/finance');

  const sw = page.getByRole('switch', { name: 'Zahlungen aus Benachrichtigungen' });
  await expect(sw).toHaveAttribute('aria-checked', 'false');
  await sw.click();
  const sheet = page.getByRole('dialog', { name: 'Zahlungen aus Benachrichtigungen' });
  await expect(sheet).toContainText('Nemo tut das nie.');
  await sheet.getByRole('button', { name: 'Weiter' }).click();
  await expect(sheet.getByRole('checkbox', { name: 'Google Wallet' })).toBeChecked();
  await sheet.getByRole('button', { name: 'Weiter' }).click();
  await sheet.getByRole('button', { name: 'Zugriff erlauben' }).click();
  await expect(sheet).toContainText('Eingeschränkte Einstellungen zulassen');
  // The user allows it on Android's page and comes back.
  await fake(page, (f) => {
    f.granted = true;
  });
  await expect(sheet).toContainText('Eingeschaltet. Vorschläge erscheinen bei den Buchungen.');
  await sheet.getByRole('button', { name: 'Fertig' }).click();
  await expect(sw).toHaveAttribute('aria-checked', 'true');

  // A payment arrives while Nemo is in the background; back in front it waits as a suggestion.
  await fake(page, (f) => {
    f.queue.push({
      app: 'wallet',
      amountMinor: 1290,
      currency: 'EUR',
      merchant: 'Bäckerei Beispiel',
      day: new Date().toLocaleDateString('sv-SE'),
    });
  });
  // Drained by the app (the fake's queue is empty again) – and nothing booked.
  await expect
    .poll(() =>
      page.evaluate(
        () => (window as unknown as { __tmPaymentNotes: Fake }).__tmPaymentNotes.queue.length,
      ),
    )
    .toBe(0);
  expect(await bookings(page)).toEqual([]);

  await ready(page, '/');
  const line = page.getByTestId('widget-finance:free').getByTestId('free-suggestions');
  await expect(line).toHaveText('1 Vorschlag aus Zahlungen');
  await line.click();
  const group = page.getByTestId('payment-suggestions');
  await expect(group).toContainText('Bäckerei Beispiel');
  await expect(group).toContainText(
    'Aus Benachrichtigungen von Google Wallet. Nichts wird von selbst gebucht.',
  );
  expect(await bookings(page)).toEqual([]);
  await group.getByRole('button', { name: 'Bäckerei Beispiel buchen' }).click();
  await expect(page.getByText(/12,90\s€ gebucht/)).toBeVisible();
  await expect(group).toHaveCount(0);
  expect(await bookings(page)).toEqual([{ payee: 'Bäckerei Beispiel', amountMinor: 1290 }]);
});

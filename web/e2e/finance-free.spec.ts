import { expect, test, type Page } from '@playwright/test';
import { ready, showAllWidgets } from './helpers';

/**
 * The card "Geld" (finance & saving, package 1): typing an amount books it and "Noch frei" falls, "Rückgängig"
 * restores it; the main income waits for "Ist da", which books once, and its undo takes the booking and the stored
 * period rest back. Invented data.
 */

const ENVELOPE = { createdAt: 1, updatedAt: 1, deviceId: 'e2e', deletedAt: null, _f: {} };

async function putFinance(page: Page, accounts: object[], txs: object[]) {
  await page.evaluate(
    ({ accounts, txs, envelope }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(['finance_account', 'finance_transaction'], 'readwrite');
          for (const a of accounts) tx.objectStore('finance_account').put({ ...envelope, ...a });
          for (const t of txs) tx.objectStore('finance_transaction').put({ ...envelope, ...t });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    { accounts, txs, envelope: ENVELOPE },
  );
}

/** Rows of one store, read straight from IndexedDB. */
async function rows<T>(page: Page, store: string): Promise<T[]> {
  return page.evaluate(
    (store) =>
      new Promise<T[]>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const req = db.transaction(store).objectStore(store).getAll();
          req.onsuccess = () => {
            db.close();
            resolve(req.result as T[]);
          };
          req.onerror = () => reject(req.error);
        };
      }),
    store,
  );
}

/** Girokonto at 1.034,30 € after the salary of the 1st (2.400,00 €, monthly). */
const GIRO = {
  id: 'giro',
  name: 'Girokonto',
  openingBalanceMinor: 103430 - 240000,
  order: 0,
  kind: 'checking',
};
const salary = (due: string) => ({
  id: `rep-sal-${due}`,
  accountId: 'giro',
  kind: 'income',
  amountMinor: 240000,
  date: due,
  repeat: 'monthly',
  repeatOf: 'sal',
  payee: 'Arbeitgeber',
});

test.beforeEach(async ({ page }) => {
  await showAllWidgets(page);
});

test('typing an amount and Enter books it, the figure falls, "Rückgängig" restores it', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-11-12T10:00:00'));
  await ready(page, '/');
  await putFinance(page, [GIRO], [salary('2026-11-01')]);
  await ready(page, '/');
  const card = page.getByTestId('widget-finance:free');
  // 1.034,30 € for 19 days: 54,43 € today.
  await expect(card.getByTestId('free-figure')).toContainText(/54,43\s€/);
  await expect(card.getByTestId('free-line')).toContainText('Gehalt kommt am 1. Dez.');

  const field = card.getByTestId('capture-field');
  await field.fill('12,90 Bäcker');
  await field.press('Enter');
  await expect(card.getByTestId('capture-done')).toContainText(/12,90\s€ erfasst/);
  // (1.021,40 + 12,90) ÷ 19 = 54,43, minus 12,90 spent today.
  await expect(card.getByTestId('free-figure')).toContainText(/41,53\s€/);
  const live = (
    await rows<{ payee?: string; deletedAt: number | null }>(page, 'finance_transaction')
  ).filter((x) => x.payee === 'Bäcker' && x.deletedAt === null);
  expect(live).toHaveLength(1);

  await card.getByTestId('capture-undo').click();
  await expect(card.getByTestId('free-figure')).toContainText(/54,43\s€/);
  await expect(card.getByTestId('capture-field')).toHaveValue('12,90 Bäcker');
});

test('a double click on "Erfassen" books once (QA 8 F1 follow-up)', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-12T10:00:00'));
  await ready(page, '/');
  await putFinance(page, [GIRO], [salary('2026-11-01')]);
  await ready(page, '/');
  const card = page.getByTestId('widget-finance:free');
  await card.getByTestId('capture-field').fill('12,90 Bäcker');
  await card.getByTestId('capture-submit').dblclick();
  await expect(card.getByTestId('capture-done')).toContainText(/12,90\s€ erfasst/);
  // Give a second booking the time it would need to land.
  // eslint-disable-next-line no-restricted-syntax -- absence: a second booking must not land
  await page.waitForTimeout(500);
  const live = (
    await rows<{ payee?: string; deletedAt: number | null }>(page, 'finance_transaction')
  ).filter((x) => x.payee === 'Bäcker' && x.deletedAt === null);
  expect(live).toHaveLength(1);
});

test('no balance yet (QA 8 G1): card and page ask for it, then the figure stands', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-11-12T10:00:00'));
  await ready(page, '/');
  // Never a balance: the account at 0,00 € and two expenses.
  await putFinance(
    page,
    [{ ...GIRO, openingBalanceMinor: 0 }],
    [
      {
        id: 'x1',
        accountId: 'giro',
        kind: 'expense',
        amountMinor: 1250,
        date: '2026-11-12',
        payee: 'Bäcker',
      },
      {
        id: 'x2',
        accountId: 'giro',
        kind: 'expense',
        amountMinor: 5470,
        date: '2026-11-11',
        payee: 'Tanken',
      },
    ],
  );
  await ready(page, '/');
  const card = page.getByTestId('widget-finance:free');
  await expect(card.getByTestId('free-no-balance')).toBeVisible();
  await expect(card.getByTestId('free-figure')).toHaveCount(0);
  await expect(card).not.toContainText(/fehlen|über/);

  await ready(page, '/finance');
  await expect(page.getByTestId('free-block')).toHaveAttribute('data-state', 'noBalance');
  await expect(page.getByTestId('hero')).toHaveCount(0);
  await page.getByTestId('free-set-balance').click();
  const dialog = page.getByRole('dialog');
  const today = dialog.getByLabel(/Kontostand heute/);
  await expect(today).toBeFocused();
  await today.fill('500,00');
  await dialog.getByRole('button', { name: 'Speichern' }).click();
  // 500,00 € left on the account: the head shows "Noch frei" again.
  await expect(page.getByTestId('free-block')).not.toHaveAttribute('data-state', 'noBalance');
  // The button went with the question: the focus is on the block's title, not lost to <body>.
  await expect(page.locator('#free-block-title')).toBeFocused();
  await expect(page.getByTestId('hero')).toBeVisible();
});

test('an unreadable entry keeps the text and says so', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-12T10:00:00'));
  await ready(page, '/');
  await putFinance(page, [GIRO], [salary('2026-11-01')]);
  await ready(page, '/');
  const card = page.getByTestId('widget-finance:free');
  const field = card.getByTestId('capture-field');
  await field.fill('abc');
  await expect(card.getByTestId('capture-submit')).toBeDisabled();
  await field.press('Enter');
  await expect(
    card.getByText('Das habe ich nicht als Betrag gelesen.', { exact: false }),
  ).toBeVisible();
  await expect(field).toHaveValue('abc');
});

test('"Ist da" books the waiting salary once, "Rückgängig" takes it back with the period rest', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-01T10:00:00'));
  await ready(page, '/');
  await putFinance(page, [GIRO], [salary('2026-11-01')]);
  await ready(page, '/');
  const card = page.getByTestId('widget-finance:free');
  await expect(card.getByTestId('free-card')).toHaveAttribute('data-state', 'waiting');
  await expect(card.getByTestId('income-note')).toContainText(
    'Gehalt von heute ist noch nicht gebucht.',
  );
  await expect(card.getByText('Noch da', { exact: true })).toBeVisible();

  await card.getByTestId('income-arrived').click();
  await expect(card.getByTestId('income-note')).toHaveCount(0);
  await expect(page.getByText(/Gehalt gebucht · 2\.400,00\s€/)).toBeVisible();
  const booked = async () =>
    (await rows<{ id: string; deletedAt: number | null }>(page, 'finance_transaction')).filter(
      (x) => x.id.startsWith('rep-sal-2026-12-01') && x.deletedAt === null,
    );
  expect(await booked()).toHaveLength(1);
  const meta = async () =>
    (await rows<{ key: string }>(page, '_meta')).filter((m) => m.key === 'finance.periodRest');
  expect(await meta()).toHaveLength(1);

  // Reloaded: nothing waits, nothing is booked a second time.
  await ready(page, '/');
  await expect(card.getByTestId('income-note')).toHaveCount(0);
  expect(await booked()).toHaveLength(1);
});

test('"Rückgängig" on the toast takes the booking and the period rest back', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-01T10:00:00'));
  await ready(page, '/');
  await putFinance(page, [GIRO], [salary('2026-11-01')]);
  await ready(page, '/');
  const card = page.getByTestId('widget-finance:free');
  await card.getByTestId('income-arrived').click();
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(card.getByTestId('income-note')).toBeVisible();
  const live = (
    await rows<{ id: string; deletedAt: number | null }>(page, 'finance_transaction')
  ).filter((x) => x.id === 'rep-sal-2026-12-01' && x.deletedAt === null);
  expect(live).toHaveLength(0);
  const meta = (await rows<{ key: string }>(page, '_meta')).filter(
    (m) => m.key === 'finance.periodRest',
  );
  expect(meta).toHaveLength(0);
});

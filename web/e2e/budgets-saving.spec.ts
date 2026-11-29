import { expect, test, type Page } from '@playwright/test';
import { ready, showAllWidgets } from './helpers';

/**
 * Saving (finance & saving, package 3): "Ist da" on the card "Geld" brings the proposal – a line on the card and a
 * plain item in "Jetzt wichtig"; "Zurücklegen" puts the rate into the goal and books the transfer; after a reload
 * nothing asks again. Invented data.
 */

const ENVELOPE = { createdAt: 1, updatedAt: 1, deviceId: 'e2e', deletedAt: null, _f: {} };

async function put(page: Page, stores: Record<string, object[]>) {
  await page.evaluate(
    ({ stores, envelope }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(Object.keys(stores), 'readwrite');
          for (const [store, list] of Object.entries(stores))
            for (const row of list) tx.objectStore(store).put({ ...envelope, ...row });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    { stores, envelope: ENVELOPE },
  );
}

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

test.beforeEach(async ({ page }) => {
  await showAllWidgets(page);
});

test('"Ist da" → proposal on the card and in "Jetzt wichtig" → "Zurücklegen" → 940 of 1.200; no second proposal', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-12-01T10:00:00'));
  await ready(page, '/');
  await put(page, {
    _modules: [{ id: 'budgets', enabled: true, dataPolicy: null }],
    finance_account: [
      {
        id: 'giro',
        name: 'Girokonto',
        openingBalanceMinor: 103430 - 240000,
        order: 0,
        kind: 'checking',
      },
      { id: 'save', name: 'Sparkonto', openingBalanceMinor: 196000, order: 1, kind: 'savings' },
    ],
    finance_transaction: [
      {
        id: 'rep-sal-2026-11-01',
        accountId: 'giro',
        kind: 'income',
        amountMinor: 240000,
        date: '2026-11-01',
        repeat: 'monthly',
        repeatOf: 'sal',
        payee: 'Arbeitgeber',
      },
    ],
    budgets_goal: [
      {
        id: 'urlaub',
        name: 'Urlaub',
        targetMinor: 120000,
        monthlyRateMinor: 15000,
        accountId: 'save',
      },
    ],
    budgets_deposit: [{ id: 'd0', goalId: 'urlaub', amountMinor: 79000, date: '2026-10-01' }],
  });
  await ready(page, '/');
  const card = page.getByTestId('widget-finance:free');
  // The salary waits: no proposal yet (the last arrived one is a month old).
  await expect(card.getByTestId('income-note')).toBeVisible();
  await expect(card.getByTestId('free-notice')).toHaveCount(0);

  await card.getByTestId('income-arrived').click();
  const notice = card.getByTestId('free-notice');
  await expect(notice).toContainText(/Gehalt ist da\. 150,00\s€ für Urlaub zurücklegen\?/);
  // A plain item without an amount; nothing of it is due today, so it waits under "Kann warten".
  const strip = page.getByRole('region', { name: 'Jetzt wichtig' });
  await expect(strip).toContainText('Gehalt ist da. Etwas für Urlaub zurücklegen?');
  await expect(strip).not.toContainText('150,00');

  await notice.getByRole('button', { name: 'Zurücklegen' }).click();
  await expect(notice).toContainText(/150,00\s€ für Urlaub zurückgelegt\./);
  await expect(notice.getByRole('button', { name: 'Rückgängig' })).toBeFocused();
  const transfer = (
    await rows<{ id: string; accountId: string; deletedAt: number | null }>(
      page,
      'finance_transaction',
    )
  ).filter((x) => x.id.startsWith('trf-') && x.deletedAt === null);
  expect(transfer.map((x) => x.accountId).sort()).toEqual(['giro', 'save']);

  await ready(page, '/budgets?tab=goals');
  await expect(page.getByTestId('goal-figure')).toHaveText(/940,00\s€ von 1\.200,00\s€/);
  await expect(page.getByTestId('goal-lies')).toHaveText('Liegt auf: Sparkonto');

  await ready(page, '/');
  await expect(page.getByTestId('widget-finance:free').getByTestId('free-figure')).toBeVisible();
  await expect(page.getByTestId('free-notice')).toHaveCount(0);
  // The strip is gone with its only item.
  await expect(page.getByText('Etwas für Urlaub zurücklegen?', { exact: false })).toHaveCount(0);
});

test('a goal from before asks once where its money lies; the answer moves "Noch frei"', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-11-12T10:00:00'));
  await ready(page, '/');
  await put(page, {
    _modules: [{ id: 'budgets', enabled: true, dataPolicy: null }],
    finance_account: [
      {
        id: 'giro',
        name: 'Girokonto',
        openingBalanceMinor: 103430 - 240000,
        order: 0,
        kind: 'checking',
      },
      { id: 'save', name: 'Sparkonto', openingBalanceMinor: 275000, order: 1, kind: 'savings' },
    ],
    finance_transaction: [
      {
        id: 'rep-sal-2026-11-01',
        accountId: 'giro',
        kind: 'income',
        amountMinor: 240000,
        date: '2026-11-01',
        repeat: 'monthly',
        repeatOf: 'sal',
        payee: 'Arbeitgeber',
      },
    ],
    budgets_goal: [{ id: 'rad', name: 'Neues Rad', targetMinor: 75000 }],
    budgets_deposit: [{ id: 'd1', goalId: 'rad', amountMinor: 8000, date: '2026-10-01' }],
  });
  await ready(page, '/budgets?tab=goals');
  const where = page.getByTestId('goal-where');
  await expect(where).toContainText('Wo liegt das Geld?');
  await where.getByRole('button', { name: 'Girokonto' }).click();
  await expect(page.getByTestId('goal-lies')).toHaveText(
    'Liegt auf: Girokonto (zählt nicht als frei)',
  );
  await expect(page.getByTestId('goal-where')).toHaveCount(0);
  // 1.034,30 − 80,00 for 19 days: 50,22 € today.
  await ready(page, '/');
  await expect(page.getByTestId('free-figure')).toContainText(/50,22\s€/);
});

test('"Geschafft." once for a reach this device sees; goals reached before fold quietly', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date('2026-11-12T10:00:00'));
  await ready(page, '/');
  await put(page, {
    _modules: [{ id: 'budgets', enabled: true, dataPolicy: null }],
    budgets_goal: [
      { id: 'alt', name: 'Kopfhörer', targetMinor: 10000, accountId: 'elsewhere' },
      { id: 'tel', name: 'Telefon', targetMinor: 30000, accountId: 'elsewhere' },
    ],
    budgets_deposit: [
      { id: 'd0', goalId: 'alt', amountMinor: 10000, date: '2026-10-01' },
      { id: 'd1', goalId: 'tel', amountMinor: 29000, date: '2026-11-01' },
    ],
  });
  // First visit: the goal reached before says nothing, it waits under "Erreicht".
  await ready(page, '/budgets?tab=goals');
  await expect(page.getByTestId('goal-figure')).toHaveText(/290,00\s€ von 300,00\s€/);
  await expect(page.getByTestId('goal-reached')).toHaveCount(0);
  await expect(page.getByTestId('goals-reached-toggle')).toBeVisible();

  // Reached now, on this device: "Geschafft." once.
  await page.getByRole('button', { name: 'Etwas dazulegen' }).click();
  await page.getByLabel('Betrag').fill('10');
  await page.getByRole('dialog').getByRole('button', { name: 'Dazulegen', exact: true }).click();
  await expect(page.getByTestId('goal-reached')).toHaveText(/Geschafft\. 300,00\s€ für Telefon\./);

  await ready(page, '/budgets?tab=goals');
  await expect(page.getByTestId('goal-reached')).toHaveCount(0);
  const toggle = page.getByTestId('goals-reached-toggle');
  await expect(toggle).toHaveAttribute('aria-expanded', 'false');
  await toggle.click();
  await expect(page.getByTestId('goal-figure')).toHaveCount(2);
});

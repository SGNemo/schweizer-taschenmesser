import { expect, test, type Page } from '@playwright/test';
import { ready, showAllWidgets } from './helpers';

/**
 * "Passt das?" and Bedenkzeit (finance & saving, package 2): the card's button opens the sheet, 60 € gets answer 2
 * ("Die Woche trägt es"), "Auf die Bedenkzeit-Liste" puts it on the Merkliste as a thing to buy with its Bedenkzeit; a
 * `/finance?check=…&title=…` link opens the sheet prefilled. Invented data.
 */

const ENVELOPE = { createdAt: 1, updatedAt: 1, deviceId: 'e2e', deletedAt: null, _f: {} };

/** Finance data, and the Merkliste switched on (it is off by default). */
async function putFinance(page: Page, accounts: object[], txs: object[]) {
  await page.evaluate(
    ({ accounts, txs, envelope }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(
            ['finance_account', 'finance_transaction', '_modules'],
            'readwrite',
          );
          tx.objectStore('_modules').put({
            ...envelope,
            id: 'bookmarks',
            enabled: true,
            dataPolicy: null,
          });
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
  await page.clock.setFixedTime(new Date('2026-11-12T10:00:00'));
  await ready(page, '/');
  await putFinance(page, [GIRO], [salary('2026-11-01')]);
});

test('card "Passt das?" → 60 → answer 2 → "Auf die Bedenkzeit-Liste" → the Merkliste shows the row', async ({
  page,
}) => {
  await ready(page, '/');
  const card = page.getByTestId('widget-finance:free');
  await card.getByRole('button', { name: 'Passt das?', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Passt das?' });
  const amount = dialog.getByLabel('Betrag', { exact: true });
  await expect(amount).toBeFocused();
  await amount.fill('60');
  // 54,43 € today, the week to Sunday carries it: nothing books, nothing is primary.
  await expect(dialog.getByTestId('check-sentence')).toContainText(
    'Mehr als heute frei ist. Die Woche trägt es: danach bleiben',
  );
  await expect(dialog.locator('[data-variant="primary"]')).toHaveCount(0);
  await dialog.getByLabel('Wofür? (optional)').fill('Kopfhörer');
  await dialog.getByRole('button', { name: 'Auf die Bedenkzeit-Liste' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Auf der Bedenkzeit-Liste bis Do., 19. Nov.')).toBeVisible();
  // Nothing was booked.
  expect((await rows<{ kind: string }>(page, 'finance_transaction')).length).toBe(1);

  await page.getByRole('button', { name: 'Ansehen' }).click();
  await expect(page).toHaveURL(/\/bookmarks/);
  const group = page.getByTestId('bookmarks-think');
  await expect(group.getByText('Kopfhörer')).toBeVisible();
  await expect(group).toContainText(/60,00\s€/);
  await expect(group).toContainText('Bedenkzeit bis Do., 19. Nov.');
  const items = await rows<{ title: string; kind: string; priceCents: number; thinkUntil: string }>(
    page,
    'bookmarks_item',
  );
  expect(items).toEqual([
    expect.objectContaining({
      title: 'Kopfhörer',
      kind: 'buy',
      priceCents: 6000,
      thinkUntil: '2026-11-19',
    }),
  ]);
});

test('a /finance?check=6000&title=Kopfhörer link opens the sheet prefilled, and the params go', async ({
  page,
}) => {
  await ready(page, '/finance?check=6000&title=Kopfh%C3%B6rer');
  const dialog = page.getByRole('dialog', { name: 'Passt das?' });
  await expect(dialog.getByLabel('Betrag', { exact: true })).toHaveValue('60,00');
  await expect(dialog.getByLabel('Wofür? (optional)')).toHaveValue('Kopfhörer');
  await expect(dialog.getByTestId('check-sentence')).toContainText('Die Woche trägt es');
  await expect(page).not.toHaveURL(/check=/);
  await dialog.getByTestId('check-close').click();
  await expect(dialog).toBeHidden();
});

test('"Ausgeben und buchen" books like the card and the card confirms it', async ({ page }) => {
  await ready(page, '/');
  const card = page.getByTestId('widget-finance:free');
  await card.getByRole('button', { name: 'Passt das?', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Passt das?' });
  await dialog.getByLabel('Betrag', { exact: true }).fill('12,90');
  // Fits today: the one primary.
  await expect(dialog.getByTestId('check-spend')).toHaveAttribute('data-variant', 'primary');
  await dialog.getByTestId('check-spend').click();
  await expect(dialog).toBeHidden();
  await expect(card.getByTestId('capture-done')).toContainText(/12,90\s€ erfasst/);
  await expect(card.getByTestId('free-figure')).toContainText(/41,53\s€/);
  await card.getByTestId('capture-undo').click();
  await expect(card.getByTestId('free-figure')).toContainText(/54,43\s€/);
});

/** Rows into any stores (with the envelope), e.g. Budgets' goals and a Merkliste item. */
async function put(page: Page, rowsByStore: Record<string, object[]>) {
  await page.evaluate(
    ({ rowsByStore, envelope }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(Object.keys(rowsByStore), 'readwrite');
          for (const [store, rows] of Object.entries(rowsByStore))
            for (const r of rows) tx.objectStore(store).put({ ...envelope, ...r });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    { rowsByStore, envelope: ENVELOPE },
  );
}

test('"In ein Sparziel legen" opens the deposit with the amount, the goal nearest to its target preselected', async ({
  page,
}) => {
  await put(page, {
    _modules: [{ id: 'budgets', enabled: true, dataPolicy: null }],
    budgets_goal: [
      { id: 'rad', name: 'Fahrrad', targetMinor: 80000 },
      { id: 'urlaub', name: 'Urlaub', targetMinor: 120000 },
    ],
    budgets_deposit: [
      { id: 'd1', goalId: 'rad', amountMinor: 20000, date: '2026-11-01' },
      { id: 'd2', goalId: 'urlaub', amountMinor: 79000, date: '2026-11-01' },
    ],
    bookmarks_item: [
      {
        id: 'r',
        title: 'Regenjacke',
        kind: 'buy',
        tags: [],
        done: true,
        started: false,
        priceCents: 8900,
        letGoAt: '2026-11-10',
      },
    ],
  });
  await ready(page, '/bookmarks');
  await page
    .getByTestId('think-kept')
    .getByRole('button', { name: 'In ein Sparziel legen' })
    .click();
  await expect(page).toHaveURL(/\/budgets/);
  const dialog = page.getByRole('dialog', { name: 'Etwas dazulegen' });
  // Urlaub holds 65,8 %, Fahrrad 25 %: Urlaub is nearest to its target.
  await expect(dialog.getByLabel('Ziel')).toHaveValue('urlaub');
  await expect(dialog.getByLabel('Betrag')).toHaveValue('89,00');
  await dialog.getByLabel('Ziel').selectOption('rad');
  await dialog.getByRole('button', { name: 'Dazulegen' }).click();
  await expect(dialog).toBeHidden();
  const deposits = await rows<{ goalId: string; amountMinor: number; deletedAt: unknown }>(
    page,
    'budgets_deposit',
  );
  expect(
    deposits
      .filter((d) => d.goalId === 'rad')
      .map((d) => d.amountMinor)
      .sort(),
  ).toEqual([20000, 8900].sort());
});

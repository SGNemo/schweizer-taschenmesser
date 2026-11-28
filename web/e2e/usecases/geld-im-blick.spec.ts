import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { dismissNotices } from '../helpers';

const TODAY = '2026-11-12';
const SHOTS = process.env.SHOTS ?? '';

const base = { createdAt: 1, updatedAt: 1, deviceId: 'e2e', deletedAt: null, _f: {} };

const MODULES = ['finance', 'subscriptions', 'invoices', 'budgets'];

const CATEGORIES = [
  ['cat-food', 'Lebensmittel', 'expense'],
  ['cat-home', 'Wohnen', 'expense'],
  ['cat-mobility', 'Mobilität', 'expense'],
  ['cat-leisure', 'Freizeit', 'expense'],
  ['cat-health', 'Gesundheit', 'expense'],
  ['cat-subs', 'Abos', 'expense'],
  ['cat-invoices', 'Rechnungen', 'expense'],
  ['cat-other', 'Sonstiges', 'expense'],
  ['cat-salary', 'Gehalt', 'income'],
  ['cat-side-job', 'Nebenjob', 'income'],
  ['cat-grant', 'BAföG / Stipendium', 'income'],
  ['cat-income-other', 'Sonstige Einnahmen', 'income'],
] as const;

const TX: [string, string, string, number, string, string?, string?][] = [
  // date, payee, category, cents, account, kind, repeat
  ['2026-11-01', 'Musterfirma GmbH', 'cat-salary', 240000, 'acc-main', 'income', 'monthly'],
  ['2026-11-01', 'Hausverwaltung Beispiel', 'cat-home', 78000, 'acc-main', 'expense', 'monthly'],
  ['2026-11-02', 'Frischmarkt Nord', 'cat-food', 3470, 'acc-main'],
  ['2026-11-03', 'Streamly', 'cat-subs', 1299, 'acc-main'],
  ['2026-11-03', 'Bäckerei Kornfeld', 'cat-food', 640, 'acc-cash'],
  ['2026-11-04', 'Tankstelle Am Ring', 'cat-mobility', 5230, 'acc-main'],
  ['2026-11-04', 'Drogerie Blütenweiß', 'cat-other', 1185, 'acc-main'],
  ['2026-11-05', 'Frischmarkt Nord', 'cat-food', 4720, 'acc-main'],
  ['2026-11-05', 'Kino Lichtspiel', 'cat-leisure', 1800, 'acc-main'],
  ['2026-11-06', 'Apotheke Löwenzahn', 'cat-health', 995, 'acc-main'],
  ['2026-11-06', 'Bäckerei Kornfeld', 'cat-food', 480, 'acc-cash'],
  ['2026-11-07', 'Biomarkt Grünhof', 'cat-food', 2860, 'acc-main'],
  ['2026-11-07', 'Café Milchschaum', 'cat-leisure', 720, 'acc-cash'],
  ['2026-11-08', 'Buchladen Seitenweise', 'cat-leisure', 1699, 'acc-main'],
  ['2026-11-08', 'Frischmarkt Nord', 'cat-food', 2215, 'acc-main'],
  ['2026-11-09', 'Gemüsekiste Hofgut', 'cat-food', 1850, 'acc-main', 'expense', 'weekly'],
  ['2026-11-09', 'Kletterhalle Griffig', 'cat-leisure', 1400, 'acc-main'],
  ['2026-11-10', 'Bäckerei Kornfeld', 'cat-food', 560, 'acc-cash'],
  ['2026-11-10', 'Verkehrsbetriebe Musterstadt', 'cat-mobility', 4900, 'acc-main'],
  ['2026-11-10', 'Frischmarkt Nord', 'cat-food', 3945, 'acc-main'],
  ['2026-11-11', 'Pizzeria Da Esempio', 'cat-leisure', 2350, 'acc-main'],
  ['2026-11-11', 'Baumarkt Schraubwerk', 'cat-home', 3180, 'acc-main'],
  ['2026-11-11', 'Wochenmarkt Stand 12', 'cat-food', 830, 'acc-cash'],
  ['2026-11-12', 'Bäckerei Kornfeld', 'cat-food', 390, 'acc-cash'],
  ['2026-11-12', 'Frischmarkt Nord', 'cat-food', 2675, 'acc-main'],
];
const TXS = TX.map(([date, payee, categoryId, amountMinor, accountId, kind, repeat], i) => ({
  id: `tx${String(i + 1).padStart(2, '0')}`,
  date,
  payee,
  categoryId,
  amountMinor,
  accountId,
  kind: kind ?? 'expense',
  ...(repeat ? { repeat } : {}),
}));
const SUBS = [
  ['s1', 'Streamly', 1299, '2026-01-03'],
  ['s2', 'Tonwerk', 999, '2026-01-15'],
  ['s3', 'Wolkenplatz', 299, '2026-01-20'],
  ['s4', 'Fitwerk', 2990, '2026-01-28'],
].map(([id, name, amountMinor, startDate]) => ({
  id,
  name,
  amountMinor,
  startDate,
  recurrence: { freq: 'monthly', interval: 1 },
  active: true,
}));
const INVOICES = [
  { id: 'i1', payee: 'Stadtwerke Musterstadt', amountMinor: 8640, dueDate: '2026-11-17' },
  { id: 'i2', payee: 'Zahnarzt Dr. Beispiel', amountMinor: 12000, dueDate: '2026-11-24' },
  { id: 'i3', payee: 'Radladen Kette & Co', amountMinor: 4500, dueDate: '2026-11-10' },
].map((i) => ({ ...i, status: 'open' }));
const BUDGETS = [
  { id: 'b1', categoryId: 'cat-food', monthlyLimitMinor: 35000 },
  { id: 'b2', categoryId: 'cat-leisure', monthlyLimitMinor: 12000 },
];

async function put(page: Page, rowsByStore: Record<string, Record<string, unknown>[]>) {
  await page.evaluate(
    ({ rowsByStore, base }) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(Object.keys(rowsByStore), 'readwrite');
          for (const [store, rows] of Object.entries(rowsByStore))
            for (const r of rows) tx.objectStore(store).put({ ...base, ...r });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    { rowsByStore, base },
  );
}

async function prepare(page: Page) {
  await page.clock.setFixedTime(new Date(`${TODAY}T09:00:00`));
  await dismissNotices(page);
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await put(page, {
    _modules: MODULES.map((id) => ({ id, enabled: true, dataPolicy: null })),
    finance_account: [
      { id: 'acc-main', name: 'Girokonto', openingBalanceMinor: 41235, order: 0, kind: 'checking' },
      { id: 'acc-cash', name: 'Bargeld', openingBalanceMinor: 8000, order: 1, kind: 'cash' },
    ],
    finance_category: CATEGORIES.map(([id, name, kind]) => ({ id, name, kind })),
    finance_transaction: TXS,
    subscriptions_subscription: SUBS,
    invoices_invoice: INVOICES,
    budgets_budget: BUDGETS,
  });
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onsuccess = () => {
          const tx = open.result.transaction('_meta', 'readwrite');
          tx.objectStore('_meta').put({
            key: 'setup.state',
            value: { status: 'dismissed', doneSteps: [], skippedSteps: [], version: 1, checklistHidden: true },
          });
          tx.oncomplete = () => {
            open.result.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
  await page.reload();
  await expect(page.locator('main h1')).toBeVisible();
}

test('explore', async ({ page, isMobile }) => {
  test.setTimeout(120_000);
  if (!isMobile) await page.setViewportSize({ width: 1920, height: 1080 });
  await prepare(page);
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await page.waitForTimeout(1000);
  const neu = page.getByRole('button', { name: /^Neu(: etwas eintragen| eintragen)$/ }).first();
  await neu.click();
  const dlg = page.getByRole('dialog', { name: 'Neu eintragen' });
  await dlg.getByRole('textbox').fill('Bäckerei 12,90');
  await dlg.getByRole('button', { name: 'Speichern' }).click();
  await dlg.getByRole('button', { name: 'Buchen' }).click();
  await page.waitForTimeout(1500);
  console.log('TXS', JSON.stringify(await page.evaluate(() => new Promise((res) => { const o = indexedDB.open('taschenmesser'); o.onsuccess = () => { const r = o.result.transaction('finance_transaction').objectStore('finance_transaction').getAll(); r.onsuccess = () => res((r.result as {id:string}[]).filter((x) => !x.id.startsWith('tx'))); }; }))));
  await page.goto('/finance');
  await page.waitForTimeout(1500);
  console.log('FINANCE', await page.locator('main').innerText());
  await page.goto('/budgets');
  await page.waitForTimeout(1500);
  console.log('BUDGETS', await page.locator('main').innerText());
  await page.goto('/finance');
  await page.getByRole('button', { name: /Weitere Optionen|Mehr/ }).first().click().catch(() => {});
  await page.waitForTimeout(500);
  console.log('MENU', await page.getByRole('menu').innerText().catch(() => 'nomenu'));
  console.log('ARIA', await page.locator('main').ariaSnapshot());
});

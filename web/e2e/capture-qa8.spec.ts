import { expect, test, type Page } from '@playwright/test';
import { enable, ready } from './helpers';

/**
 * QA round 8 (docs/qa/round-8/PLAN.md, N1 and N2) on a phone: a type picked by hand holds for every line
 * („Einkauf“, three lines = three items), and an expense books with one tap on the main button „Buchen“.
 */
test.use({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true });

/** All rows of a Dexie table, straight from IndexedDB (the app must have opened the DB once). */
async function rows(page: Page, table: string): Promise<Record<string, unknown>[]> {
  return page.evaluate(
    (name) =>
      new Promise<Record<string, unknown>[]>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const req = db.transaction(name).objectStore(name).getAll();
          req.onsuccess = () => {
            db.close();
            resolve(req.result as Record<string, unknown>[]);
          };
          req.onerror = () => reject(req.error);
        };
      }),
    table,
  );
}

const openSheet = async (page: Page) => {
  await page.getByRole('button', { name: 'Neu eintragen', exact: true }).tap();
  const sheet = page.getByRole('dialog', { name: 'Neu eintragen' });
  return { sheet, box: sheet.getByRole('textbox', { name: 'Was möchtest du festhalten?' }) };
};

/** A type chip, unfolded behind „Weitere (n)“ when it is not among the first ones. */
async function chip(page: Page, scope: ReturnType<Page['getByRole']>, name: string) {
  const radio = scope.getByRole('radio', { name, exact: true });
  if (!(await radio.isVisible())) await scope.getByTestId('capture-more-types').tap();
  return radio;
}

test('N1: „Einkauf“ picked by hand, three lines → three items on the shopping list', async ({
  page,
}) => {
  await enable(page, 'lists');
  await ready(page, '/');
  const { sheet, box } = await openSheet(page);
  await (await chip(page, sheet, 'Einkauf')).tap();
  await box.fill('Milch\nBrot\nEier');
  const targets = sheet.getByTestId('capture-row-target');
  await expect(targets).toHaveCount(3);
  for (const target of await targets.all())
    await expect(target).toHaveAttribute('data-type', 'list');
  // The chips stay with several lines, „Einkauf“ still picked.
  await expect(sheet.getByRole('radio', { name: 'Einkauf', exact: true })).toBeChecked();
  await sheet.getByRole('button', { name: 'Alle speichern (3)' }).tap();
  await expect(sheet).toHaveCount(0);
  await expect
    .poll(async () => (await rows(page, 'lists_item')).map((x) => x.name).sort())
    .toEqual(['Brot', 'Eier', 'Milch']);
  expect(
    (await rows(page, 'todos_task')).filter((x) => /Milch|Brot|Eier/.test(String(x.title))),
  ).toHaveLength(0);
});

test('N2: an expense books with one tap on „Buchen“', async ({ page }) => {
  await ready(page, '/');
  const { sheet, box } = await openSheet(page);
  await box.fill('Bäcker 4,80');
  const book = sheet.getByRole('button', { name: 'Buchen', exact: true });
  await expect(book).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Speichern', exact: true })).toHaveCount(0);
  expect(await rows(page, 'finance_transaction')).toHaveLength(0);
  await book.tap();
  await expect(sheet).toHaveCount(0);
  await expect.poll(async () => (await rows(page, 'finance_transaction')).length).toBe(1);
  const [tx] = await rows(page, 'finance_transaction');
  expect(tx).toMatchObject({ amountMinor: 480, kind: 'expense', payee: 'Bäcker' });
});

test('N4: no „Strg+Enter“ hint on a touch phone', async ({ page }) => {
  await ready(page, '/');
  const { sheet, box } = await openSheet(page);
  await box.fill('Blumen gießen');
  await expect(sheet.getByTestId('capture-chips')).toContainText('Ziel');
  await expect(sheet.getByText(/Strg\+Enter/)).toHaveCount(0);
});

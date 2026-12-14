import { expect, test, type Page } from '@playwright/test';
import { showAllWidgets } from '../helpers';
import { bootDev, SEED_TODAY, seedApp, test as seededTest } from './helpers';

const MODULES = [
  'calendar',
  'todos',
  'finance',
  'invoices',
  'subscriptions',
  'bookmarks',
  'notes',
  'lists',
  'budgets',
  'vault',
  'pantry',
  'people',
];

/** Row counts of all tables whose name starts with a module prefix (raw IndexedDB). */
async function countRows(page: Page): Promise<Record<string, number>> {
  return page.evaluate(
    () =>
      new Promise<Record<string, number>>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const names = [...db.objectStoreNames].filter((n) => !n.startsWith('_'));
          const tx = db.transaction(names, 'readonly');
          const out: Record<string, number> = {};
          for (const n of names) {
            const req = tx.objectStore(n).count();
            req.onsuccess = () => (out[n] = req.result);
          }
          tx.oncomplete = () => {
            db.close();
            resolve(out);
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
}

const total = (counts: Record<string, number>) => Object.values(counts).reduce((a, b) => a + b, 0);

/**
 * "Every module shows data" and "remove leaves nothing" start from the seeded snapshot (`seeded`, built once per worker
 * through the same "Testdaten laden" path): as one test that also loaded the data itself they needed 23 of their 30 s
 * on a quiet machine and ran out on a busy runner. Loading through the page is covered by the tests further down.
 */
seededTest.describe('Dev-Preview test data: shown everywhere, removed completely', () => {
  seededTest.use({ seeded: { scale: 'small' } });

  seededTest('dev flavour: home and every module show the loaded data', async ({ page }) => {
    await bootDev(page);
    await showAllWidgets(page); // the calm home is the default; this test is about every widget

    await page.goto('/');
    await expect(page.locator('main h1')).toBeVisible();
    for (const id of ['todos:next', 'finance:balance', 'invoices:due'])
      await expect(page.getByTestId(`widget-${id}`)).toBeVisible();
    // The widgets load after the page. Until then none of them shows an empty state, so a check at this moment
    // sees "no empty widget" whatever the data is: wait until no widget shows its skeleton any more.
    const widgets = page.locator('[data-testid^="widget-"]');
    await expect(widgets.locator('[class*="skeleton"]')).toHaveCount(0);
    // No widget falls back to its empty state. The two modules without test data (`seed.none: 'live-data'`) – the
    // weather needs a place, music an account – stand in the row „Noch einzurichten“ instead (QA round 7 H1).
    const empty = await widgets
      .filter({ has: page.locator('[class*="emptyTitle"]') })
      .evaluateAll((els) => els.map((el) => el.getAttribute('data-testid')).sort());
    expect(empty).toEqual([]);
    const row = page.getByTestId('home-setup-row');
    await expect(row.getByTestId('home-setup-weather:today')).toBeVisible();
    await expect(row.getByTestId('home-setup-music:player')).toBeVisible();

    // In-app navigation, as a click in the sidebar does (a full page load per module took 13 s of the budget). The
    // heading of the page before is gone once the next page is there.
    const heading = page.locator('main h1');
    for (const id of MODULES) {
      const before = (await heading.textContent()) ?? '';
      await page.evaluate((to) => {
        history.pushState({}, '', to);
        dispatchEvent(new PopStateEvent('popstate'));
      }, `/${id}`);
      await expect(heading, id).toBeVisible();
      await expect(heading, id).not.toHaveText(before);
      await expect(page.locator('main h2[class*="emptyTitle"]'), `${id} page is empty`).toHaveCount(
        0,
      );
    }
    expect(total(await countRows(page))).toBeGreaterThan(100);
  });

  seededTest(
    'dev flavour: "Testdaten entfernen" leaves every module table empty',
    async ({ page }) => {
      await bootDev(page);
      await page.goto('/settings/developer');
      const section = page.locator('section[aria-labelledby="developer"]');
      await expect(section.getByTestId('seed-status')).toContainText(SEED_TODAY);
      expect(total(await countRows(page))).toBeGreaterThan(100);
      await section.getByTestId('seed-remove').click();
      await expect(section.getByTestId('seed-status')).toHaveCount(0);
      await expect.poll(async () => total(await countRows(page))).toBe(0);
    },
  );
});

test.describe('Dev-Preview test data', () => {
  test('seed data never enters the sync outbox', async ({ page }) => {
    await bootDev(page);
    await seedApp(page, 'small');
    const outbox = await page.evaluate(
      () =>
        new Promise<{ collection: string; id: string }[]>((resolve, reject) => {
          const open = indexedDB.open('taschenmesser');
          open.onerror = () => reject(open.error);
          open.onsuccess = () => {
            const req = open.result.transaction('_outbox').objectStore('_outbox').getAll();
            req.onsuccess = () => resolve(req.result as { collection: string; id: string }[]);
          };
        }),
    );
    // The device's own version row (`_settings/device.<id>`, written at start) is meant to sync; nothing else may.
    expect(
      outbox.filter((e) => !(e.collection === '_settings' && e.id.startsWith('device.'))),
    ).toEqual([]);
  });

  test('first start of an empty dev app asks first; "Mit Testdaten ansehen" fills it and shows the banner', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('console', (m) => void (m.type() === 'error' && errors.push(m.text())));
    page.on('pageerror', (e) => errors.push(e.message));
    await bootDev(page, { autofill: true });
    await page.goto('/');
    // A10 (round 5): nothing is filled by itself; the welcome card offers both ways.
    const welcome = page.getByTestId('setup-welcome');
    await expect(welcome.getByRole('button', { name: 'Einrichtung starten' })).toBeVisible();
    await expect(page.getByTestId('seed-banner')).toHaveCount(0);
    await welcome.getByRole('button', { name: 'Mit Testdaten ansehen' }).click();
    // QA 8 R2: the card stays and counts the rows like the loader in Settings → Entwickler …
    await expect(welcome.getByTestId('welcome-testdata')).toHaveText(/Lade … \d+ von \d+/, {
      timeout: 60_000,
    });
    // … until every module is written: once it is gone, the modules are filled and the banner says so at once.
    await expect(welcome).toHaveCount(0, { timeout: 60_000 });
    const filled = await countRows(page);
    const rowsOf = (prefix: string) =>
      Object.entries(filled)
        .filter(([table]) => table.startsWith(prefix))
        .reduce((n, [, c]) => n + c, 0);
    expect(rowsOf('finance_')).toBeGreaterThan(0);
    expect(rowsOf('notes_')).toBeGreaterThan(0);
    await expect(page.getByTestId('seed-banner')).toBeVisible({ timeout: 2_000 });
    await expect(page.getByTestId('seed-banner')).toContainText('Testdaten geladen');
    // QA 8 R4: the overview runs every "Jetzt wichtig" source without an error (the subscriptions one wrote in a
    // liveQuery and failed).
    await expect(page.getByTestId('seed-banner')).toBeVisible();
    // eslint-disable-next-line no-restricted-syntax -- absence: no error may follow
    await page.waitForTimeout(1_000);
    expect(errors).toEqual([]);
    await page.getByRole('button', { name: 'Verstanden' }).click();
    await expect(page.getByTestId('seed-banner')).toHaveCount(0);
    expect(total(await countRows(page))).toBeGreaterThan(300);
  });

  test('"Alles zurücksetzen" needs the typed word and leaves an empty app', async ({ page }) => {
    await bootDev(page);
    await seedApp(page, 'small');
    const section = page.locator('section[aria-labelledby="developer"]');
    const reset = section.getByRole('button', { name: 'Alles zurücksetzen' });
    await expect(reset).toBeDisabled();
    await section.getByLabel('Bestätigung').fill('ZURÜCKSETZEN');
    // The reset deletes the database and then reloads the page; navigating before that reload
    // lands would be interrupted by it, so wait for the reload first.
    const reloaded = page.waitForEvent('load');
    await reset.click();
    await reloaded;
    await expect(page.locator('main h1')).toBeVisible();
    await page.goto('/settings/developer');
    await expect(page.locator('section[aria-labelledby="developer"]')).toBeVisible();
    await expect(page.getByTestId('seed-status')).toHaveCount(0);
    expect(total(await countRows(page))).toBe(0);
  });

  test('large set: 5,000 bookings load in chunks while the page stays responsive', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await bootDev(page);
    await page.goto('/settings/developer');
    const section = page.locator('section[aria-labelledby="developer"]');
    await section.getByLabel('Umfang').selectOption('large');
    const started = Date.now();
    await section.getByTestId('seed-load').click();
    // The button shows progress while chunks are written, i.e. the UI thread is not blocked.
    await expect(section.getByTestId('seed-load')).toContainText('Lade …', { timeout: 30_000 });
    await expect(section.getByTestId('seed-status')).toContainText(SEED_TODAY, {
      timeout: 150_000,
    });
    expect(Date.now() - started).toBeLessThan(150_000);
    expect((await countRows(page))['finance_transaction']).toBeGreaterThanOrEqual(5000);
  });

  test('palette command loads test data', async ({ page }) => {
    await bootDev(page);
    await page.goto('/');
    await expect(page.locator('main h1')).toBeVisible();
    await page.keyboard.press('Control+k');
    await page
      .getByRole('combobox', { name: 'Suchen, springen oder fragen …' })
      .fill('Testdaten laden');
    await page.getByRole('option', { name: 'Testdaten laden', exact: true }).click();
    await expect
      .poll(async () => total(await countRows(page)), { timeout: 60_000 })
      .toBeGreaterThan(100);
  });
});

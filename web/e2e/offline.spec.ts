import { expect, test, type Page } from '@playwright/test';
import { moduleSwitch } from './helpers';

/**
 * Offline after the first load (docs/perf/COLD-START-2026-10.md): the service worker precaches the app
 * except tools, chat and the password dictionaries, which load on first use and stay in its runtime cache.
 * This spec needs the real service worker (the suite blocks it elsewhere for deterministic tests).
 */
test.use({ serviceWorkers: 'allow' });

/** First visit online: the service worker installs, precaches and then controls the page. */
async function install(page: Page) {
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await expect
    .poll(
      () =>
        page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.active?.state),
      {
        timeout: 60_000,
      },
    )
    .toBe('activated');
  await page.reload();
  await expect(page.locator('main h1')).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    .toBe(true);
}

const calc = (page: Page) => page.getByRole('dialog', { name: 'Rechner' });

test('after the first load: overview and a tool opened before work offline; a tool never opened says it loads once online', async ({
  page,
  context,
}) => {
  await install(page);
  await page.goto('/tools/calc');
  await expect(calc(page).getByLabel('Modus')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('main h1')).toBeVisible();

  // Opened before: served by the runtime cache.
  await page.goto('/tools/calc');
  await expect(calc(page).getByLabel('Modus')).toBeVisible();
  await page.keyboard.press('Escape');

  // Never opened: one calm line instead of an error screen; back online it loads by itself.
  await page.goto('/tools/qr');
  const qr = page.getByRole('dialog', { name: 'QR-Code' });
  const note = qr.getByTestId('online-chunk');
  await expect(note).toBeVisible();
  await expect(note).toHaveAttribute('role', 'status');
  await expect(note).toContainText('lädt beim ersten Öffnen aus dem Netz');
  await expect(page.getByRole('alert')).toHaveCount(0);

  // Back online: the `online` event retries the import in place (core/net/OnlineChunk). Where the browser
  // remembers the failed import for this page, the note stays and "Erneut versuchen" reloads the page.
  await context.setOffline(false);
  // The offline note already shows the button: wait until the page saw `online` and retried.
  await page.waitForFunction(() => navigator.onLine);
  const tool = qr.getByRole('textbox').first();
  const retry = qr.getByRole('button', { name: 'Erneut versuchen' });
  await expect(tool.or(retry)).toBeVisible();
  if (await retry.isVisible()) {
    await retry.click();
    await expect(page.locator('main h1')).toBeVisible();
    await page.goto('/tools/qr');
  }
  await expect(tool).toBeVisible();
  await expect(qr.getByTestId('online-chunk')).toHaveCount(0);
  await page.keyboard.press('Escape');

  // Loaded once: kept for offline use from now on.
  await context.setOffline(true);
  await page.reload();
  await expect(page.locator('main h1')).toBeVisible();
  await page.goto('/tools/qr');
  await expect(tool).toBeVisible();
  await expect(qr.getByTestId('online-chunk')).toHaveCount(0);
});

test('vault offline before the strength dictionaries ever loaded: a calm note instead of an error', async ({
  page,
  context,
}) => {
  await install(page);
  await page.goto('/library');
  const card = page.getByTestId('module-accounts');
  await moduleSwitch(card).click();
  await expect(card.getByRole('switch', { checked: true })).toBeVisible();

  await context.setOffline(true);
  await page.goto('/accounts');
  await page.getByLabel('Master-Passwort', { exact: true }).fill('Ein-ziemlich-langes-Passwort');
  const note = page.getByTestId('online-chunk');
  await expect(note).toContainText('Stärke-Anzeige lädt beim ersten Mal aus dem Netz');
  await expect(page.getByRole('alert')).toHaveCount(0);

  await expect(note.getByRole('button')).toHaveCount(0);

  // Back online: the meter tries again; the page remembers the failed import, so it offers a reload.
  await context.setOffline(false);
  await note.getByRole('button', { name: 'Erneut versuchen' }).click();
  await page.getByLabel('Master-Passwort', { exact: true }).fill('Ein-ziemlich-langes-Passwort');
  await expect(page.getByTestId('strength')).toBeVisible({ timeout: 20_000 });
  await expect(note).toHaveCount(0);
});

test('PDF.js fonts and decoders fetched once online are served offline (mail PDF preview)', async ({
  page,
  context,
}) => {
  await install(page);
  const fetchStatus = (path: string) =>
    page.evaluate(async (p) => {
      try {
        return (await fetch(p)).status;
      } catch {
        return 0;
      }
    }, path);
  const wasm = '/pdfjs/wasm/openjpeg.wasm';
  expect(await fetchStatus(wasm)).toBe(200);
  // The cache write runs after the answer (waitUntil): wait until it is there.
  await expect
    .poll(() =>
      page.evaluate(
        async (p) => Boolean(await caches.match(p, { cacheName: 'nemo-lazy-v1' })),
        wasm,
      ),
    )
    .toBe(true);

  await context.setOffline(true);
  expect(await fetchStatus(wasm)).toBe(200);
  // Never fetched: no cache entry, so offline it fails like any network request.
  expect(await fetchStatus('/pdfjs/wasm/jbig2.wasm')).toBe(0);
});

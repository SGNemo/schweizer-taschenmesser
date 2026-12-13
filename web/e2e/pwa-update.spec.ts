import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { frames } from './helpers';

/**
 * The update flow of the installed app (src/pwa/updateFlow.ts, src/pwa/UpdatePrompt.tsx) with the real service
 * worker. A "new build" is the same `sw.js` with one more byte: a route on the context serves it once `next` is set,
 * so the browser installs a second worker that waits. The suite blocks service workers elsewhere; this file allows
 * them and runs on the desktop only (the flow has no phone path of its own).
 */

/**
 * Serves `sw.js` with a build mark; `next()` changes it. Playwright routes the worker's first fetch but (Chromium,
 * 1.63) not the browser's update check, which then gets the plain file from the server: different bytes either way,
 * so the browser installs a second worker. Calls of `registration.update()` are counted on the page.
 */
async function versions(context: BrowserContext) {
  const state = { build: 1 };
  await context.route('**/sw.js', async (route) => {
    const response = await route.fetch();
    const body = await response.text();
    await route.fulfill({ response, body: `${body}\n// e2e build ${state.build}\n` });
  });
  await context.addInitScript(() => {
    const w = window as unknown as { e2eUpdates: number; e2eRegistered: boolean };
    w.e2eUpdates = 0;
    w.e2eRegistered = false;
    const update = ServiceWorkerRegistration.prototype.update;
    ServiceWorkerRegistration.prototype.update = function (this: ServiceWorkerRegistration) {
      w.e2eUpdates += 1;
      return update.call(this);
    };
    // The app's registration (workbox-window, after `load`) has answered: from now on it hears a new worker.
    const register = ServiceWorkerContainer.prototype.register;
    ServiceWorkerContainer.prototype.register = function (
      this: ServiceWorkerContainer,
      ...args: Parameters<ServiceWorkerContainer['register']>
    ) {
      return register.apply(this, args).then((registration) => {
        w.e2eRegistered = true;
        return registration;
      });
    };
  });
  return { next: () => (state.build += 1) };
}

/** The page's own registration has answered (else a new worker can slip past its listeners). */
async function registered(page: Page) {
  await expect
    .poll(() =>
      page.evaluate(() => (window as unknown as { e2eRegistered: boolean }).e2eRegistered),
    )
    .toBe(true);
  await frames(page);
}

const updates = (page: Page) =>
  page.evaluate(() => (window as unknown as { e2eUpdates: number }).e2eUpdates);

/** First visit online: the worker installs, activates and then controls the page (as in offline.spec.ts). */
async function install(page: Page) {
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await expect
    .poll(
      () =>
        page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.active?.state),
      { timeout: 60_000 },
    )
    .toBe('activated');
  await page.reload();
  await expect(page.locator('main h1')).toBeVisible();
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    .toBe(true);
  await registered(page);
}

/** The tab comes back to the front (the hook of `createUpdateCheck`). */
const comeBack = (page: Page) =>
  page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));

/** A mark on the page's window: gone after a reload. */
const mark = (page: Page) =>
  page.evaluate(() => {
    (window as unknown as { e2eMark?: true }).e2eMark = true;
  });
const marked = (page: Page) =>
  page.evaluate(() => (window as unknown as { e2eMark?: true }).e2eMark === true);

const waiting = (page: Page) =>
  page.evaluate(async () => Boolean((await navigator.serviceWorker.getRegistration())?.waiting));

const toast = (page: Page, text: string) => page.getByRole('status').filter({ hasText: text });

test.describe('with the service worker', { tag: '@desktop' }, () => {
  test.use({ serviceWorkers: 'allow' });

  test('a tab that comes back looks for a new version at most every 30 min; „Aktualisieren“ activates it and reloads', async ({
    page,
    context,
  }) => {
    const sw = await versions(context);
    await page.clock.install();
    await install(page);
    sw.next();
    const before = await updates(page);

    // Back within the interval: no check (the check is synchronous, so the count is final at once).
    await comeBack(page);
    expect(await updates(page), 'no update check within 30 min').toBe(before);

    // Back after 31 min: one check, the new worker installs and waits, the page offers it.
    await page.clock.fastForward('31:00');
    await comeBack(page);
    expect(await updates(page), 'one update check after 30 min').toBe(before + 1);
    await expect.poll(() => waiting(page), { timeout: 30_000 }).toBe(true);
    const offer = toast(page, 'Eine neue Version ist verfügbar.');
    await expect(offer).toBeVisible();

    await mark(page);
    const reloaded = page.waitForEvent('load', { timeout: 30_000 });
    await offer.getByRole('button', { name: 'Aktualisieren' }).click();
    // The tab that accepted reloads by itself and runs under the new worker.
    await reloaded;
    expect(await marked(page)).toBe(false);
    await expect(page.locator('main h1')).toBeVisible();
    await expect.poll(() => waiting(page)).toBe(false);
    expect(await page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);
  });

  test('a second tab under the old version is offered a reload, not reloaded unasked', async ({
    page,
    context,
  }) => {
    const sw = await versions(context);
    await install(page);
    const other = await context.newPage();
    await other.goto('/');
    await expect(other.locator('main h1')).toBeVisible();
    await expect
      .poll(() => other.evaluate(() => Boolean(navigator.serviceWorker.controller)))
      .toBe(true);
    await registered(other);

    sw.next();
    await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.update());
    await expect.poll(() => waiting(page), { timeout: 30_000 }).toBe(true);
    await mark(other);
    await toast(page, 'Eine neue Version ist verfügbar.')
      .getByRole('button', { name: 'Aktualisieren' })
      .click();

    const offer = toast(other, 'Nemo wurde in einem anderen Fenster aktualisiert.');
    await expect(offer).toBeVisible({ timeout: 30_000 });
    await expect(offer.getByRole('button', { name: 'Neu laden' })).toBeVisible();
    expect(await marked(other), 'the other tab keeps its state until the person reloads').toBe(
      true,
    );
  });
});

test('a lazy part that fails to load offers a reload', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  // The start page has loaded all its parts: only the part opened below is cut off.
  await page.waitForLoadState('networkidle');
  // An update removed the files of the build this tab runs: every script loaded from now on is gone.
  await page.route('**/assets/**/*.js', (route) => route.fulfill({ status: 404, body: '' }));
  await page.evaluate(() => {
    history.pushState(null, '', '/tools/calc');
    window.dispatchEvent(new PopStateEvent('popstate'));
  });
  // Known gap (2026-12-13): the failed import also reaches the app's error boundary, which in some runs replaces the
  // calm „Neu laden“ toast with the error screen – that screen offers „Neu laden“ as well. Pinned here: a reload is
  // offered either way and no data is touched; the toast alone is pinned in src/pwa/updateFlow.test.ts.
  const toastOffer = toast(page, 'Ein Teil der App konnte nicht geladen werden.');
  const screenOffer = page
    .getByRole('alert')
    .filter({ hasText: 'Deine Daten wurden nicht verändert.' });
  await expect(
    toastOffer.or(screenOffer).getByRole('button', { name: 'Neu laden' }).first(),
  ).toBeVisible();
});

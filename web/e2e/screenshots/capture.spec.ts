import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { animationsDone, pageSettled } from '../helpers';
import { bootDev, overviewBuilt, SEED_TODAY, seedApp } from '../seed/helpers';

/**
 * Layout screenshots with the shared, seeded test data of the Dev-Preview build (src/core/seed). Not part of CI (see playwright.screens.config.ts).
 * Output directory: SCREENS_DIR (default .screens/current).
 */
const OUT = process.env.SCREENS_DIR ?? '.screens/current';
const VIEWPORTS = [
  { name: '1280x720', width: 1280, height: 720 },
  { name: '1920x1080', width: 1920, height: 1080 },
  { name: '2560x1440', width: 2560, height: 1440 },
  { name: '3440x1440', width: 3440, height: 1440 },
  { name: '820x1180', width: 820, height: 1180 },
  { name: '412x915', width: 412, height: 915, mobile: true },
];
/** SCREENS_DESKTOP=1 poses as the desktop app (E2E builds only) to include the desktop-only modules. */
/** Optional filters for quick iterations, e.g. SCREENS_VIEWPORTS=1920x1080 SCREENS_PAGES=calendar; SCREENS_SCHEME=dark. */
const ONLY_VIEWPORTS = process.env.SCREENS_VIEWPORTS?.split(',');
const ONLY_PAGES = process.env.SCREENS_PAGES ? new RegExp(process.env.SCREENS_PAGES) : undefined;
/** Demo vault passphrase of the seed (modules/accounts/seed.ts). */
const MASTER = 'nemo-demo-tresor'; // gitleaks:allow (invented demo value)
/** Size of the shared test data (src/core/seed): `small` is what E2E uses, screenshots look better with `medium`. */
const SCALE = (process.env.SCREENS_SCALE as 'small' | 'medium' | 'large' | undefined) ?? 'medium';

const PAGES: { name: string; path: string; pcOnly?: boolean }[] = [
  { name: 'dashboard', path: '/' },
  { name: 'cockpit', path: '/?cockpit=1' },
  { name: 'calendar-month', path: `/calendar?view=month&date=${SEED_TODAY}` },
  { name: 'calendar-week', path: `/calendar?view=week&date=${SEED_TODAY}` },
  { name: 'calendar-day', path: `/calendar?view=day&date=${SEED_TODAY}` },
  { name: 'calendar-agenda', path: `/calendar?view=agenda&date=${SEED_TODAY}` },
  // Phone (QA 8 K1): `day` shows „Woche“ with that day. The year is a PC view; on the phone it is the month picker
  // behind the title (K2), so `?view=year` would only repeat the month there.
  { name: 'calendar-year', path: `/calendar?view=year&date=${SEED_TODAY}`, pcOnly: true },
  { name: 'todos', path: '/todos' },
  { name: 'todos-today', path: '/todos?view=today' },
  { name: 'todos-board', path: '/todos?view=board' },
  { name: 'reminders', path: '/calendar?tab=reminders' },
  { name: 'finance-overview', path: '/finance?tab=overview' },
  { name: 'finance-transactions', path: '/finance?tab=transactions' },
  { name: 'invoices', path: '/invoices' },
  { name: 'subscriptions', path: '/subscriptions' },
  { name: 'bookmarks', path: '/bookmarks' },
  { name: 'bookmarks-links', path: '/bookmarks?view=links' },
  { name: 'notes', path: '/notes' },
  { name: 'lists', path: '/lists' },
  { name: 'budgets', path: '/budgets' },
  { name: 'vault', path: '/vault' },
  { name: 'pantry', path: '/pantry' },
  { name: 'people', path: '/people' },
  { name: 'habits', path: '/habits' },
  { name: 'habits-history', path: '/habits?view=history' },
  { name: 'timetrack', path: '/timetrack' },
  { name: 'timetrack-report', path: '/timetrack?view=report' },
  { name: 'maps', path: '/maps' },
  ...(process.env.SCREENS_DESKTOP
    ? [
        { name: 'system', path: '/disk?tab=system' },
        { name: 'disk', path: '/disk' },
        { name: 'mail', path: '/mail' },
      ]
    : []),
  { name: 'components', path: '/dev/components' },
  { name: 'library', path: '/library' },
  { name: 'settings', path: '/settings' },
  { name: 'settings-allgemein', path: '/settings/general' },
  { name: 'settings-darstellung', path: '/settings/appearance' },
  { name: 'settings-module', path: '/settings/modules' },
  { name: 'settings-sicherheit', path: '/settings/security' },
  { name: 'settings-sync', path: '/settings/sync' },
  { name: 'settings-ki', path: '/settings/ai' },
  { name: 'settings-verbindungen', path: '/settings/connections' },
  { name: 'settings-ueber', path: '/settings/about' },
];

/** The desktop-only modules are off by default: switch them on in IndexedDB (the app has opened the DB by now). */
async function enableDisk(page: Page) {
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction('_modules', 'readwrite');
          for (const id of ['disk', 'mail'])
            tx.objectStore('_modules').put({
              id,
              enabled: true,
              dataPolicy: null,
              createdAt: 1,
              updatedAt: 1,
              deviceId: 'screens',
              deletedAt: null,
              _f: {},
            });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
  );
}

test('capture layout screenshots', async ({ browser }) => {
  mkdirSync(OUT, { recursive: true });
  for (const vp of VIEWPORTS.filter((v) => !ONLY_VIEWPORTS || ONLY_VIEWPORTS.includes(v.name))) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      isMobile: vp.mobile ?? false,
      hasTouch: vp.mobile ?? false,
      deviceScaleFactor: 1,
      reducedMotion: 'reduce',
      colorScheme: (process.env.SCREENS_SCHEME as 'light' | 'dark') ?? 'light',
    });
    const page = await context.newPage();
    if (process.env.SCREENS_DESKTOP)
      await page.addInitScript(() => localStorage.setItem('__tmPlatformKind', 'desktop'));
    // SCREENS_READ=<25|50|75|100> shows the reading aid with that coverage.
    if (process.env.SCREENS_READ)
      await page.addInitScript(
        ([cover, style]) => {
          localStorage.setItem('tm-read-aid', '1');
          localStorage.setItem('tm-read-cover', cover!);
          if (style) localStorage.setItem('tm-read-style', style);
        },
        [process.env.SCREENS_READ, process.env.SCREENS_READ_STYLE],
      );
    await bootDev(page);
    await seedApp(page, SCALE);
    if (process.env.SCREENS_DESKTOP) await enableDisk(page);
    for (const p of PAGES.filter((x) => !ONLY_PAGES || ONLY_PAGES.test(x.name))) {
      if (p.pcOnly && vp.width < 640) continue;
      await page.goto(p.path);
      await expect(page.locator('main')).toBeVisible();
      // Design experiments: SCREENS_CSS=<file> injects a stylesheet (token overrides) before the shot.
      if (process.env.SCREENS_CSS) await page.addStyleTag({ path: process.env.SCREENS_CSS });
      // The one-time Dev-Preview notice appears after every full load: close it for the shot.
      const notice = page.getByRole('button', { name: 'Schließen', exact: true });
      if (await notice.count()) await notice.first().click();
      // the overview builds up its cards lazily: shoot the built grid, not its placeholders
      if (p.path === '/') await overviewBuilt(page);
      await pageSettled(page);
      await page.screenshot({
        path: `${OUT}/${vp.name}--${p.name}.png`,
        fullPage: p.name === 'dashboard',
      });
    }
    if (ONLY_PAGES && !ONLY_PAGES.test('accounts')) {
      await context.close();
      continue;
    }
    // Unlocked vault list (the session key is in memory only, so use client-side navigation).
    await page.goto('/accounts');
    await expect(page.getByLabel('Master-Passwort')).toBeVisible();
    await page.getByLabel('Master-Passwort').fill(MASTER);
    await page.getByRole('button', { name: 'Entsperren' }).click();
    await expect(page.getByRole('button', { name: 'Zugang eintragen', exact: true })).toBeVisible({
      timeout: 30_000,
    });
    await page.screenshot({ path: `${OUT}/${vp.name}--accounts.png` });
    await context.close();
  }
});

test('capture notification centre', async ({ browser }) => {
  mkdirSync(OUT, { recursive: true });
  for (const vp of VIEWPORTS.filter((v) => !ONLY_VIEWPORTS || ONLY_VIEWPORTS.includes(v.name))) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      isMobile: vp.mobile ?? false,
      hasTouch: vp.mobile ?? false,
      deviceScaleFactor: 1,
      reducedMotion: 'reduce',
      colorScheme: (process.env.SCREENS_SCHEME as 'light' | 'dark') ?? 'light',
    });
    const page = await context.newPage();
    await bootDev(page);
    await seedApp(page, SCALE);
    await page.goto('/');
    await expect(page.locator('main')).toBeVisible();
    const notice = page.getByRole('button', { name: 'Schließen', exact: true });
    if (await notice.count()) await notice.first().click();
    await page.getByTestId('notification-bell').click();
    await animationsDone(page);
    await page.screenshot({ path: `${OUT}/${vp.name}--notification-centre.png` });
    await page.getByRole('dialog').getByRole('button', { name: 'Eine Erinnerung zeigen' }).click();
    await animationsDone(page);
    await page.screenshot({ path: `${OUT}/${vp.name}--notification-centre-random.png` });
    await context.close();
  }
});

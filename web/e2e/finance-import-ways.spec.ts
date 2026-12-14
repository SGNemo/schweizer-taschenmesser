import { expect, test, type Page } from '@playwright/test';
import { ready } from './helpers';

/**
 * The ways in (finance & saving, package 4b): a bank file shared to the installed PWA (its share target, through the
 * real service worker) and a file appearing in the watched folder (desktop, faked file system) both show the same
 * line as a drop – and nothing is written before "Übernehmen". A forged cross-site POST keeps nothing. Invented data.
 */

const ENVELOPE = { createdAt: 1, updatedAt: 1, deviceId: 'e2e', deletedAt: null, _f: {} };
const CSV = [
  'Buchungstag;Betrag;Beguenstigter;Verwendungszweck',
  '12.11.2026;-12,90;Bäckerei Beispiel;Karte',
  '11.11.2026;-16,99;Buchladen Seitenweise;Einkauf',
].join('\n');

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

async function bookings(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      new Promise<number>((resolve, reject) => {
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
              (req.result as { deletedAt: number | null }[]).filter((r) => r.deletedAt === null)
                .length,
            );
          };
          req.onerror = () => reject(req.error);
        };
      }),
  );
}

/** Answers the line up to "Übernehmen" and checks that nothing was written on the way. */
async function takeLine(page: Page) {
  const line = page.getByTestId('import-line');
  await line
    .getByRole('group', { name: 'Auf welches Konto?' })
    .getByRole('button', { name: 'Girokonto' })
    .click();
  await expect(line).toContainText('2 neue Buchungen');
  expect(await bookings(page)).toBe(0);
  await line.getByRole('button', { name: 'Übernehmen' }).click();
  await expect(line).toContainText('2 Buchungen übernommen.');
  expect(await bookings(page)).toBe(2);
}

test.describe('PWA', () => {
  // The share target lives in the service worker (blocked in the other specs).
  test.use({ serviceWorkers: 'allow' });

  // @desktop: one viewport is enough for the service worker
  test(
    'a shared bank file waits as a line marked „geteilt“; nothing is written before "Übernehmen"',
    { tag: '@desktop' },
    async ({ page }) => {
      test.setTimeout(120_000);
      await page.clock.setFixedTime(new Date('2026-11-12T10:00:00'));
      await ready(page, '/');
      await putAccount(page);
      await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
      await expect
        .poll(
          () =>
            page.evaluate(
              async () => (await navigator.serviceWorker.getRegistration())?.active?.state,
            ),
          { timeout: 60_000 },
        )
        .toBe('activated');
      await page.reload();
      await expect
        .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
        .toBe(true);

      // What the OS share sheet does: a multipart POST to /share (here from the page itself, same-origin).
      await page.evaluate((csv) => {
        const form = document.createElement('form');
        form.method = 'POST';
        form.action = '/share';
        form.enctype = 'multipart/form-data';
        const input = document.createElement('input');
        input.type = 'file';
        input.name = 'file';
        const dt = new DataTransfer();
        dt.items.add(new File([csv], 'umsaetze.csv', { type: 'text/csv' }));
        input.files = dt.files;
        form.append(input);
        document.body.append(form);
        form.submit();
      }, CSV);
      await page.waitForURL(/\/finance\?tab=transactions$/);
      const line = page.getByTestId('import-line');
      await expect(line).toContainText('Bank-Export gelesen');
      await expect(page.getByTestId('import-line-shared')).toContainText('geteilt');
      expect(await bookings(page)).toBe(0);
      await takeLine(page);

      // The hand-over is one-shot: a second fetch of a token finds nothing (the worker's unit test covers the forged
      // cross-site POST, whose Sec-Fetch-Site a page cannot set).
      expect(
        await page.evaluate(async () => (await fetch('/share-file/does-not-exist')).status),
      ).toBe(404);

      // Shared text keeps working after the switch to POST: it lands on /share as before.
      await page.evaluate(() => {
        const form = document.createElement('form');
        form.method = 'POST';
        form.action = '/share';
        form.enctype = 'multipart/form-data';
        for (const [name, value] of [
          ['title', 'Weg'],
          ['url', 'https://wandern.example/weg'],
        ]) {
          const input = document.createElement('input');
          input.name = name!;
          input.value = value!;
          form.append(input);
        }
        document.body.append(form);
        form.submit();
      });
      await page.waitForURL(/\/share\?title=Weg&url=https/);
    },
  );
});

// @desktop: the watched folder is a desktop way
test(
  'desktop: a new file in the watched folder is a line; nothing is written before "Übernehmen"',
  { tag: '@desktop' },
  async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('__tmPlatformKind', 'desktop'));
    await page.clock.setFixedTime(new Date('2026-11-12T10:00:00'));
    await ready(page, '/');
    await putAccount(page);
    await ready(page, '/finance?tab=transactions');
    // Off by default: nothing is watched. The user chooses a folder; what lies there already is not read. The fake
    // folder lives in the window, so from here on the app is moved without a reload.
    await ready(page, '/settings/modules/finance');
    await page.evaluate(() => {
      (window as unknown as { __tmBankFolder: unknown }).__tmBankFolder = {
        files: { 'alt.csv': { text: 'x', modified: 1 } },
      };
    });
    const row = page.locator('#module-finance--bankFolder');
    await expect(row).toContainText('Ordner für Bank-Exporte');
    await expect(row).toContainText('Neue Dateien darin erscheinen als Import-Zeile.');
    await row.getByRole('button', { name: 'Ordner wählen' }).click();
    await expect(page.getByTestId('bank-folder-note')).toHaveText(
      'Dateien, die schon im Ordner liegen, liest Nemo nicht von selbst ein.',
    );
    await expect(row.getByRole('button', { name: 'Ordner nicht mehr beobachten' })).toBeVisible();
    // Stopping is at once; the focus goes to "Ordner wählen", not to the page. Then chosen again.
    await row.getByRole('button', { name: 'Ordner nicht mehr beobachten' }).click();
    await expect(row.getByRole('button', { name: 'Ordner wählen' })).toBeFocused();
    await expect(row).toContainText('Neue Dateien darin erscheinen als Import-Zeile.');
    await row.getByRole('button', { name: 'Ordner wählen' }).click();
    await expect(row.getByRole('button', { name: 'Ordner nicht mehr beobachten' })).toBeVisible();

    // A new export lands in the folder; the next look (window focus) shows its line on Buchungen.
    await page.evaluate((csv) => {
      const s = (window as unknown as { __tmBankFolder: { files: Record<string, unknown> } })
        .__tmBankFolder;
      s.files['umsaetze.csv'] = { text: csv, modified: 2 };
      history.pushState({}, '', '/finance?tab=transactions');
      window.dispatchEvent(new PopStateEvent('popstate'));
      window.dispatchEvent(new Event('focus'));
    }, CSV);
    await expect(page.getByTestId('import-line')).toContainText('Bank-Export gelesen');
    await expect(page.getByTestId('import-line-shared')).toHaveCount(0);
    expect(await bookings(page)).toBe(0);
    await takeLine(page);
  },
);

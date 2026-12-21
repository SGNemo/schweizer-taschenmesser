import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { animationsDone } from './helpers';
import { openTab } from './phoneTabs';

/**
 * Disk module against the invented folder tree of `core/platform/fakeDisk.ts` (E2E builds only).
 * Nothing here touches a real file system.
 */

/** Poses as the desktop app (E2E builds read `localStorage.__tmPlatformKind`). */
async function asDesktop(page: Page) {
  await page.addInitScript(() => localStorage.setItem('__tmPlatformKind', 'desktop'));
}

async function enableDisk(page: Page) {
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction('_modules', 'readwrite');
          tx.objectStore('_modules').put({
            id: 'disk',
            enabled: true,
            dataPolicy: null,
            createdAt: 1,
            updatedAt: 1,
            deviceId: 'e2e',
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

async function audit(page: Page, label: string) {
  // Axe reads colours at this very frame: a page crossfade (120 ms) or a fading detail still running would blend
  // the text with the background and report a contrast failure that is not on the page once it has settled.
  await animationsDone(page);
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(
    results.violations.map((v) => `${v.id}: ${v.help}`),
    label,
  ).toEqual([]);
}

test('desktop: drive cards, scan with progress, result and unreadable folders', async ({
  page,
}) => {
  await asDesktop(page);
  await enableDisk(page);
  await page.goto('/disk');
  await expect(page.locator('main h1')).toHaveText('Dieser PC');
  const cards = page.getByRole('list', { name: 'Laufwerke' }).getByRole('listitem');
  await expect(cards).toHaveCount(3);
  // The nearly full system drive says so in words, not only in colour.
  await expect(cards.first()).toContainText('Fast voll – Aufräumen empfohlen');
  await expect(cards.first()).toContainText('92 %');
  await expect(cards.first()).toContainText('NVMe-SSD');
  await expect(cards.first()).toContainText('Systemlaufwerk');
  await expect(cards.first()).toContainText('Beispiel NVMe 512');
  await expect(cards.first()).toContainText('476,8 GB');
  await expect(cards.first()).toContainText('Noch nicht gescannt');
  await expect(cards.nth(1)).toContainText('Festplatte (HDD)');
  // Health and temperature wait behind "Details"; the folded card stays short.
  await expect(cards.first().getByText('41 °C')).toBeHidden();
  await cards.first().getByText('Details', { exact: true }).click();
  await expect(cards.first().getByText('41 °C')).toBeVisible();
  // Health that Windows does not hand out says why, in words.
  await cards.nth(1).getByText('Details', { exact: true }).click();
  await expect(
    cards
      .nth(1)
      .getByText('nicht verfügbar – Windows gibt den Wert nur mit Administratorrechten heraus'),
  ).toBeVisible();
  await audit(page, 'drives page');

  await page.getByRole('button', { name: 'C:\\ (System) scannen' }).click();
  await expect(page).toHaveURL(/\/disk\/scan$/);
  await expect(page.getByText('Scan läuft')).toBeVisible();
  await expect(page.getByTestId('scan-total')).toBeVisible();
  await expect(page.getByTestId('scan-total')).toContainText('GB');
  await expect(
    page.getByRole('heading', { name: 'Nicht gelesen (Zugriff verweigert)' }),
  ).toBeVisible();
  await expect(page.getByTestId('not-read')).toContainText('Geschützt');
  await expect(page.getByTestId('treemap')).toBeVisible();
  await expect(page.getByRole('img', { name: /Kartenansicht/ })).toBeVisible();
  await audit(page, 'scan result (map)');
  await page.getByRole('button', { name: 'Liste', exact: true }).click();
  await expect(page.getByRole('table', { name: 'Einträge des Ordners' })).toBeVisible();
  await expect(
    page
      .getByRole('table', { name: 'Einträge des Ordners' })
      .getByText('Programme', { exact: true }),
  ).toBeVisible();
  await audit(page, 'scan result (list)');

  await page.getByRole('link', { name: 'Zurück zu den Laufwerken' }).click();
  await expect(page).toHaveURL(/\/disk$/);
});

test('a running scan blocks nothing: one calm line, map and list grow, leaving and coming back keeps it', async ({
  page,
}) => {
  await asDesktop(page);
  // The fake scan only moves when the test says so (`__tmDiskScanStep`, see fakeDisk.ts), so the
  // live picture can be watched growing in three steps.
  await page.addInitScript(() => {
    (window as { __tmDiskScanStepMs?: number }).__tmDiskScanStepMs = 0;
  });
  await enableDisk(page);
  await page.goto('/disk');
  await page.getByRole('button', { name: 'C:\\ (System) scannen' }).click();
  await expect(page).toHaveURL(/\/disk\/scan$/);
  const step = () =>
    page.evaluate(() => (window as { __tmDiskScanStep?: () => void }).__tmDiskScanStep?.());
  const status = page.getByTestId('scan-status');
  await expect(status).toContainText('Scan läuft');
  // One calm line: no bar, no percentage; Pause and Abbrechen right there.
  await expect(page.locator('progress')).toHaveCount(0);
  await expect(status.getByRole('button', { name: 'Pause' })).toBeVisible();
  await expect(status.getByRole('button', { name: 'Abbrechen' })).toBeVisible();
  const live = page.getByRole('region', { name: 'Live-Ansicht des Scans' });
  const map = live.getByRole('img', { name: /Kartenansicht/ });
  // The map grows in steps: one top folder, then two, then three.
  await step();
  await expect(status).toContainText('bisher');
  // The map's name counts the tiles and says how many of them are still being counted.
  await expect(map).toHaveAccessibleName(/mit 1 Eintrag\. 1 Eintrag wird noch gezählt\./);
  await step();
  await step();
  await expect(map).toHaveAccessibleName(/mit 2 Einträgen/);
  // Unfinished folders say so in words, in the legend line and in the list.
  await expect(live).toContainText('… = wird noch gezählt');
  await live.getByRole('button', { name: 'Liste', exact: true }).click();
  const list = page.getByRole('table', { name: 'Ordner bisher' });
  await expect(list).toContainText('Nutzer');
  await expect(list).toContainText('zählt noch');
  await audit(page, 'running scan (list)');
  // Leave the scan page and come back: the scan is still there, and the drives page says so.
  await page.getByRole('link', { name: 'Zurück zu den Laufwerken' }).click();
  await expect(page).toHaveURL(/\/disk$/);
  // The running scan shows its state in the card of its drive, not in a line above the grid.
  const cards = page.getByRole('list', { name: 'Laufwerke' }).getByRole('listitem');
  const drivesLine = cards.first().getByTestId('scan-status');
  await expect(drivesLine).toContainText('Scan läuft');
  await expect(drivesLine.getByRole('button', { name: 'Pause' })).toBeVisible();
  await audit(page, 'drives page with a running scan');
  await drivesLine.getByRole('link', { name: 'Zum Scan' }).click();
  await expect(page).toHaveURL(/\/disk\/scan$/);
  await expect(live.getByTestId('live-map')).toBeVisible();
  // Another drive's scan button does not drop the running scan: it leads to it instead.
  await page.getByRole('link', { name: 'Zurück zu den Laufwerken' }).click();
  await page.getByRole('button', { name: 'D:\\ (Daten) scannen' }).click();
  await expect(page.getByText('Ein Scan läuft schon')).toBeVisible();
  await expect(page).toHaveURL(/\/disk\/scan$/);
  await expect(page.locator('main h1')).toHaveText('Scan von C:\\');
  await expect(live.getByTestId('live-map')).toBeVisible();
  await step();
  await step();
  await expect(map).toHaveAccessibleName(/mit 3 Einträgen/);
  await audit(page, 'running scan (map)');
  // The last step finishes the scan: the full, clickable map takes over.
  await step();
  await expect(page.getByTestId('scan-total')).toBeVisible();
  await expect(live).toHaveCount(0);
  await expect(page.getByTestId('treemap')).toBeVisible();
  // Back on the drives page the ended scan keeps one line with the way to its result.
  await page.getByRole('link', { name: 'Zurück zu den Laufwerken' }).click();
  await expect(cards.first().getByTestId('scan-status')).toContainText('Scan beendet');
  await page.getByRole('link', { name: 'Zum Ergebnis' }).click();
  await expect(page.getByTestId('scan-total')).toBeVisible();
});

test('desktop: a running scan can be cancelled, also from the drives page', async ({ page }) => {
  await asDesktop(page);
  await page.addInitScript(() => {
    (window as { __tmDiskScanStepMs?: number }).__tmDiskScanStepMs = 0;
  });
  await enableDisk(page);
  await page.goto('/disk');
  await page.getByRole('button', { name: 'D:\\ (Daten) scannen' }).click();
  await expect(page).toHaveURL(/\/disk\/scan$/);
  await page.getByRole('link', { name: 'Zurück zu den Laufwerken' }).click();
  const line = page
    .getByRole('list', { name: 'Laufwerke' })
    .getByRole('listitem')
    .nth(1)
    .getByTestId('scan-status');
  await line.getByRole('button', { name: 'Abbrechen' }).click();
  // The line says what happened and still leads to the (partial) result.
  await expect(line).toContainText('Scan abgebrochen');
  // The buttons are gone; the focus moved on to the next step instead of falling to the page.
  await expect(line.getByRole('link', { name: 'Zum Ergebnis' })).toBeFocused();
  await line.getByRole('link', { name: 'Zum Ergebnis' }).click();
  await expect(page.getByText('Der Scan wurde abgebrochen')).toBeVisible();
});

test('browser and Android: the module does not exist', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await page.goto('/library');
  await expect(page.locator('main h1')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Dieser PC' })).toHaveCount(0);
  // Since QA 7 the library lists PC-only modules for the browser and Android too, but only as a note
  // ("Nur am PC", no switch): the module itself never exists here.
  const pcItem = page.getByRole('listitem').filter({ hasText: 'Dieser PC' });
  await expect(pcItem).toContainText('Nur am PC');
  await expect(page.getByRole('switch', { name: 'Dieser PC einschalten' })).toHaveCount(0);
  await page.goto('/disk');
  await expect(page.getByRole('heading', { name: 'Dieser PC' })).toHaveCount(0);
});

/** The fake data is dated relative to 2025-06-15 (see FAKE_NOW in fakeDisk.ts). */
async function openScan(page: Page, drive = 'C:\\ (System) scannen') {
  await page.clock.setFixedTime(new Date('2025-06-15T00:00:00Z'));
  await asDesktop(page);
  await enableDisk(page);
  await page.goto('/disk');
  await page.getByRole('button', { name: drive }).click();
  await expect(page.getByTestId('treemap')).toBeVisible();
  // The scan finished once the map (and its size fetch) is there.
  await expect(page.getByTestId('scan-total')).toBeVisible();
}

test('treemap: click zooms into a folder, the breadcrumb goes back, details follow', async ({
  page,
}) => {
  await openScan(page);
  const canvas = page.getByRole('img', { name: /Kartenansicht/ });
  const crumbs = page.getByRole('navigation', { name: 'Pfad' });
  await expect(crumbs.getByRole('button')).toHaveCount(1);
  // The biggest folder ("Programme") is laid out top-left.
  await canvas.click({ position: { x: 8, y: 8 } });
  await expect(crumbs.getByRole('button', { name: 'Programme' })).toHaveAttribute(
    'aria-current',
    'location',
  );
  await expect(
    page.getByTestId('details').getByRole('heading', { name: 'Programme' }),
  ).toBeVisible();
  await expect(page.getByTestId('details-path')).toHaveText('C:\\Programme');
  await crumbs.getByRole('button', { name: 'C:\\' }).click();
  await expect(crumbs.getByRole('button', { name: 'Programme' })).toHaveCount(0);
});

test('after one scan another drive can be scanned right away', async ({ page }) => {
  await openScan(page);
  await page.getByRole('link', { name: 'Zurück zu den Laufwerken' }).click();
  await page.getByRole('button', { name: 'E:\\ (USB-Stick) scannen' }).click();
  await expect(page.getByRole('heading', { name: 'Scan von E:\\' })).toBeVisible();
  await expect(page.getByTestId('scan-total')).toBeVisible();
  await expect(page).toHaveURL(/\/disk\/scan$/);
});

test('treemap: keyboard selects, opens and goes up', async ({ page }) => {
  await openScan(page);
  const canvas = page.getByRole('img', { name: /Kartenansicht/ });
  await canvas.focus();
  await page.keyboard.press('ArrowRight');
  await expect(
    page.getByTestId('details').getByRole('heading', { name: 'Programme' }),
  ).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('navigation', { name: 'Pfad' }).getByRole('button')).toHaveCount(2);
  await page.keyboard.press('Backspace');
  await expect(page.getByRole('navigation', { name: 'Pfad' }).getByRole('button')).toHaveCount(1);
});

test('legend names every age bucket and file type (text, not only colour)', async ({ page }) => {
  await openScan(page);
  const legend = page.getByRole('group', { name: 'Legende' });
  const colorBy = page.getByRole('group', { name: 'Farbe nach' });
  // The map starts coloured by age: what has not been used for long stands out.
  await expect(colorBy.getByRole('button', { name: 'Alter' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  for (const bucket of ['unter 1 Monat', '1–2 Jahre', 'über 3 Jahre'])
    await expect(legend).toContainText(bucket);
  // C: is NTFS with access times kept, so the age counts from the last use.
  await expect(legend).toContainText('letzte Benutzung');
  await colorBy.getByRole('button', { name: 'Dateityp' }).click();
  for (const kind of [
    'Videos',
    'Bilder',
    'Musik',
    'Archive',
    'Programme',
    'Dokumente',
    'Spieldaten',
    'Sonstiges',
  ])
    await expect(legend).toContainText(kind);
  await colorBy.getByRole('button', { name: 'Tiefe', exact: true }).click();
  await expect(legend).toContainText('Je dunkler');
});

test('list view: sortable columns and details with the full path', async ({ page }) => {
  await openScan(page);
  await page.getByRole('button', { name: 'Liste', exact: true }).click();
  const table = page.getByRole('table', { name: 'Einträge des Ordners' });
  const names = async () =>
    (await table.getByRole('row').allInnerTexts()).slice(1).map((r) => r.split('\n')[0]!.trim());
  expect((await names())[0]).toBe('Programme');
  // First click on a column sorts descending, the second ascending.
  await table.getByRole('button', { name: 'Nach Name sortieren' }).click();
  expect((await names())[0]).toBe('System');
  await table.getByRole('button', { name: 'Nach Name sortieren' }).click();
  expect((await names())[0]).toBe('auslagerung.sys');
  await table.getByRole('button', { name: 'auslagerung.sys' }).click();
  await expect(page.getByTestId('details-path')).toHaveText('C:\\auslagerung.sys');
});

test('quick filters: biggest files, older than, by type', async ({ page }) => {
  await openScan(page);
  const table = page.getByRole('table', { name: 'Schnellfilter' });
  const first = async () =>
    (await table.getByRole('row').nth(1).innerText()).split('\n')[0]!.trim();

  await page.getByRole('button', { name: 'Größte Dateien' }).click();
  await expect(table).toBeVisible();
  expect(await first()).toBe('daten.pak');
  // The row tells where the file lives.
  await expect(table.getByRole('row').nth(1)).toContainText('Programme');

  await page.getByRole('button', { name: 'Größte Ordner' }).click();
  expect(await first()).toBe('Programme');

  await page.getByRole('button', { name: 'Lange nicht benutzt' }).click();
  await page.getByLabel('Nicht geöffnet seit', { exact: true }).selectOption('24');
  await expect(table).toContainText('alt.iso');
  await expect(table).not.toContainText('Steuer.pdf');

  await page.getByRole('button', { name: 'Dateityp' }).click();
  await page.getByLabel('Dateityp', { exact: true }).selectOption('video');
  expect(await first()).toBe('Urlaub-2024.mp4');

  await page.getByRole('button', { name: 'Alle', exact: true }).click();
  await expect(page.getByTestId('treemap')).toBeVisible();
});

test('long unused: each old folder once, with the total, ticked entries go to the basket', async ({
  page,
}) => {
  await openScan(page);
  // The drive's details say how much has not been used for a year.
  await expect(page.getByTestId('details-old')).toContainText('seit über einem Jahr nicht benutzt');
  await page
    .getByTestId('details')
    .getByRole('button', { name: 'Alte Einträge hier zeigen' })
    .click();
  const table = page.getByRole('table', { name: 'Schnellfilter' });
  // Older than a year and at least 10 MB: the old video, the old disk image and the old scans
  // folder (listed once, not file by file); the small old PDF stays out.
  await expect(page.getByTestId('old-summary')).toContainText('3 Einträge');
  await expect(page.getByTestId('old-summary')).toContainText(
    'seit über einem Jahr nicht geöffnet',
  );
  for (const name of ['Urlaub-2024.mp4', 'alt.iso', 'Scans'])
    await expect(table).toContainText(name);
  await expect(table).not.toContainText('Steuer.pdf');
  await expect(table.getByRole('row').nth(1)).toContainText('vor 13 Monaten');

  await page.getByLabel('Mindestgröße').selectOption({ label: 'jede Größe' });
  await expect(table).toContainText('Steuer.pdf');

  await audit(page, 'long unchanged list');
  await table.getByRole('checkbox', { name: 'alt.iso auswählen' }).click();
  await table.getByRole('checkbox', { name: 'Scans auswählen' }).click();
  const picked = page.getByRole('group', { name: 'Ausgewählte Treffer' });
  await expect(picked).toContainText('2 Einträge ausgewählt');
  await picked.getByRole('button', { name: 'In den Korb' }).click();
  await expect(picked).toHaveCount(0);
  const basket = page.getByTestId('basket');
  await expect(basket).toContainText('alt.iso');
  await expect(basket).toContainText('Scans');

  // "Alle auswählen" ticks every hit; deleting goes through the usual confirmation.
  await table.getByRole('checkbox', { name: 'Alle Treffer auswählen' }).click();
  await expect(picked).toContainText('4 Einträge ausgewählt');
  await picked.getByRole('button', { name: 'Auswahl löschen …' }).click();
  await expect(page.getByRole('dialog')).toContainText('Löschen bestätigen');
});

test('long unused counts from the last opening where Windows tracks it: a played game is in use', async ({
  page,
}) => {
  await openScan(page);
  await page.getByRole('button', { name: 'Lange nicht benutzt' }).click();
  const basis = page.getByRole('group', { name: 'Gemessen an' });
  await expect(basis.getByRole('button', { name: 'letztem Öffnen' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByLabel('Nicht geöffnet seit', { exact: true }).selectOption('6');
  const table = page.getByRole('table', { name: 'Schnellfilter' });
  await expect(page.getByTestId('old-summary')).toContainText('nicht geöffnet');
  // Unchanged for 200 days, but opened three days ago: not listed …
  await expect(table).not.toContainText('Spiel');
  await expect(table).toContainText('alt.iso');
  await expect(table.getByRole('columnheader', { name: 'Geöffnet' })).toBeVisible();
  // … while the change date alone would call it unused.
  await basis.getByRole('button', { name: 'letzter Änderung' }).click();
  await page.getByLabel('Nicht geändert seit', { exact: true }).selectOption('6');
  await expect(table).toContainText('Spiel');
  await basis.getByRole('button', { name: 'letztem Öffnen' }).click();
  await page.getByLabel('Nicht geöffnet seit', { exact: true }).selectOption('3');
  await table.getByRole('button', { name: 'alt.iso' }).click();
  await expect(page.getByTestId('details-accessed')).toContainText('vor 2 Jahren');
  await audit(page, 'long unused by opening');
});

test('a drive without access times (exFAT stick) keeps counting from the last change', async ({
  page,
}) => {
  await openScan(page, 'E:\\ (USB-Stick) scannen');
  await expect(page.getByRole('group', { name: 'Legende' })).toContainText('letzte Änderung');
  await page.getByRole('button', { name: 'Lange nicht geändert' }).click();
  await expect(page.getByRole('group', { name: 'Gemessen an' })).toHaveCount(0);
  await expect(page.getByLabel('Nicht geändert seit', { exact: true })).toBeVisible();
});

test('a result row opens the folder of the file in the map', async ({ page }) => {
  await openScan(page);
  await page.getByRole('button', { name: 'Größte Dateien' }).click();
  const table = page.getByRole('table', { name: 'Schnellfilter' });
  await table.getByRole('button', { name: 'daten.pak' }).click();
  await expect(page.getByTestId('details-path')).toHaveText('C:\\Programme\\Spiel\\daten.pak');
  await page.getByTestId('details').getByRole('button', { name: 'Öffnen' }).click();
  await expect(page.getByTestId('treemap')).toBeVisible();
  await expect(
    page.getByRole('navigation', { name: 'Pfad' }).getByRole('button', { name: 'Spiel' }),
  ).toHaveAttribute('aria-current', 'location');
});

test('Steam games list when they were last played, oldest first', async ({ page }) => {
  await openScan(page);
  await page.getByRole('button', { name: 'Spiele (Steam)' }).click();
  await expect(page.getByTestId('games-summary')).toContainText(
    '1 Spiel mit zusammen 39,1 GB, davon 1 seit über einem Jahr nicht gespielt',
  );
  const table = page.getByRole('table', { name: 'Steam-Spiele' });
  await expect(table.getByRole('row')).toHaveCount(2);
  await expect(table).toContainText('Zuletzt gespielt am 16.7.2023');
  await table.getByRole('button', { name: /Spiel/ }).click();
  await expect(page.getByTestId('details-played')).toContainText('16.7.2023');
  await audit(page, 'steam games list');
});

// --- deleting (against the in-memory fake only; never a real path) -----------------------------

const rowButton = (page: Page, table: string, name: string) =>
  page.getByRole('table', { name: table }).getByRole('button', { name });

/** Opens the "biggest files/folders" list and selects one entry, so its details show. */
async function pick(page: Page, filter: 'Größte Dateien' | 'Größte Ordner', name: string) {
  await page.getByRole('button', { name: filter }).click();
  await rowButton(page, 'Schnellfilter', name).click();
  await expect(page.getByTestId('details').getByRole('heading', { name })).toBeVisible();
}

const deleteButton = (page: Page) =>
  page.getByTestId('details').getByRole('button', { name: /^Löschen/ });

test('protected entries are not offered for deletion, with the reason', async ({ page }) => {
  await openScan(page);
  await pick(page, 'Größte Ordner', 'System');
  await expect(page.getByTestId('protected-note')).toContainText('Windows');
  await expect(deleteButton(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Zum Korb' })).toHaveCount(0);
  await pick(page, 'Größte Dateien', 'auslagerung.sys');
  await expect(page.getByTestId('protected-note')).toContainText('Systemdatei');
  await expect(deleteButton(page)).toHaveCount(0);
});

test('basket: collect two files, one confirmation with the sum, then the bin', async ({ page }) => {
  await openScan(page);
  await pick(page, 'Größte Dateien', 'alt.iso');
  await page.getByRole('button', { name: 'Zum Korb' }).click();
  await pick(page, 'Größte Dateien', 'archiv.zip');
  await page.getByRole('button', { name: 'Zum Korb' }).click();
  const basket = page.getByTestId('basket');
  await expect(basket).toContainText('alt.iso');
  await expect(basket).toContainText('archiv.zip');
  await expect(page.getByTestId('basket-total')).toContainText('2 Einträge');
  await basket.getByRole('button', { name: 'Alle löschen …' }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog.getByTestId('delete-items')).toContainText(
    'C:\\Nutzer\\Beispiel\\Downloads\\alt.iso',
  );
  await expect(dialog.getByTestId('delete-items')).toContainText(
    'C:\\Nutzer\\Beispiel\\Downloads\\archiv.zip',
  );
  await expect(dialog.getByTestId('delete-total')).toContainText('2 Einträge');
  await expect(dialog.getByRole('radio', { name: /In den Papierkorb verschieben/ })).toBeChecked();
  await audit(page, 'delete dialog');
  // Small, not permanent: one confirmation is enough.
  await dialog.getByRole('button', { name: 'In den Papierkorb' }).click();
  await expect(page.getByTestId('delete-again')).toHaveCount(0);
  const report = page.getByTestId('delete-report');
  await expect(report).toContainText('Gelöscht');
  await expect(report).toContainText('Papierkorb');
  await page.getByRole('button', { name: 'Schließen' }).last().click();
  await expect(page.getByTestId('basket')).toHaveCount(0);

  // The tree was corrected: the files are gone from the ranking without a new scan.
  await page.getByRole('button', { name: 'Größte Dateien' }).click();
  const table = page.getByRole('table', { name: 'Schnellfilter' });
  await expect(table).toBeVisible();
  await expect(table).not.toContainText('alt.iso');
  await expect(table).toContainText('daten.pak');
});

test('large deletions ask a second time; "Zurück" deletes nothing, a double click is not two yeses', async ({
  page,
}) => {
  await openScan(page);
  await pick(page, 'Größte Dateien', 'daten.pak');
  await deleteButton(page).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Sehr große Löschung');
  // Nothing to type: the hint says a second question follows.
  await expect(dialog.getByRole('textbox')).toHaveCount(0);
  await expect(dialog.getByTestId('delete-twice-hint')).toBeVisible();
  await dialog.getByRole('button', { name: 'In den Papierkorb' }).click();
  const again = dialog.getByTestId('delete-again');
  await expect(again).toContainText('Wirklich löschen?');
  await expect(again).toContainText('1 Eintrag');
  // The second "yes" is off for a moment, so a hasty double click cannot confirm twice.
  const yes = dialog.getByRole('button', { name: 'Ja, in den Papierkorb' });
  await expect(yes).toBeDisabled();
  await dialog.getByRole('button', { name: 'Zurück' }).click();
  await expect(again).toHaveCount(0);
  await expect(dialog.getByTestId('delete-items')).toContainText('daten.pak');
  await dialog.getByRole('button', { name: 'In den Papierkorb' }).click();
  await yes.click();
  await expect(page.getByTestId('delete-report')).toContainText('Gelöscht');
});

test('permanent delete is a deliberate second choice with its own confirmation', async ({
  page,
}) => {
  await openScan(page);
  await pick(page, 'Größte Dateien', 'Steuer.pdf');
  await deleteButton(page).click();
  const dialog = page.getByRole('dialog');
  // Bin is the default and needs a single confirmation for this small file.
  await expect(dialog.getByRole('button', { name: 'In den Papierkorb' })).toBeEnabled();
  await expect(dialog.getByTestId('delete-twice-hint')).toHaveCount(0);
  await dialog.getByRole('radio', { name: /Endgültig löschen/ }).check();
  await expect(dialog).toContainText('nicht rückgängig');
  await expect(dialog.getByTestId('delete-twice-hint')).toBeVisible();
  // The first click only asks again; nothing is deleted yet.
  await dialog.getByRole('button', { name: 'Endgültig löschen' }).click();
  await expect(dialog.getByTestId('delete-again')).toContainText('endgültig gelöscht');
  await expect(page.getByTestId('delete-report')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Ja, endgültig löschen' }).click();
  await expect(page.getByTestId('delete-report')).toContainText('endgültig gelöscht');
});

test('user folders and programs get their own, clearer warning', async ({ page }) => {
  await openScan(page);
  await pick(page, 'Größte Ordner', 'Dokumente');
  await deleteButton(page).click();
  await expect(page.getByRole('dialog')).toContainText('persönlichen Ordnern');
  await page.getByRole('button', { name: 'Abbrechen' }).click();
  await pick(page, 'Größte Ordner', 'Editor');
  await deleteButton(page).click();
  await expect(page.getByRole('dialog')).toContainText('sieht nach einem Programm aus');
});

test('files in use: the report lists what stayed, with the reason', async ({ page }) => {
  await openScan(page);
  await pick(page, 'Größte Ordner', 'Editor');
  await deleteButton(page).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: /Endgültig löschen/ }).check();
  await dialog.getByRole('button', { name: 'Endgültig löschen' }).click();
  await dialog.getByRole('button', { name: 'Ja, endgültig löschen' }).click();
  const report = page.getByTestId('delete-report');
  await expect(report).toContainText('Teilweise gelöscht');
  await expect(report).toContainText('C:\\Programme\\Editor\\Editor.exe');
  await expect(report).toContainText('Datei in Benutzung');
});

test('a bin that cannot take the item never deletes it silently', async ({ page }) => {
  await openScan(page, 'E:\\ (USB-Stick) scannen');
  await pick(page, 'Größte Dateien', 'Urlaub-2024.mp4');
  await deleteButton(page).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Wechseldatenträgern');
  await dialog.getByRole('button', { name: 'In den Papierkorb' }).click();
  const report = page.getByTestId('delete-report');
  await expect(report).toContainText('Papierkorb nicht möglich – nichts gelöscht');
  // Still there: the second, deliberate step is offered instead.
  await report.getByRole('button', { name: /Diese endgültig löschen/ }).click();
  const next = page.getByRole('dialog');
  await expect(next.getByRole('radio', { name: /Endgültig löschen/ })).toBeChecked();
  await next.getByRole('button', { name: 'Endgültig löschen' }).click();
  await next.getByRole('button', { name: 'Ja, endgültig löschen' }).click();
  await expect(page.getByTestId('delete-report')).toContainText('endgültig gelöscht');
});

test('a running delete can be stopped; what is left stays untouched', async ({ page }) => {
  await openScan(page);
  for (const name of ['alt.iso', 'archiv.zip', 'setup-beispiel.exe', 'Steuer.pdf']) {
    await pick(page, 'Größte Dateien', name);
    await page.getByRole('button', { name: 'Zum Korb' }).click();
  }
  await page.getByTestId('basket').getByRole('button', { name: 'Alle löschen …' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'In den Papierkorb' }).click();
  await expect(dialog.getByText('Löschen läuft …').first()).toBeVisible();
  await dialog.getByRole('button', { name: 'Stoppen' }).click();
  const report = page.getByTestId('delete-report');
  await expect(report).toContainText('abgebrochen');
  await expect(report).toContainText('Abgebrochen');
});

test('reveal and copy path use the native path of the entry', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openScan(page);
  await pick(page, 'Größte Dateien', 'daten.pak');
  await page.getByRole('button', { name: 'Im Explorer zeigen' }).click();
  expect(
    await page.evaluate(() => (globalThis as { __tmDiskRevealed?: string[] }).__tmDiskRevealed),
  ).toEqual(['C:\\Programme\\Spiel\\daten.pak']);
  await page.getByRole('button', { name: 'Pfad kopieren' }).click();
  await expect(page.getByText('Pfad kopiert.')).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    'C:\\Programme\\Spiel\\daten.pak',
  );
});

test('duplicates: found by content, one copy always stays, the user fills the basket', async ({
  page,
}) => {
  await openScan(page);
  await page.getByRole('button', { name: 'Doppelte Dateien' }).click();
  await page.getByRole('button', { name: 'Doppelte Dateien suchen' }).click();
  const box = page.getByTestId('duplicates');
  await expect(box).toContainText('2 gleiche Dateien');
  const first = box.getByRole('checkbox').nth(0);
  const second = box.getByRole('checkbox').nth(1);
  await first.check();
  await expect(second).toBeDisabled();
  await expect(box).toContainText('Mindestens eine Datei bleibt');
  await expect(page.getByTestId('basket')).toContainText('Urlaub-2024');
  await first.uncheck();
  await expect(second).toBeEnabled();
});

test('empty folders are listed', async ({ page }) => {
  await openScan(page);
  await page.getByRole('button', { name: 'Leere Ordner' }).click();
  await expect(page.getByRole('table', { name: 'Schnellfilter' })).toContainText('Leer');
});

test('"Im Scan ansehen" in the tidy tab starts a scan of that folder', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2025-06-15T00:00:00Z'));
  await asDesktop(page);
  await enableDisk(page);
  await page.goto('/disk');
  await openTab(page, 'Aufräumen', 'Bereich');
  await expect(page).toHaveURL(/tab=tidy/);
  await page.getByTestId('page').getByRole('button', { name: 'Suchen', exact: true }).click();
  await page.getByRole('button', { name: 'Im Scan ansehen: Alte Downloads' }).click();
  await expect(
    page.getByRole('heading', { name: /Scan von C:\\Nutzer\\Beispiel\\Downloads/ }),
  ).toBeVisible();
  await expect(page.getByTestId('treemap')).toBeVisible();
});

test('tab System shows CPU, memory, battery, graphics, network and the biggest programs', async ({
  page,
}) => {
  await asDesktop(page);
  await enableDisk(page);
  await page.goto('/disk');
  await openTab(page, 'System', 'Bereich');
  await expect(page).toHaveURL(/tab=system/);
  const info = page.getByTestId('system-info');
  await expect(info).toContainText('Beispiel-Prozessor 3000');
  await expect(info).toContainText('8 Kerne, 16 Threads');
  await expect(page.getByTestId('tile-ram')).toContainText('9,5 GB von 16,0 GB belegt (59 %)');
  await expect(page.getByTestId('tile-battery')).toContainText('64 %, wird geladen');
  await expect(page.getByTestId('tile-cpu')).toBeVisible();
  await expect(page.getByTestId('tile-net')).toContainText('↓');
  // The graphics card is listed with memory and driver; the basic render driver never is.
  await expect(info).toContainText('Beispiel-Grafik 4000');
  await expect(info).toContainText('12,0 GB Grafikspeicher');
  await expect(info).toContainText('Treiber 31.0.15.5123');
  await expect(info).not.toContainText('Basic Render');
  // Network: Wi-Fi with name and signal, one main IPv6, the rest behind a button, virtual muted.
  await expect(info).toContainText('Beispiel-WLAN');
  await expect(info).toContainText('Signal stark (78 %)');
  await expect(info).toContainText('192.168.1.20');
  await expect(info).toContainText('2001:db8::20');
  await expect(info).not.toContainText('2001:db8::abcd');
  await page.getByRole('button', { name: 'Alle Adressen anzeigen' }).click();
  await expect(info).toContainText('2001:db8::abcd');
  await expect(info.locator('[data-kind="virtual"]')).toContainText('vEthernet (WSL)');
  await expect(info).toContainText('Beispiel Mainboard B650');
  await expect(info).toContainText('2 × 8,0 GB DDR5 · 6000 MHz');
  await expect(info).toContainText('2560 × 1440, 144 Hz (Hauptbildschirm)');
  await expect(info).toContainText('3 Tagen, 5 Std');
  const procs = page.getByTestId('system-processes');
  await expect(procs.getByRole('row').nth(1)).toContainText('browser.exe');
  await expect(procs.getByRole('row').nth(1)).toContainText('14 Prozesse');
  await expect(procs.getByRole('row').nth(1)).toContainText('4,2 %');
  // The explanation is on demand: a "?" beside the heading.
  await expect(page.getByText('Nur zur Ansicht')).toBeHidden();
  await page
    .getByRole('button', { name: 'Hilfe: Programme mit dem größten Speicherverbrauch' })
    .click();
  await expect(page.getByText('Nur zur Ansicht')).toBeVisible();
  await page.getByRole('button', { name: 'Im Task-Manager öffnen' }).click();
  expect(
    await page.evaluate(
      () => (globalThis as { __tmTaskManagerOpened?: number }).__tmTaskManagerOpened,
    ),
  ).toBeGreaterThan(0);
  await animationsDone(page);
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
});

test('D1: the overview row says the state in words and opens its tab', async ({ page }) => {
  await asDesktop(page);
  await enableDisk(page);
  await page.goto('/disk');
  const glance = page.getByRole('region', { name: 'Auf einen Blick' });
  // The nearly full system drive: a word and an icon, never colour alone.
  const storage = glance.locator('[data-glance="storage"]');
  await expect(storage).toContainText('Speicher');
  await expect(storage).toContainText('Fast voll');
  await expect(storage).toHaveAttribute('aria-current', 'true');
  await expect(glance.locator('[data-glance="autostart"]')).toContainText('3 Programme');
  await expect(glance.locator('[data-glance="tidy"]')).toContainText('Noch nicht nachgesehen');
  await expect(glance.locator('[data-glance="battery"]')).toContainText('Lädt');
  // No paragraph on top: the explanation waits behind the "?", the privacy line stands once.
  await expect(page.getByText('Scanne ein Laufwerk und sieh')).toBeHidden();
  await page.getByRole('button', { name: 'Hilfe: Laufwerke' }).click();
  await expect(page.getByText('Scanne ein Laufwerk und sieh')).toBeVisible();
  await expect(page.getByText('Alles bleibt auf diesem PC')).toHaveCount(1);

  // Autostart lands on "Optimieren" with the autostart list open.
  await glance.locator('[data-glance="autostart"]').click();
  await expect(page).toHaveURL(/\/disk\?tab=optimize$/);
  await expect(page.getByRole('list', { name: 'Für dein Konto' })).toBeVisible();
  await expect(glance.locator('[data-glance="autostart"]')).toHaveAttribute('aria-current', 'true');
  await glance.locator('[data-glance="battery"]').click();
  await expect(page).toHaveURL(/tab=system/);
  await expect(page.getByTestId('tile-battery')).toBeVisible();
  await glance.locator('[data-glance="tidy"]').click();
  await expect(page).toHaveURL(/tab=tidy/);
  await page.getByTestId('page').getByRole('button', { name: 'Suchen', exact: true }).click();
  await expect(glance.locator('[data-glance="tidy"]')).toContainText('können weg');
});

test('D1: quick tiles open the place in Windows', async ({ page }) => {
  await asDesktop(page);
  await enableDisk(page);
  await page.goto('/disk');
  const places = page.getByRole('list', { name: 'In Windows öffnen' });
  await expect(places.getByRole('button')).toHaveText([
    /Papierkorb\s*1,1 GB/,
    'Autostart',
    'Speicher',
    'Task-Manager',
  ]);
  await places.getByRole('button', { name: /Papierkorb/ }).click();
  await places.getByRole('button', { name: 'Autostart' }).click();
  expect(
    await page.evaluate(() => (globalThis as { __tmCareTools?: string[] }).__tmCareTools),
  ).toEqual(['recycleBin', 'startupApps']);
  await places.getByRole('button', { name: 'Task-Manager' }).click();
  expect(
    await page.evaluate(
      () => (globalThis as { __tmTaskManagerOpened?: number }).__tmTaskManagerOpened,
    ),
  ).toBeGreaterThan(0);
});

test('D1: "Dieser Computer" is icon tiles; "Alles kopieren" copies them as text', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await asDesktop(page);
  await enableDisk(page);
  await page.goto('/disk?tab=system');
  const info = page.getByTestId('system-info');
  for (const id of ['cpu', 'memory', 'board', 'display', 'audio', 'os'])
    await expect(info.locator(`[data-spec="${id}"]`)).toBeVisible();
  await expect(info.locator('[data-spec="board"]')).toContainText('Beispiel Mainboard B650');
  await page.getByRole('button', { name: 'Alles kopieren' }).click();
  await expect(page.getByText('Kopiert.')).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain('Prozessor: Beispiel-Prozessor 3000');
  expect(text).toContain('Mainboard: Beispiel Mainboard B650');
});

test('drive cards and system tiles pass axe in the dark theme too', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await asDesktop(page);
  await enableDisk(page);
  await page.goto('/disk');
  await expect(page.getByRole('list', { name: 'Laufwerke' }).getByRole('listitem')).toHaveCount(3);
  await audit(page, 'drives (dark)');
  await page.goto('/disk?tab=system');
  await expect(page.getByTestId('system-info')).toBeVisible();
  await audit(page, 'system (dark)');
});

test('public IP is only asked for on a click and only shows the answer', async ({ page }) => {
  let asked = 0;
  await page.route('https://api.ipify.org/**', async (route) => {
    asked++;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: { 'access-control-allow-origin': '*' },
      body: JSON.stringify({ ip: '203.0.113.7' }),
    });
  });
  await asDesktop(page);
  await enableDisk(page);
  await page.goto('/disk?tab=system');
  await expect(page.getByTestId('system-info')).toBeVisible();
  await expect(page.getByText('Fragt den Dienst api.ipify.org')).toBeVisible();
  expect(asked).toBe(0);
  await page.getByRole('button', { name: 'Öffentliche IP abfragen' }).click();
  await expect(page.getByTestId('public-ip')).toHaveText('203.0.113.7');
  expect(asked).toBe(1);
});

/** Opens the tab "Aufräumen" of the fake PC and runs the search. */
async function openTidy(page: Page) {
  await page.clock.setFixedTime(new Date('2025-06-15T00:00:00Z'));
  await asDesktop(page);
  await enableDisk(page);
  await page.goto('/disk?tab=tidy');
  await page.getByTestId('page').getByRole('button', { name: 'Suchen', exact: true }).click();
  await expect(page.getByText(/^3 Vorschläge · zusammen/)).toBeVisible();
}

test('tidy tab: nothing is searched until asked, then suggestions with sizes', async ({ page }) => {
  await asDesktop(page);
  await enableDisk(page);
  await page.goto('/disk?tab=tidy');
  await expect(page.getByRole('list', { name: 'Vorschläge' })).toHaveCount(0);
  // The recycle bin is listed with its size; emptying it stays with Windows.
  const windows = page.getByRole('region', { name: 'Macht Windows selbst' });
  await expect(windows.getByText('Papierkorb', { exact: true })).toBeVisible();
  await expect(windows).toContainText('1,1 GB');
  await page.getByTestId('page').getByRole('button', { name: 'Suchen', exact: true }).click();
  const list = page.getByRole('list', { name: 'Vorschläge' });
  await expect(list.getByRole('heading', { name: 'Temporäre Dateien' })).toBeVisible();
  await expect(
    list.getByRole('heading', { name: 'Browser-Zwischenspeicher (Chrome)' }),
  ).toBeVisible();
  await expect(list.getByRole('heading', { name: 'Alte Downloads' })).toBeVisible();
  // Temp: the file from today is not suggested (a program may still need it).
  await expect(list).toContainText('alt.tmp');
  await expect(list).not.toContainText('heute.tmp');
  // A running browser is named.
  await expect(list).toContainText('Chrome läuft gerade');
  // The young download is not listed.
  await expect(list).not.toContainText('rechnung.pdf');
});

test('tidy tab: the user’s own downloads start unticked and need a choice', async ({ page }) => {
  await openTidy(page);
  const clean = page.getByRole('button', { name: 'Aufräumen: Alte Downloads' });
  await expect(clean).toBeDisabled();
  await page.getByRole('checkbox', { name: 'urlaub.zip auswählen' }).check();
  await expect(clean).toBeEnabled();
  // Caches and temp files are ticked from the start.
  await expect(page.getByRole('button', { name: 'Aufräumen: Temporäre Dateien' })).toBeEnabled();
  await page.getByText('Vorschau · 3 Einträge').click();
  await expect(page.getByRole('checkbox', { name: 'alt.tmp auswählen' })).toBeChecked();
});

test('tidy tab: cleaning goes through the delete dialog, then the suggestion is gone and the history has it', async ({
  page,
}) => {
  await openTidy(page);
  // One entry stays: untick it.
  await page.getByText('Vorschau · 3 Einträge').click();
  await page.getByRole('checkbox', { name: 'protokoll.log auswählen' }).uncheck();
  await page.getByRole('button', { name: 'Aufräumen: Temporäre Dateien' }).click();
  const dialog = page.getByRole('dialog');
  // The same dialog as in the scan: recycle bin preselected, the entries listed.
  await expect(dialog.getByRole('radio', { name: /In den Papierkorb verschieben/ })).toBeChecked();
  await expect(dialog).toContainText('installer-reste');
  await expect(dialog).not.toContainText('protokoll.log');
  await dialog.getByRole('button', { name: 'In den Papierkorb' }).click();
  await expect(page.getByTestId('delete-report')).toContainText('Papierkorb');
  await dialog.getByRole('button', { name: 'Schließen' }).first().click();
  // What was left stays suggested, the rest is gone.
  const list = page.getByRole('list', { name: 'Vorschläge' });
  await expect(list).toContainText('protokoll.log');
  await expect(list).not.toContainText('installer-reste');
  await expect(list).not.toContainText('alt.tmp');
  // The history names the category and the size, never a file.
  await openTab(page, 'Verlauf', 'Bereich');
  const history = page.getByRole('list', { name: 'Verlauf' });
  await expect(history).toContainText('Temporäre Dateien: 2,2 GB in den Papierkorb · 2 Dateien');
  await expect(history).not.toContainText('alt.tmp');
  await history.getByRole('button', { name: /^Papierkorb öffnen/ }).click();
  expect(
    await page.evaluate(() => (globalThis as { __tmCareTools?: string[] }).__tmCareTools),
  ).toEqual(['recycleBin']);
  // The result of the search survives the change of tab.
  await openTab(page, 'Aufräumen', 'Bereich');
  await expect(page.getByRole('list', { name: 'Vorschläge' })).toContainText('protokoll.log');
});

test('history tab is empty before anything was changed', async ({ page }) => {
  await asDesktop(page);
  await enableDisk(page);
  await page.goto('/disk?tab=history');
  await expect(page.getByText('Im Verlauf steht noch nichts.')).toBeVisible();
});

test('tidy and history tabs have no accessibility violations', async ({ page }) => {
  await openTidy(page);
  await page.getByText('Vorschau · 3 Einträge').click();
  await animationsDone(page);
  const tidy = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(tidy.violations).toEqual([]);
  await openTab(page, 'Verlauf', 'Bereich');
  await expect(page.getByText('Im Verlauf steht noch nichts.')).toBeVisible();
  await animationsDone(page);
  const history = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(history.violations).toEqual([]);
});

test('the almost full system drive offers the tidy tab; TRIM is a quiet fact in the details', async ({
  page,
}) => {
  await asDesktop(page);
  await enableDisk(page);
  await page.addInitScript(() => {
    (globalThis as { __tmCareTrimOff?: boolean }).__tmCareTrimOff = true;
  });
  await page.goto('/disk');
  // No drive of the fake PC reports problems: there is no extra block.
  await expect(page.getByRole('heading', { name: 'Laufwerkszustand' })).toHaveCount(0);
  const cards = page.getByRole('list', { name: 'Laufwerke' }).getByRole('listitem');
  const system = cards.filter({ hasText: 'Systemlaufwerk' });
  // TRIM: only on the built-in SSD, folded under "Details", with no button.
  await system.getByText('Details').click();
  await expect(system).toContainText('TRIM');
  await expect(system).toContainText('In Windows ausgeschaltet. Einschalten geht nur in Windows');
  await expect(cards.filter({ hasText: 'Daten' }).getByText('TRIM')).toHaveCount(0);
  // "Fast voll – Aufräumen empfohlen." has its step on the card; the data drive has none.
  await expect(page.getByRole('button', { name: 'Aufräumen öffnen' })).toHaveCount(1);
  await system.getByRole('button', { name: 'Aufräumen öffnen' }).click();
  await expect(page).toHaveURL(/tab=tidy/);
});

test('a built-in drive that reports problems is named above the cards, calmly and without a button', async ({
  page,
}) => {
  await asDesktop(page);
  await enableDisk(page);
  await page.addInitScript(() => {
    (globalThis as { __tmDiskTroubled?: string }).__tmDiskTroubled = 'D:\\';
  });
  await page.goto('/disk');
  const block = page.getByRole('region', { name: 'Laufwerkszustand' });
  await expect(block.getByRole('listitem')).toHaveCount(1);
  await expect(block).toContainText(
    'D:\\ (Daten) meldet Probleme. Am besten sicherst du bald die Daten darauf.',
  );
  await expect(block.getByRole('button')).toHaveCount(0);
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(results.violations).toEqual([]);
});

test('the old /system path leads to the System tab', async ({ page }) => {
  await asDesktop(page);
  await enableDisk(page);
  await page.goto('/system');
  await expect(page).toHaveURL(/\/disk\?tab=system/);
  await expect(page.getByTestId('system-info')).toBeVisible();
});

test('browser and Android: Dieser PC does not exist', async ({ page }) => {
  await page.goto('/library');
  await expect(page.locator('main h1')).toBeVisible();
  // Since QA 7 the library lists PC-only modules for the browser and Android too, but only as a note
  // ("Nur am PC", no switch): the module itself never exists here.
  const pcItem = page.getByRole('listitem').filter({ hasText: 'Dieser PC' });
  await expect(pcItem).toContainText('Nur am PC');
  await expect(page.getByRole('switch', { name: 'Dieser PC einschalten' })).toHaveCount(0);
});

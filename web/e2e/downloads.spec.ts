import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { enable as enableExchange, fake, fakeCalls, fakeGet } from './exchangeHelpers';

/**
 * Downloads module against the invented jobs of `core/platform/fakeDownloads.ts` (E2E builds only):
 * no network, no files. The fake records calls on `__tmDownloadCalls`.
 */

async function enable(page: Page, ids: string[]) {
  await page.addInitScript(() => localStorage.setItem('__tmPlatformKind', 'desktop'));
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await page.evaluate(
    (modules) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction('_modules', 'readwrite');
          for (const id of modules)
            tx.objectStore('_modules').put({
              id,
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
    ids,
  );
}

/** What the UI asked the manager to do (the automatic speed-limit call is left out). */
const calls = (page: Page) =>
  page.evaluate(() =>
    ((window as unknown as { __tmDownloadCalls?: string[] }).__tmDownloadCalls ?? []).filter(
      (c) => !c.startsWith('limit:'),
    ),
  );

async function audit(page: Page, label: string) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(
    results.violations.map((v) => `${v.id}: ${v.help}`),
    label,
  ).toEqual([]);
}

/** All download tiles of the Eingang: the „Kommt an“ list first, then „Angekommen“. */
const tiles = (page: Page) =>
  page.locator(':is([data-testid="downloads-coming"], [data-testid="downloads-arrived"]) > li');
const tile = (page: Page, name: string) => tiles(page).filter({ hasText: name });

/** The head's ⋯ → „Adresse einfügen …“ (the add dialog). */
async function openAddDialog(page: Page) {
  await page.getByRole('button', { name: 'Weitere Aktionen' }).first().click();
  await page.getByRole('menuitem', { name: 'Adresse einfügen …' }).click();
}

test.beforeEach(async ({ page }) => {
  await enable(page, ['downloads', 'browser']);
  await page.goto('/downloads');
  await expect(tiles(page)).toHaveCount(3);
});

test('list shows progress and state in words; the page is accessible', async ({ page }) => {
  await expect(tile(page, 'beispiel-linux-12.iso')).toContainText('Lädt');
  await expect(tile(page, 'handbuch.pdf')).toContainText('Angekommen');
  await expect(tile(page, 'daten.zip')).toContainText('Pausiert');
  await expect(page.getByText('Nemo öffnet oder startet sie nie von selbst.')).toBeVisible();
  await audit(page, 'downloads page');
});

test('no filled action on the page; adding lives in the head ⋯ (U11)', async ({ page }) => {
  const primaries = await page
    .locator('main button')
    .evaluateAll((els) => els.filter((e) => /primary/.test(e.className)).map((e) => e.textContent));
  expect(primaries).toEqual([]);
  await expect(page.locator('[data-page-action]:visible')).toHaveCount(0);
});

test('checksum and full path are in the detail, not on the tile (U29)', async ({ page }) => {
  const done = tile(page, 'handbuch.pdf');
  await expect(done).toContainText('handbuch.pdf');
  await expect(done).not.toContainText('SHA-256');
  await expect(done).not.toContainText('C:\\Beispiel');
  await expect(page.getByTestId('downloads-detail')).toHaveCount(0);
});

test('the detail of a tile shows checksum and full path, is accessible and closes', async ({
  page,
}) => {
  const done = tile(page, 'handbuch.pdf');
  await done.getByRole('button', { name: 'handbuch.pdf', exact: true }).click();
  // A side panel on a wide window, a dialog on the phone: the content is the same.
  const detail = page.getByTestId('downloads-detail');
  await expect(detail).toBeVisible();
  await expect(detail).toContainText('SHA-256');
  await expect(detail).toContainText('C:\\Beispiel\\Downloads\\handbuch.pdf');
  await audit(page, 'download detail');
  const dialog = page.getByRole('dialog', { name: 'handbuch.pdf' });
  if (await dialog.isVisible()) await page.keyboard.press('Escape');
  else await done.getByRole('button', { name: 'handbuch.pdf', exact: true }).click();
  await expect(detail).toHaveCount(0);
});

test('the head counts what runs, tiles name their host and split into coming and arrived, the folder entry reveals the last job', async ({
  page,
}) => {
  // What runs is the head's figure (Identity 4.0: no band under the head).
  await expect(page.getByTestId('downloads-running')).toHaveText(/1\s*läuft/);
  await expect(page.getByRole('heading', { name: 'Kommt an' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Angekommen' })).toBeVisible();
  const coming = page.getByTestId('downloads-coming').getByRole('listitem');
  const arrived = page.getByTestId('downloads-arrived').getByRole('listitem');
  await expect(coming).toHaveCount(2);
  await expect(arrived).toHaveCount(1);
  await expect(arrived.first()).toContainText('handbuch.pdf');
  await expect(arrived.first().getByTestId('tile-source')).toContainText(/\w+\.\w+/);
  await expect(tile(page, 'beispiel-linux-12.iso').getByTestId('tile-source')).toBeVisible();
  // Only one source here: no source filter.
  await expect(page.getByRole('button', { name: 'Vom Handy', exact: true })).toHaveCount(0);
  // QA 7 (HD3): the target folder is an entry of the head's ⋯, no second text button.
  await page.getByRole('button', { name: 'Weitere Aktionen' }).first().click();
  await page.getByRole('menuitem', { name: 'Zielordner zeigen' }).click();
  expect(await calls(page)).toEqual(['reveal:3']);
});

test('pause, resume and remove call the manager; deleting the file asks first', async ({
  page,
}) => {
  await tile(page, 'beispiel-linux-12.iso').getByRole('button', { name: 'Pausieren' }).click();
  await tile(page, 'daten.zip').getByRole('button', { name: 'Fortsetzen' }).click();
  await tile(page, 'handbuch.pdf').getByRole('button', { name: 'Im Ordner zeigen' }).click();
  expect(await calls(page)).toEqual(['pause:1', 'resume:3', 'reveal:2']);

  await tile(page, 'handbuch.pdf').getByRole('button', { name: 'Mehr: handbuch.pdf' }).click();
  await page.getByRole('menuitem', { name: /Mit Datei löschen/ }).click();
  await expect(page.getByRole('dialog', { name: 'Datei löschen?' })).toContainText('handbuch.pdf');
  expect(await calls(page)).not.toContain('remove:2:data');
  await page.getByRole('button', { name: 'Löschen', exact: true }).click();
  await expect(tiles(page)).toHaveCount(2);
  expect(await calls(page)).toContain('remove:2:data');
});

test('adding needs a click, warns about HTTP and explains a wrong address', async ({ page }) => {
  await openAddDialog(page);
  const dialog = page.getByRole('dialog', { name: 'Download eintragen' });
  await dialog
    .getByLabel('Adresse (http:// oder https://)')
    .fill('http://mirror.example.org/a.iso');
  await expect(dialog.getByText('Diese Adresse ist nicht verschlüsselt (HTTP).')).toBeVisible();
  await audit(page, 'add dialog');
  await dialog.getByLabel('Adresse (http:// oder https://)').fill('ftp://mirror.example.org/a.iso');
  await dialog.getByRole('button', { name: 'Herunterladen' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Nur Adressen mit http:// oder https://');
  await dialog
    .getByLabel('Adresse (http:// oder https://)')
    .fill('https://mirror.example.org/neu.iso');
  await dialog.getByLabel(/Prüfsumme \(optional/).fill('ab'.repeat(32));
  await dialog.getByRole('button', { name: 'Herunterladen' }).click();
  await expect(tiles(page)).toHaveCount(4);
  expect(
    (await calls(page)).some((c) => c.startsWith(`add:https://mirror.example.org/neu.iso:`)),
  ).toBe(true);
});

test('checksum of a finished file can be compared later', async ({ page }) => {
  const row = tile(page, 'handbuch.pdf');
  await row.getByRole('button', { name: 'Mehr: handbuch.pdf' }).click();
  await page.getByRole('menuitem', { name: 'Prüfsumme vergleichen' }).click();
  await page.getByLabel('Prüfsumme (SHA-256 oder SHA-512)').fill('ab'.repeat(32));
  await page.getByRole('button', { name: 'Vergleichen' }).click();
  await expect(row).toContainText(/Prüfsumme stimmt(?! nicht)/);
});

async function offerFromBrowser(page: Page) {
  await page.goto('/browser');
  const address = page.getByLabel('Adresse oder Suchbegriff');
  await address.fill('https://example.org/download-test');
  await address.press('Enter');
  await expect(
    page.getByText('example.org bietet „beispiel-datei.zip“ zum Download an.'),
  ).toBeVisible();
  // The offer alone starts nothing.
  expect(await calls(page)).toEqual([]);
}

test('a download offered by a web page: „Ordner wählen …“ only opens the prefilled dialog', async ({
  page,
}) => {
  await offerFromBrowser(page);
  await page.getByRole('button', { name: 'Ordner wählen …' }).click();
  const dialog = page.getByRole('dialog', { name: 'Download eintragen' });
  await expect(dialog.getByLabel('Adresse (http:// oder https://)')).toHaveValue(
    'https://example.org/files/beispiel-datei.zip',
  );
  expect((await calls(page)).some((c) => c.startsWith('add:'))).toBe(false);
});

test('a download offered by a web page: „Herunterladen“ starts it directly and says where it arrives', async ({
  page,
}) => {
  await offerFromBrowser(page);
  await page.getByRole('button', { name: 'Herunterladen', exact: true }).click();
  await expect(page.getByText('„beispiel-datei.zip“ kommt in Downloads an.')).toBeVisible();
  await expect
    .poll(async () =>
      (await calls(page)).some((c) =>
        c.startsWith('add:https://example.org/files/beispiel-datei.zip:'),
      ),
    )
    .toBe(true);
  await page.getByRole('button', { name: 'Ansehen' }).click();
  await expect(page).toHaveURL(/\/downloads$/);
  await expect(tile(page, 'beispiel-datei.zip')).toBeVisible();
});

// ---- the Eingang: files received through the exchange, and the empty Eingang ----

/** In-app navigation: a full `page.goto` reloads and the fake exchange forgets its files. */
async function goInApp(page: Page, path: string) {
  await page.evaluate((to) => {
    history.pushState({}, '', to);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }, path);
}

test('a file received through the exchange shows in the Eingang with its device, open and folder', async ({
  page,
}) => {
  await enableExchange(page, 'desktop', ['downloads', 'browser']);
  await page.goto('/exchange');
  await page.getByRole('button', { name: 'Austausch einschalten' }).click();
  await expect(page.getByTestId('exchange-device')).toContainText('erreichbar');
  await fake(page, 'fileArrives', 'Urlaub-am-See.jpg', 3_000_000);
  await expect(page.getByTestId('exchange-file').filter({ hasText: 'See.jpg' })).toContainText(
    'vom Handy',
    { timeout: 10_000 },
  );
  await goInApp(page, '/downloads');
  const photo = page.getByTestId('arrival-tile').filter({ hasText: 'Urlaub-am-See.jpg' });
  await expect(photo).toBeVisible({ timeout: 10_000 });
  await expect(photo.getByTestId('tile-source')).toContainText('Pixel 7');
  await expect(photo).toContainText('Angekommen');
  await expect(photo.getByRole('button', { name: 'Öffnen: Urlaub-am-See.jpg' })).toBeVisible();
  // The address goes to the phone only from a web download's ⋯, never as an icon on its tile.
  await expect(
    page
      .getByTestId('download-tile')
      .first()
      .getByRole('button', { name: /^Adresse an/ }),
  ).toHaveCount(0);
  // Two sources now: the source filter appears.
  await expect(page.getByRole('button', { name: 'Vom Handy', exact: true })).toBeVisible();
  await photo.getByRole('button', { name: 'Im Ordner zeigen: Urlaub-am-See.jpg' }).click();
  const token = await fakeGet(page, 'last');
  await expect.poll(async () => (await fakeCalls(page)).reveal).toEqual([token]);

  // A program is only ever shown in its folder, never opened from here.
  await fake(page, 'fileArrives', 'setup.exe', 40_000);
  const exe = page.getByTestId('arrival-tile').filter({ hasText: 'setup.exe' });
  await expect(exe).toBeVisible({ timeout: 10_000 });
  await expect(exe.getByRole('button', { name: /^Öffnen/ })).toHaveCount(0);
  await expect(exe.getByRole('button', { name: 'Im Ordner zeigen: setup.exe' })).toBeVisible();
  // A large file asks first: it waits in „Kommt an“, accepting happens on the exchange page.
  await fake(page, 'fileArrives', 'Film.mp4', 300 * 1024 * 1024);
  const film = page.getByTestId('downloads-coming').getByTestId('arrival-tile');
  await expect(film.filter({ hasText: 'Film.mp4' })).toContainText('Wartet aufs Annehmen', {
    timeout: 10_000,
  });
  await audit(page, 'eingang with arrivals');
  await film
    .filter({ hasText: 'Film.mp4' })
    .getByRole('button', { name: /^Annehmen/ })
    .click();
  await expect(page).toHaveURL(/\/exchange$/);
});

test('the empty Eingang shows the three ways and is accessible', async ({ page }) => {
  for (let left = 3; left > 0; left--) {
    await expect(tiles(page)).toHaveCount(left);
    await tiles(page)
      .first()
      .getByRole('button', { name: /^Mehr: / })
      .click();
    await page.getByRole('menuitem', { name: 'Aus der Liste entfernen' }).click();
  }
  await expect(tiles(page)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Hier kommt an, was du lädst' })).toBeVisible();
  for (const way of ['way-browser', 'way-phone', 'way-torrent']) {
    const item = page.getByTestId(way);
    await expect(item).toBeVisible();
    // its help on demand (P8)
    await expect(item.getByRole('button', { name: /^Hilfe: / })).toHaveCount(1);
  }
  await expect(page.getByRole('button', { name: 'Adresse einfügen …' })).toBeVisible();
  await audit(page, 'empty Eingang');
  // the BitTorrent way leads to the real switch below instead of repeating it
  await page.getByRole('button', { name: 'Zum Schalter' }).click();
  await expect(page.getByRole('switch', { name: 'BitTorrent auf diesem PC' })).toBeFocused();
});

// ---- BitTorrent part (fake engine: made-up torrents, no peers, no network) ----

const torrentCalls = (page: Page) =>
  page.evaluate(
    () => (window as unknown as { __tmTorrentCalls?: string[] }).__tmTorrentCalls ?? [],
  );

const torrentSwitch = (page: Page) =>
  page.getByRole('switch', { name: 'BitTorrent auf diesem PC' });

const turnOnTorrent = async (page: Page) => {
  await torrentSwitch(page).click();
  // The one-time notice comes first; nothing starts before it is confirmed.
  const notice = page.getByRole('dialog', { name: 'BitTorrent: bitte kurz lesen' });
  await expect(notice).toContainText('Linux-Distributionen');
  expect(await torrentCalls(page)).toEqual([]);
  await notice.getByRole('button', { name: 'Verstanden' }).click();
};

test('BitTorrent is off by default; switching it on shows the notice once, then the engine starts', async ({
  page,
}) => {
  await expect(torrentSwitch(page)).not.toBeChecked();
  await expect(page.getByTestId('torrent-status')).toContainText('Aus');
  expect(await torrentCalls(page)).toEqual([]);
  await audit(page, 'torrent off');
  await turnOnTorrent(page);
  await expect(page.getByRole('list', { name: 'BitTorrent' }).getByRole('listitem')).toHaveCount(3);
  expect((await torrentCalls(page))[0]).toMatch(/^configure:true:false:0:0:1:0$/);
  // Off again and on again: the notice does not come back.
  await torrentSwitch(page).click();
  await expect(torrentSwitch(page)).not.toBeChecked();
  await expect(page.getByTestId('torrent-status')).toContainText('Aus');
  await torrentSwitch(page).click();
  await expect(page.getByRole('dialog', { name: 'BitTorrent: bitte kurz lesen' })).toHaveCount(0);
  await expect(page.getByRole('list', { name: 'BitTorrent' })).toBeVisible();
});

test('torrent rows say state, speed and ratio in words and can pause, resume and be removed', async ({
  page,
}) => {
  await turnOnTorrent(page);
  const rows = page.getByRole('list', { name: 'BitTorrent' }).getByRole('listitem');
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0)).toContainText('Teilt');
  await expect(rows.nth(0)).toContainText('Verhältnis 0.60');
  await expect(rows.nth(1)).toContainText('Lädt');
  await expect(rows.nth(1)).toContainText('7 Verbindungen');
  await expect(rows.nth(2)).toContainText('Pausiert');
  await audit(page, 'torrent list');

  await rows.nth(1).getByRole('button', { name: 'Pausieren' }).click();
  await rows.nth(2).getByRole('button', { name: 'Fortsetzen' }).click();
  const calls = await torrentCalls(page);
  expect(calls).toContain('pause:2');
  expect(calls).toContain('resume:3');

  await rows
    .nth(0)
    .getByRole('button', { name: /^Mehr: / })
    .click();
  await page.getByRole('menuitem', { name: 'Aus der Liste entfernen' }).click();
  await expect(rows).toHaveCount(2);
  expect(await torrentCalls(page)).toContain('remove:1:keep');

  await rows
    .nth(0)
    .getByRole('button', { name: /^Mehr: / })
    .click();
  await page.getByRole('menuitem', { name: /Mit Dateien löschen/ }).click();
  await expect(page.getByRole('dialog', { name: 'Dateien löschen?' })).toContainText(
    'freie-musik-sammlung',
  );
  expect(await torrentCalls(page)).not.toContain('remove:2:data');
  await page.getByRole('button', { name: 'Löschen', exact: true }).click();
  expect(await torrentCalls(page)).toContain('remove:2:data');
});

test('adding a torrent: magnet link → file list → choose files and folder → add', async ({
  page,
}) => {
  await turnOnTorrent(page);
  await page.getByRole('button', { name: 'Torrent eintragen' }).click();
  const dialog = page.getByRole('dialog', { name: 'Torrent eintragen' });
  await dialog.getByLabel('Magnet-Link').fill('https://example.org/not-a-magnet');
  await dialog.getByRole('button', { name: 'Dateien ansehen' }).click();
  await expect(dialog.getByRole('alert')).toContainText('Das ist kein Magnet-Link.');
  await dialog.getByLabel('Magnet-Link').fill('magnet:?xt=urn:btih:' + 'a'.repeat(40));
  await dialog.getByRole('button', { name: 'Dateien ansehen' }).click();
  await expect(dialog.getByRole('heading', { name: 'beispiel-linux-12' })).toBeVisible();
  await audit(page, 'torrent files');
  await dialog.getByRole('button', { name: 'Keine' }).click();
  await expect(dialog.getByText('Wähle mindestens eine Datei.')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Herunterladen' })).toBeDisabled();
  await dialog.getByLabel(/beispiel-linux-12\.iso/).check();
  await dialog.getByRole('button', { name: 'Herunterladen' }).click();
  await expect(page.getByRole('list', { name: 'BitTorrent' }).getByRole('listitem')).toHaveCount(4);
  expect((await torrentCalls(page)).some((c) => /^add:magnet:.*:0$/.test(c))).toBe(true);
});

test('a .torrent file is chosen in the system dialog; the public IP is only asked for on a click', async ({
  page,
}) => {
  await turnOnTorrent(page);
  await page.getByRole('button', { name: 'Torrent eintragen' }).click();
  const dialog = page.getByRole('dialog', { name: 'Torrent eintragen' });
  await dialog.getByRole('button', { name: '.torrent-Datei öffnen' }).click();
  await expect(dialog.getByText(/beispiel\.torrent/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Dateien ansehen' }).click();
  await expect(dialog.getByRole('heading', { name: 'beispiel-linux-12' })).toBeVisible();
  expect(await torrentCalls(page)).toContain('preview:file');
  await dialog.getByRole('button', { name: 'Zurück' }).click();
  await dialog.getByRole('button', { name: 'Abbrechen' }).click();
  await page.getByText('Netz und Windows', { exact: true }).click();
  await expect(page.getByText('Deine öffentliche IP-Adresse')).toBeVisible();
  await expect(page.getByTestId('torrent-ip')).toHaveCount(0);
});

// ---- magnet link / .torrent file from outside (optional OS association) ----

test('a magnet link the app was started with waits for the torrent part, then pre-fills the dialog', async ({
  page,
}) => {
  const magnet = 'magnet:?xt=urn:btih:' + 'b'.repeat(40);
  await page.evaluate((m) => localStorage.setItem('__tmLaunchPending', m), magnet);
  await page.reload();
  await expect(
    page.getByRole('status').filter({ hasText: 'Ein Magnet-Link wartet' }),
  ).toBeVisible();
  // Nothing was added or started by itself.
  expect(await torrentCalls(page)).toEqual([]);
  await turnOnTorrent(page);
  const dialog = page.getByRole('dialog', { name: 'Torrent eintragen' });
  await expect(dialog.getByLabel('Magnet-Link')).toHaveValue(magnet);
  await audit(page, 'prefilled dialog');
  expect((await torrentCalls(page)).some((c) => c.startsWith('add:'))).toBe(false);
});

test('registering with Windows is a click and can be undone', async ({ page }) => {
  await turnOnTorrent(page);
  const calls = () =>
    page.evaluate(
      () => (window as unknown as { __tmBrowserCalls?: string[] }).__tmBrowserCalls ?? [],
    );
  await page.getByText('Netz und Windows', { exact: true }).click();
  await expect(page.getByText('Ein bestehender Standard wird nicht ersetzt')).toBeVisible();
  expect(await calls()).not.toContain('association:on');
  await page.getByRole('button', { name: 'Bei Windows eintragen' }).click();
  await expect.poll(calls).toContain('association:on');
  await page.getByRole('button', { name: 'Eintrag entfernen' }).click();
  await expect.poll(calls).toContain('association:off');
  await audit(page, 'association');
});

// ---- L1b „Zu Unterlagen …“: a copy of a file that arrived goes into the documents, after their own „Speichern“ ----

test('a finished web download goes into Unterlagen: ⋯ → prefilled dialog → Speichern; Abbrechen keeps nothing', async ({
  page,
}) => {
  const done = tile(page, 'handbuch.pdf');
  await done.getByRole('button', { name: 'Mehr: handbuch.pdf' }).click();
  await page.getByRole('menuitem', { name: 'Zu Unterlagen …' }).click();
  // the documents are off: switched on from the note, then the file goes on by itself
  const note = page
    .getByRole('status')
    .filter({ hasText: 'Dafür braucht es das Modul „Unterlagen“.' });
  await note.getByRole('button').click();
  await expect(page).toHaveURL(/\/vault\?incoming=1$/);
  let dialog = page.getByRole('dialog', { name: 'Unterlage eintragen' });
  await expect(dialog.getByLabel('Titel')).toHaveValue('handbuch');
  await expect(dialog.getByLabel('Kategorie')).toHaveValue('other');
  await expect(dialog).toContainText('handbuch.pdf');
  await audit(page, 'prefilled document dialog');
  // „Abbrechen“ drops the file: nothing is stored, the address forgets the hand-over
  await dialog.getByRole('button', { name: 'Abbrechen' }).click();
  await expect(page).toHaveURL(/\/vault$/);
  await expect(page.getByText('handbuch', { exact: true })).toHaveCount(0);

  await goInApp(page, '/downloads');
  await tile(page, 'handbuch.pdf').getByRole('button', { name: 'Mehr: handbuch.pdf' }).click();
  await page.getByRole('menuitem', { name: 'Zu Unterlagen …' }).click();
  dialog = page.getByRole('dialog', { name: 'Unterlage eintragen' });
  await expect(dialog.getByLabel('Titel')).toHaveValue('handbuch');
  await dialog.getByRole('button', { name: 'Unterlage eintragen' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByText('handbuch', { exact: true }).first()).toBeVisible();
  // the entry holds the file (on this device)
  const stored = await page.evaluate(
    () =>
      new Promise<{ fileName?: string; blobs: number }>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction(['vault_document', '_blobs'], 'readonly');
          const docs = tx.objectStore('vault_document').getAll();
          const blobs = tx.objectStore('_blobs').count();
          tx.oncomplete = () => {
            const doc = (docs.result as { title: string; fileName?: string }[]).find(
              (d) => d.title === 'handbuch',
            );
            db.close();
            resolve({ fileName: doc?.fileName, blobs: blobs.result });
          };
        };
      }),
  );
  expect(stored).toEqual({ fileName: 'handbuch.pdf', blobs: 1 });
  // copied, not moved: the download stays, nothing was removed
  const all = await calls(page);
  expect(all.filter((c) => c === 'read:2')).toHaveLength(2);
  expect(all.some((c) => c.startsWith('remove:'))).toBe(false);
  await goInApp(page, '/downloads');
  await expect(tile(page, 'handbuch.pdf')).toContainText('Angekommen');
});

test('a program or a file over 10 MB offers no „Zu Unterlagen …“; the detail says why', async ({
  page,
}) => {
  for (const address of [
    'https://fertig.example.org/setup.exe?mb=1',
    'https://fertig.example.org/Vortrag.mp4?mb=40',
  ]) {
    await openAddDialog(page);
    const dialog = page.getByRole('dialog', { name: 'Download eintragen' });
    await dialog.getByLabel('Adresse (http:// oder https://)').fill(address);
    await dialog.getByRole('button', { name: 'Herunterladen' }).click();
    await expect(dialog).toHaveCount(0);
  }
  for (const [name, why] of [
    ['setup.exe', 'Diese Dateiart kommt nicht in die Unterlagen.'],
    ['Vortrag.mp4', 'Zu groß für die Unterlagen'],
  ] as const) {
    const row = tile(page, name);
    await expect(row).toContainText('Angekommen');
    await row.getByRole('button', { name: `Mehr: ${name}` }).click();
    await expect(page.getByRole('menuitem', { name: 'Prüfsumme vergleichen' })).toBeVisible();
    await expect(page.getByRole('menuitem', { name: 'Zu Unterlagen …' })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await row.getByRole('button', { name, exact: true }).click();
    // beside the tiles on a wide page, a sheet on the phone
    await expect(page.getByTestId('downloads-detail').filter({ visible: true })).toContainText(why);
    await expect(page.getByRole('button', { name: 'Zu Unterlagen …' })).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
  expect((await calls(page)).some((c) => c.startsWith('read:'))).toBe(false);
});

test('a file from the phone goes into Unterlagen from the detail; it stays in the exchange folder', async ({
  page,
}) => {
  await enableExchange(page, 'desktop', ['downloads', 'browser', 'vault']);
  await page.goto('/exchange');
  await page.getByRole('button', { name: 'Austausch einschalten' }).click();
  await expect(page.getByTestId('exchange-device')).toContainText('erreichbar');
  await fake(page, 'fileArrives', 'Mietvertrag.pdf', 300_000);
  await expect(
    page.getByTestId('exchange-file').filter({ hasText: 'Mietvertrag.pdf' }),
  ).toContainText('vom Handy', { timeout: 10_000 });
  await goInApp(page, '/downloads');
  const scan = page.getByTestId('arrival-tile').filter({ hasText: 'Mietvertrag.pdf' });
  await expect(scan).toContainText('Angekommen', { timeout: 10_000 });
  await scan.getByRole('button', { name: 'Mietvertrag.pdf', exact: true }).click();
  // the detail's own button (beside the tiles, or in the sheet on the phone)
  await page.getByRole('button', { name: 'Zu Unterlagen …', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Unterlage eintragen' });
  await expect(dialog.getByLabel('Titel')).toHaveValue('Mietvertrag');
  await dialog.getByRole('button', { name: 'Unterlage eintragen' }).click();
  await expect(page.getByText('Mietvertrag', { exact: true }).first()).toBeVisible();
  const token = await fakeGet(page, 'last');
  const read = await page.evaluate(
    () =>
      (window as unknown as { __exchangeFake: { calls: { read: string[] } } }).__exchangeFake.calls
        .read,
  );
  expect(read).toEqual([token]);
});

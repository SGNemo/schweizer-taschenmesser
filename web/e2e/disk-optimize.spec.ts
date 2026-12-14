import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { openTab } from './phoneTabs';

/**
 * Tab "Optimieren" of the disk module (PC optimieren, packages 1–3) against the invented PC of
 * `core/platform/fakeDisk.ts` (E2E builds only): Befund, "Seit deiner ersten Änderung", the
 * autostart list and the Windows settings that used to be the tabs "Autostart" and
 * "Windows-Einstellungen". Nothing here touches a real registry or Windows setting.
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

const BEFUND = 'Was Nemo auf diesem PC sieht';

/** The Befund's "Nachsehen" (the rows and cards of package 3 have their own). */
const befundCheck = (page: Page) =>
  page.getByRole('region', { name: BEFUND }).getByRole('button', { name: 'Nachsehen' });

async function openOptimize(page: Page, path = '/disk?tab=optimize') {
  await asDesktop(page);
  await enableDisk(page);
  await page.goto(path);
  await expect(page.getByRole('heading', { name: BEFUND })).toBeVisible();
}

/** Opens the autostart list behind its disclosure in the group "Start". */
async function openAutostart(page: Page) {
  await page.getByRole('button', { name: /Programme ansehen$/ }).click();
  await expect(page.getByRole('list', { name: 'Für dein Konto' })).toBeVisible();
}

const BALANCED = '381b4222-f694-41f0-9685-ff5bb260df2e';
const SAVER = 'a1841308-3541-4fab-bc81-f71556f20b4a';
const musikbox = 'Musikbox mit Windows starten';

/** Where the keyboard focus is: the test id of the row around it, or the tag of the element. */
const focusPlace = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement;
    return el?.closest('[data-testid]')?.getAttribute('data-testid') ?? el?.tagName ?? 'none';
  });

const tabs = (page: Page) => page.getByRole('navigation', { name: 'Bereich' });

test('the tab row has Optimieren instead of Autostart and Windows-Einstellungen', async ({
  page,
  isMobile,
}) => {
  await asDesktop(page);
  await enableDisk(page);
  await page.goto('/disk');
  const all = ['Laufwerke', 'Aufräumen', 'Optimieren', 'System', 'Verlauf'];
  const more = page.getByTestId('tabs-more');
  await expect(tabs(page)).toBeVisible();
  if (isMobile) {
    // Phone (QA 7 HD4): the views that do not fit the row are behind „Mehr ▾“, in the same order.
    await expect(tabs(page).getByRole('button')).toHaveText([...all.slice(0, 3), 'Weitere']);
    await more.click();
    for (const name of all.slice(3))
      await expect(
        page.getByRole('dialog').getByRole('button', { name, exact: true }),
      ).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  } else {
    await expect(tabs(page).getByRole('button')).toHaveText(all);
  }
  await openTab(page, 'Optimieren', 'Bereich');
  await expect(page).toHaveURL(/\/disk\?tab=optimize/);
  await expect(page.getByRole('heading', { name: BEFUND })).toBeVisible();
  for (const name of ['Alle Maßnahmen', 'Start', 'Energie', 'Ruhiger und privater'])
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  // No change yet: no comparison.
  await expect(page.getByRole('heading', { name: 'Seit deiner ersten Änderung' })).toHaveCount(0);
});

test('old links land on Optimieren at their group', async ({ page }) => {
  await openOptimize(page, '/disk?tab=startup');
  // The hash goes once the group is in view.
  await expect(page).toHaveURL(/\/disk\?tab=optimize$/);
  // The autostart list is open right away.
  await expect(page.getByRole('list', { name: 'Für dein Konto' })).toBeVisible();
  await expect(page.getByRole('button', { name: '3 Programme ansehen' })).toHaveAttribute(
    'aria-expanded',
    'true',
  );

  // A folded group opens for the link's view only; the remembered fold stays.
  await page.getByRole('button', { name: 'Ruhiger und privater einklappen' }).click();
  await page.goto('/disk?tab=tweaks');
  await expect(page).toHaveURL(/\/disk\?tab=optimize$/);
  await expect(page.getByTestId('tweak-animations')).toBeInViewport();
  // The autostart list stays closed there.
  await expect(page.getByRole('list', { name: 'Für dein Konto' })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Ruhiger und privater zeigen' })).toBeVisible();
  await expect(page.getByTestId('tweak-animations')).toBeHidden();
});

test('Befund: four findings in order, the first with the primary action', async ({ page }) => {
  await page.addInitScript(() => {
    // The fake PC runs the power saver plan on a desktop for this test.
    (globalThis as { __tmCareDisplay?: unknown }).__tmCareDisplay = { nowHz: 60, maxHz: 144 };
  });
  await openOptimize(page);
  // Play the saver plan: choose it in the power plan row.
  const plan = page.getByTestId('tweak-powerPlan');
  await plan.getByRole('combobox', { name: 'Energiesparplan wählen' }).selectOption(SAVER);
  await plan.getByRole('button', { name: 'Übernehmen: Energiesparplan' }).click();
  await expect(plan.getByText('Aktiv: Energiesparmodus')).toBeVisible();
  await befundCheck(page).click();

  const befund = page.getByRole('list', { name: BEFUND });
  await expect(befund.getByRole('listitem')).toHaveCount(4);
  await expect(befund.locator('[data-befund]')).toHaveText([
    /3 Programme starten mit Windows\./,
    /Laufwerk C ist zu 92 % voll\.Ab etwa 85 % kann eine SSD langsamer schreiben\./,
    /Dein Hauptbildschirm läuft mit 60 Hz, kann aber 144 Hz\./,
    /Aktiver Energiesparplan: Energiesparmodus\./,
  ]);
  // One primary action, on the first line; each button is described by its sentence.
  await expect(page.locator('main [data-variant="primary"]')).toHaveCount(1);
  const review = befund.getByRole('button', { name: 'Ansehen' });
  await expect(review).toHaveAttribute('data-variant', 'primary');
  await expect(review).toHaveAccessibleDescription('3 Programme starten mit Windows.');
  await expect(page.getByText(/^gelesen um \d/).first()).toBeVisible();

  // D1 opens Windows' advanced display page (a fixed tool, no address from here).
  await befund.getByRole('button', { name: 'In Windows öffnen' }).click();
  expect(
    await page.evaluate(() => (globalThis as { __tmCareTools?: string[] }).__tmCareTools),
  ).toEqual(['displayAdvanced']);
});

test('Befund: "Ansehen" opens the autostart list and moves the focus to it', async ({ page }) => {
  await openOptimize(page);
  await page.getByRole('button', { name: 'Ansehen', exact: true }).click();
  const toggle = page.getByRole('button', { name: '3 Programme ansehen' });
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(toggle).toBeFocused();
  await expect(page.getByRole('list', { name: 'Für dein Konto' })).toBeVisible();
});

test('Befund: "Aufräumen öffnen" leads to the tab Aufräumen with the focus on its heading', async ({
  page,
}) => {
  await openOptimize(page);
  await page.getByRole('button', { name: 'Aufräumen öffnen' }).click();
  await expect(page).toHaveURL(/\/disk\?tab=tidy/);
  await expect(page.getByRole('heading', { name: 'Aufräumen', exact: true })).toBeFocused();
});

test('Befund: no saver line on a laptop, fine items named, and the fold is remembered', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const g = globalThis as { __tmCareBattery?: boolean; __tmCareDisplay?: unknown };
    g.__tmCareBattery = true;
    g.__tmCareDisplay = { nowHz: 144, maxHz: 144 };
  });
  await openOptimize(page);
  const plan = page.getByTestId('tweak-powerPlan');
  await plan.getByRole('combobox').selectOption(SAVER);
  await plan.getByRole('button', { name: 'Übernehmen: Energiesparplan' }).click();
  await befundCheck(page).click();
  const befund = page.getByRole('list', { name: BEFUND });
  await expect(befund.locator('[data-befund]')).toHaveCount(2);
  await expect(befund).not.toContainText('Energiesparmodus');
  await expect(
    page.getByText('Sieht gut aus: Bildschirm mit voller Bildrate und Energiesparplan passt.'),
  ).toBeVisible();

  const fold = page.getByRole('button', { name: 'Befund einklappen' });
  await fold.click();
  await expect(page.getByRole('button', { name: 'Befund zeigen' })).toBeFocused();
  await expect(befund).toBeHidden();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Befund zeigen' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  // Device-local fold states are booleans only, never a PC value.
  const stored = await page.evaluate(
    () =>
      new Promise<unknown[]>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const req = open.result.transaction('_meta').objectStore('_meta').getAll();
          req.onsuccess = () => {
            open.result.close();
            resolve(
              (req.result as { key: string; value: unknown }[])
                .filter((r) => r.key.startsWith('disk.optimizeOpen.'))
                .map((r) => r.value),
            );
          };
        };
      }),
  );
  expect(stored.length).toBeGreaterThan(0);
  expect(stored.every((v) => typeof v === 'boolean')).toBe(true);
});

test('Befund P1: "Ausbalanciert wählen" switches the plan, the notice takes it back', async ({
  page,
}) => {
  await openOptimize(page);
  const plan = page.getByTestId('tweak-powerPlan');
  const select = plan.getByRole('combobox', { name: 'Energiesparplan wählen' });
  await select.selectOption(SAVER);
  await plan.getByRole('button', { name: 'Übernehmen: Energiesparplan' }).click();
  await befundCheck(page).click();
  await page.getByRole('button', { name: 'Ausbalanciert wählen' }).click();
  await expect(page.getByText('Energiesparplan: Ausbalanciert.', { exact: true })).toBeVisible();
  await expect(select).toHaveValue(BALANCED);
  // The line is gone: the focus lands on "Nachsehen", not on the page body.
  await expect(page.getByRole('button', { name: 'Ausbalanciert wählen' })).toHaveCount(0);
  await expect(befundCheck(page)).toBeFocused();
  await page.getByRole('button', { name: 'Rückgängig', exact: true }).click();
  await expect(plan.getByText('Aktiv: Energiesparmodus')).toBeVisible();
  await expect(select).toHaveValue(SAVER);
});

test('since: before and now from the history, hidden again when all is taken back', async ({
  page,
}) => {
  await openOptimize(page);
  await openAutostart(page);
  await page.getByRole('switch', { name: musikbox }).click();
  await expect(page.getByText('Musikbox startet nicht mehr mit Windows.')).toBeVisible();
  const plan = page.getByTestId('tweak-powerPlan');
  await plan.getByRole('combobox').selectOption(SAVER);
  await plan.getByRole('button', { name: 'Übernehmen: Energiesparplan' }).click();
  await expect(plan.getByText('Aktiv: Energiesparmodus')).toBeVisible();

  const table = page.getByRole('table', { name: 'Seit deiner ersten Änderung' });
  await expect(table).toBeVisible();
  await expect(table.getByRole('columnheader')).toHaveText(['Wert', 'Vorher', 'Jetzt']);
  await expect(table.getByRole('row', { name: /Programme beim Start/ })).toHaveText(
    'Programme beim Start32',
  );
  await expect(table.getByRole('row', { name: /Energiesparplan/ })).toHaveText(
    'EnergiesparplanAusbalanciertEnergiesparmodus',
  );
  await expect(page.getByText('ohne Administratorrechte nicht messen')).toBeVisible();

  // Starts folded on the next visit (the fake PC lives as long as the page, so: another tab and back).
  await openTab(page, 'Verlauf', 'Bereich');
  await openTab(page, 'Optimieren', 'Bereich');
  await expect(page.getByRole('button', { name: 'Vergleich zeigen' })).toBeVisible();
  await expect(table).toBeHidden();

  await page.getByRole('button', { name: 'Alle zurücksetzen' }).click();
  await page
    .getByRole('dialog', { name: 'Alle zurücksetzen?' })
    .getByRole('button', { name: 'Zurücksetzen', exact: true })
    .click();
  await expect(page.getByText('Zurückgesetzt: Energiesparplan.', { exact: true })).toBeVisible();
  // The autostart switch is still open: the comparison stays, with its row only.
  await page.getByRole('button', { name: 'Vergleich zeigen' }).click();
  await expect(table.getByRole('row', { name: /Energiesparplan/ })).toHaveCount(0);
  await openTab(page, 'Verlauf', 'Bereich');
  await page
    .getByRole('list', { name: 'Verlauf' })
    .getByRole('button', { name: 'Rückgängig: Musikbox: startet nicht mehr mit Windows' })
    .click();
  await openTab(page, 'Optimieren', 'Bereich');
  await expect(page.getByRole('heading', { name: BEFUND })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Seit deiner ersten Änderung' })).toHaveCount(0);
});

test('groups fold and remember it on this device', async ({ page }) => {
  await openOptimize(page);
  const fold = page.getByRole('button', { name: 'Ruhiger und privater einklappen' });
  await expect(fold).toHaveAttribute('aria-expanded', 'true');
  await fold.click();
  await expect(page.getByTestId('tweak-animations')).toBeHidden();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Ruhiger und privater zeigen' })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await expect(page.getByTestId('tweak-animations')).toBeHidden();
  await expect(page.getByTestId('tweak-powerPlan')).toBeVisible();
});

// ---- the autostart list (formerly the tab "Autostart") ----

test('autostart: own entries with a switch, machine-wide entries to look at', async ({ page }) => {
  await openOptimize(page);
  const row = page.getByTestId('measure-autostart');
  await expect(row).toContainText('Bringt: Schneller bereit nach dem Anmelden');
  await expect(row).toContainText('Kostet: Ausgeschaltete Programme starten erst');
  await expect(row).toContainText('Für: alle');
  await expect(page.getByRole('list', { name: 'Für dein Konto' })).toHaveCount(0);
  await openAutostart(page);
  const own = page.getByRole('list', { name: 'Für dein Konto' });
  await expect(own.getByRole('listitem')).toHaveCount(4);
  await expect(own.getByRole('switch')).toHaveCount(4);
  await expect(page.getByText('3 von 4 eingeschaltet')).toBeVisible();
  await expect(own.getByRole('switch', { name: musikbox })).toBeChecked();
  await expect(
    own.getByRole('switch', { name: 'Plauderbox mit Windows starten' }),
  ).not.toBeChecked();
  await expect(own).toContainText('Autostart-Ordner · Notizzettel.lnk');
  await expect(own).toContainText('Update · ');

  const machine = page.getByRole('list', { name: 'Für alle Konten', exact: true });
  await expect(machine.getByRole('listitem')).toHaveCount(1);
  await expect(machine).toContainText('Druckerhelfer');
  await expect(machine).toContainText('Eingeschaltet');
  await expect(machine.getByRole('switch')).toHaveCount(0);
  await page.getByRole('button', { name: 'In den Windows-Einstellungen ändern' }).click();
  expect(
    await page.evaluate(() => (globalThis as { __tmCareTools?: string[] }).__tmCareTools),
  ).toEqual(['startupApps']);
  await expect(page.getByText('schätzt Windows selbst', { exact: false })).toBeVisible();
});

test('autostart: a switch is noted in the history, taken back there, and the Befund follows', async ({
  page,
}) => {
  await openOptimize(page);
  await openAutostart(page);
  await page.getByRole('switch', { name: musikbox }).click();
  await expect(page.getByRole('switch', { name: musikbox })).not.toBeChecked();
  await expect(page.getByText('Musikbox startet nicht mehr mit Windows.')).toBeVisible();
  await expect(page.getByText('2 von 4 eingeschaltet')).toBeVisible();
  await expect(page.getByText('2 Programme starten mit Windows.')).toBeVisible();

  await openTab(page, 'Verlauf', 'Bereich');
  const history = page.getByRole('list', { name: 'Verlauf' });
  await expect(history).toContainText('Musikbox: startet nicht mehr mit Windows');
  await history
    .getByRole('button', { name: 'Rückgängig: Musikbox: startet nicht mehr mit Windows' })
    .click();
  await expect(history).toContainText('Zurückgenommen.');

  await openTab(page, 'Optimieren', 'Bereich');
  await openAutostart(page);
  await expect(page.getByRole('switch', { name: musikbox })).toBeChecked();
  await expect(page.getByText('3 von 4 eingeschaltet')).toBeVisible();
});

test('autostart: the notice takes a switch back right away', async ({ page }) => {
  await openOptimize(page);
  await openAutostart(page);
  const chat = 'Plauderbox mit Windows starten';
  await page.getByRole('switch', { name: chat }).click();
  await expect(page.getByRole('switch', { name: chat })).toBeChecked();
  await expect(page.getByText('Plauderbox startet wieder mit Windows.')).toBeVisible();
  await page.getByRole('button', { name: 'Rückgängig', exact: true }).click();
  await expect(page.getByRole('switch', { name: chat })).not.toBeChecked();
});

test('autostart: an undo is refused and settled when Windows changed the entry since', async ({
  page,
}) => {
  await openOptimize(page);
  await openAutostart(page);
  await page.getByRole('switch', { name: musikbox }).click();
  await expect(page.getByText('Musikbox startet nicht mehr mit Windows.')).toBeVisible();
  await page.evaluate(() => {
    (globalThis as { __tmCareChangedElsewhere?: boolean }).__tmCareChangedElsewhere = true;
  });
  await openTab(page, 'Verlauf', 'Bereich');
  const history = page.getByRole('list', { name: 'Verlauf' });
  await history.getByRole('button', { name: /^Rückgängig/ }).click();
  await expect(page.getByText('Das wurde inzwischen in Windows geändert.')).toBeVisible();
  await expect(history).toContainText('Inzwischen in Windows geändert.');
  await expect(history.getByRole('button', { name: /^Rückgängig/ })).toHaveCount(0);
});

// ---- the settings (formerly the tab "Windows-Einstellungen") ----

test('settings: Energie and Ruhiger with Bringt, Kostet, Für and a Microsoft source', async ({
  page,
}) => {
  await openOptimize(page);
  await expect(page.getByText('Macht den PC nicht schneller')).toBeVisible();
  await expect(page.getByText(/von Nemo geändert/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Alle zurücksetzen' })).toHaveCount(0);
  await expect(
    page.getByText('Setzt die Einstellungen auf den Stand vor deiner ersten Änderung zurück.'),
  ).toBeVisible();

  const plan = page.getByTestId('tweak-powerPlan');
  await expect(plan).toContainText('Bringt: Etwas mehr Leistung am Netzteil');
  await expect(plan).toContainText('Kostet: Mehr Leistung heißt mehr Strom und Wärme.');
  await expect(plan).toContainText('Für: alle; am Laptop mit Bedacht');
  await expect(plan.getByText('Gilt für alle Konten dieses PCs.', { exact: true })).toBeVisible();
  await expect(plan.getByRole('combobox', { name: 'Energiesparplan wählen' })).toHaveValue(
    BALANCED,
  );
  await expect(page.getByRole('group', { name: 'Energie' }).getByRole('listitem')).toHaveCount(1);

  const row = page.getByTestId('tweak-hiddenFiles');
  await expect(row).toContainText('Für: wer oft mit Dateien arbeitet');
  await expect(row.getByRole('switch', { name: 'Versteckte Dateien anzeigen' })).toHaveAttribute(
    'aria-checked',
    'false',
  );
  await expect(row.getByText('Risiko: gering.')).toBeHidden();
  await row.getByText('Mehr dazu').click();
  await expect(row.getByText('Risiko: gering. Versteckte Dateien gehören oft')).toBeVisible();
  await expect(
    row.getByText('Offene Explorer-Fenster zeigen es nach dem Aktualisieren'),
  ).toBeVisible();
  const source = row.getByRole('link', {
    name: 'Quelle: Dokumentation von Microsoft (Versteckte Dateien anzeigen, öffnet im Browser)',
  });
  await expect(source).toHaveAttribute('href', /^https:\/\/learn\.microsoft\.com\//);
  await expect(page.getByTestId('tweak-advertisingId')).toContainText(
    'Für: wer weniger teilen will',
  );
  await expect(page.getByTestId('tweak-animations')).toContainText('Für: wer es ruhiger mag');
  await expect(page.getByText(/SystemParametersInfo|SHGetSetSettings/)).toHaveCount(0);

  const unset = page.getByTestId('tweak-trackAppLaunches');
  await expect(
    unset.getByText('Hier ist nichts festgelegt; es gilt der Standard von Windows.'),
  ).toBeVisible();
  await expect(unset.getByRole('switch')).toHaveCount(0);

  await expect(page.getByText('Nötig ist das nicht.')).toBeVisible();
  await page.getByRole('button', { name: 'Computerschutz öffnen' }).click();
  expect(
    await page.evaluate(() => (globalThis as { __tmCareTools?: string[] }).__tmCareTools),
  ).toEqual(['systemProtection']);
});

test('settings: a switch shows the new state, the history takes it back', async ({ page }) => {
  await openOptimize(page);
  const row = page.getByTestId('tweak-fileExtensions');
  const toggle = row.getByRole('switch', { name: 'Dateiendungen anzeigen' });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await expect(row.getByText('von Nemo geändert')).toBeVisible();
  await expect(
    page.getByText('Dateiendungen anzeigen: eingeschaltet.', { exact: true }),
  ).toBeVisible();
  await expect(page.getByText('1 Einstellung von Nemo geändert.')).toBeVisible();

  await openTab(page, 'Verlauf', 'Bereich');
  const history = page.getByRole('list', { name: 'Verlauf' });
  await history
    .getByRole('button', { name: 'Rückgängig: Dateiendungen anzeigen: eingeschaltet' })
    .click();
  await expect(history).toContainText('Zurückgenommen.');

  await openTab(page, 'Optimieren', 'Bereich');
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await expect(row.getByText('von Nemo geändert')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Alle zurücksetzen' })).toHaveCount(0);
});

test('settings: the notice takes a switch back, a setting without a value gets that back', async ({
  page,
}) => {
  await openOptimize(page);
  const toggle = page
    .getByTestId('tweak-animations')
    .getByRole('switch', { name: 'Animationen in Fenstern' });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await page.getByRole('button', { name: 'Rückgängig', exact: true }).click();
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByText('Zurückgestellt.')).toBeVisible();

  const unset = page.getByTestId('tweak-trackAppLaunches');
  await unset.getByRole('button', { name: /^Ausschalten/ }).click();
  await expect(unset.getByRole('switch')).toHaveAttribute('aria-checked', 'false');
  await page.getByRole('button', { name: 'Rückgängig', exact: true }).click();
  await expect(
    unset.getByText('Hier ist nichts festgelegt; es gilt der Standard von Windows.'),
  ).toBeVisible();
  await expect(unset.getByRole('switch')).toHaveCount(0);
});

test('settings: the power plan changes only with "Übernehmen", the notice takes it back', async ({
  page,
}) => {
  await openOptimize(page);
  const row = page.getByTestId('tweak-powerPlan');
  const select = row.getByRole('combobox', { name: 'Energiesparplan wählen' });
  const apply = row.getByRole('button', { name: 'Übernehmen: Energiesparplan' });
  await expect(apply).toHaveAttribute('aria-disabled', 'true');
  await select.selectOption({ label: 'Energiesparmodus' });
  await expect(apply).toHaveAttribute('aria-disabled', 'false');
  await expect(row.getByText('Aktiv: Ausbalanciert')).toBeVisible();
  await apply.click();
  await expect(row.getByText('Aktiv: Energiesparmodus')).toBeVisible();
  await expect(page.getByText('Energiesparplan: Energiesparmodus.', { exact: true })).toBeVisible();
  await expect(row.getByText('von Nemo geändert')).toBeVisible();
  await page.getByRole('button', { name: 'Rückgängig', exact: true }).click();
  await expect(row.getByText('Aktiv: Ausbalanciert')).toBeVisible();
  await expect(select).toHaveValue(BALANCED);
  await openTab(page, 'Verlauf', 'Bereich');
  await expect(page.getByRole('list', { name: 'Verlauf' })).toContainText(
    'Energiesparplan: Energiesparmodus',
  );
});

test('settings: the keyboard focus stays in the row after a change', async ({ page }) => {
  await openOptimize(page);
  const animations = page
    .getByTestId('tweak-animations')
    .getByRole('switch', { name: 'Animationen in Fenstern' });
  await animations.focus();
  await page.keyboard.press('Space');
  await expect(animations).toHaveAttribute('aria-checked', 'false');
  await expect(animations).toBeFocused();
  expect(await focusPlace(page)).toBe('tweak-animations');

  const unset = page.getByTestId('tweak-trackAppLaunches');
  await unset.getByRole('button', { name: /^Einschalten/ }).focus();
  await page.keyboard.press('Enter');
  const toggle = unset.getByRole('switch', { name: 'App-Starts für Start und Suche merken' });
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await expect(toggle).toBeFocused();

  const plan = page.getByTestId('tweak-powerPlan');
  const select = plan.getByRole('combobox');
  await select.focus();
  await select.selectOption(SAVER);
  await page.keyboard.press('Tab');
  const apply = plan.getByRole('button', { name: 'Übernehmen: Energiesparplan' });
  await expect(apply).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(plan.getByText('Aktiv: Energiesparmodus')).toBeVisible();
  await expect(apply).toBeFocused();
});

test('settings: "Alle zurücksetzen" puts two changes back after asking', async ({ page }) => {
  await openOptimize(page);
  const animations = page
    .getByTestId('tweak-animations')
    .getByRole('switch', { name: 'Animationen in Fenstern' });
  const plan = page.getByTestId('tweak-powerPlan').getByRole('combobox');
  await animations.click();
  await expect(animations).toHaveAttribute('aria-checked', 'false');
  await plan.selectOption({ label: 'Energiesparmodus' });
  await page.getByRole('button', { name: 'Übernehmen: Energiesparplan' }).click();
  await expect(page.getByText('2 Einstellungen von Nemo geändert.')).toBeVisible();

  await page.getByRole('button', { name: 'Alle zurücksetzen' }).click();
  const dialog = page.getByRole('dialog', { name: 'Alle zurücksetzen?' });
  await expect(dialog.getByRole('listitem')).toHaveText([
    'Animationen in Fenstern',
    'Energiesparplan',
  ]);
  await dialog.getByRole('button', { name: 'Abbrechen' }).click();
  await expect(animations).toHaveAttribute('aria-checked', 'false');

  await page.getByRole('button', { name: 'Alle zurücksetzen' }).click();
  await dialog.getByRole('button', { name: 'Zurücksetzen', exact: true }).click();
  await expect(
    page.getByText('Zurückgesetzt: Animationen in Fenstern, Energiesparplan.', { exact: true }),
  ).toBeVisible();
  await expect(animations).toHaveAttribute('aria-checked', 'true');
  await expect(plan).toHaveValue(BALANCED);
  await expect(page.getByRole('button', { name: 'Alle zurücksetzen' })).toHaveCount(0);
  await expect.poll(() => focusPlace(page)).not.toBe('BODY');
});

test('settings: a reset says in one notice what it left alone and why', async ({ page }) => {
  await openOptimize(page);
  for (const id of ['animations', 'hiddenFiles', 'fileExtensions']) {
    const toggle = page.getByTestId(`tweak-${id}`).getByRole('switch');
    const before = await toggle.getAttribute('aria-checked');
    await toggle.click();
    await expect(toggle).not.toHaveAttribute('aria-checked', before ?? '');
  }
  await expect(page.getByText('3 Einstellungen von Nemo geändert.')).toBeVisible();
  await page.evaluate(() => {
    const g = globalThis as { __tmCareResetLeft?: string[]; __tmCareResetFailed?: string[] };
    g.__tmCareResetLeft = ['hiddenFiles'];
    g.__tmCareResetFailed = ['fileExtensions'];
  });
  await page.getByRole('button', { name: 'Alle zurücksetzen' }).click();
  await page
    .getByRole('dialog', { name: 'Alle zurücksetzen?' })
    .getByRole('button', { name: 'Zurücksetzen', exact: true })
    .click();
  await expect(
    page.getByText(
      'Zurückgesetzt: Animationen in Fenstern. Unverändert geblieben: Versteckte Dateien anzeigen (inzwischen in Windows geändert), Dateiendungen anzeigen (ließ sich nicht zurücksetzen).',
      { exact: true },
    ),
  ).toBeVisible();
  await expect(page.getByText('1 Einstellung von Nemo geändert.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Alle zurücksetzen' })).toBeFocused();
});

test('settings: only the newest change offers undo, and one changed in Windows none', async ({
  page,
}) => {
  await openOptimize(page);
  const toggle = page
    .getByTestId('tweak-animations')
    .getByRole('switch', { name: 'Animationen in Fenstern' });
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'true');

  await openTab(page, 'Verlauf', 'Bereich');
  const history = page.getByRole('list', { name: 'Verlauf' });
  await expect(history.getByRole('listitem')).toHaveCount(2);
  await expect(history.getByRole('button', { name: /^Rückgängig/ })).toHaveCount(1);
  await page.evaluate(() => {
    (globalThis as { __tmCareChangedElsewhere?: boolean }).__tmCareChangedElsewhere = true;
  });
  await history.getByRole('button', { name: /^Rückgängig/ }).click();
  await expect(page.getByText('Das wurde inzwischen in Windows geändert.')).toBeVisible();
  await expect(history.getByText('Inzwischen in Windows geändert.')).toHaveCount(2);

  await openTab(page, 'Optimieren', 'Bereich');
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await expect(page.getByText(/von Nemo geändert/)).toHaveCount(0);
});

test('settings: a stored value Nemo cannot place is never called the default', async ({ page }) => {
  await page.addInitScript(() => {
    (globalThis as { __tmCareCustom?: string[] }).__tmCareCustom = ['advertisingId'];
  });
  await openOptimize(page);
  const row = page.getByTestId('tweak-advertisingId');
  await expect(
    row.getByText('Hier ist ein anderer Wert gespeichert, den Nemo nicht einordnet.'),
  ).toBeVisible();
  await expect(row.getByText(/Standard/)).toHaveCount(0);
  await expect(row.getByRole('switch')).toHaveCount(0);
  await row.getByRole('button', { name: 'Ausschalten: Werbe-ID für Apps' }).click();
  await expect(row.getByRole('switch')).toHaveAttribute('aria-checked', 'false');
  await page.getByRole('button', { name: 'Rückgängig', exact: true }).click();
  await expect(
    row.getByText('Hier ist ein anderer Wert gespeichert, den Nemo nicht einordnet.'),
  ).toBeVisible();
});

// ---- package 2: profile "Spielen", group "Spielen", pointer acceleration ----

const HIGH = '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c';

test('profile: preview → apply → Verlauf shows the profile line → "Voreinstellung zurücknehmen"', async ({
  page,
}) => {
  await openOptimize(page);
  const card = page.getByRole('article', { name: 'Spielen' });
  await expect(card).toContainText('1 Änderung · 4 Hinweise');
  const preview = card.getByRole('button', { name: 'Vorschau' });
  // Keyboard path: open, Esc, focus back on "Vorschau".
  await preview.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Voreinstellung „Spielen“ – Vorschau' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { name: /Vorschau/ })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(preview).toBeFocused();

  await preview.click();
  await expect(dialog.getByRole('checkbox', { name: 'Energiesparplan' })).toBeChecked();
  await expect(dialog).toContainText('Ausbalanciert → Höchstleistung');
  await dialog.getByRole('button', { name: 'Öffnen: Hintergrundaufnahme ausschalten' }).click();
  expect(
    await page.evaluate(() => (globalThis as { __tmCareTools?: string[] }).__tmCareTools),
  ).toEqual(['gamingCaptures']);
  await dialog.getByRole('button', { name: '1 Änderung übernehmen' }).click();
  await expect(page.getByText('Voreinstellung „Spielen“ übernommen: 1 Änderung.')).toBeVisible();
  await expect(preview).toBeFocused();
  await expect(page.getByTestId('tweak-powerPlan').getByRole('combobox')).toHaveValue(HIGH);
  await expect(card.getByText(/^Zuletzt übernommen: /)).toBeVisible();

  await openTab(page, 'Verlauf', 'Bereich');
  const history = page.getByRole('list', { name: 'Verlauf' });
  await expect(history).toContainText('Voreinstellung „Spielen“ übernommen');
  await expect(history).toContainText('Energiesparplan: Ausbalanciert → Höchstleistung');
  await openTab(page, 'Optimieren', 'Bereich');
  await page
    .getByRole('article', { name: 'Spielen' })
    .getByRole('button', { name: 'Voreinstellung zurücknehmen' })
    .click();
  await expect(
    page.getByText('Voreinstellung zurückgenommen. Was du in Windows umgestellt hast, bleibt so.'),
  ).toBeVisible();
  await expect(page.getByTestId('tweak-powerPlan').getByRole('combobox')).toHaveValue(BALANCED);
  await expect(
    page
      .getByRole('article', { name: 'Spielen' })
      .getByRole('button', { name: 'Voreinstellung zurücknehmen' }),
  ).toHaveCount(0);
});

test('profile: a newer plan change refuses "Voreinstellung zurücknehmen" with its own words', async ({
  page,
}) => {
  await openOptimize(page);
  const card = page.getByRole('article', { name: 'Spielen' });
  await card.getByRole('button', { name: 'Vorschau' }).click();
  await page.getByRole('button', { name: '1 Änderung übernehmen' }).click();
  await expect(card.getByRole('button', { name: 'Voreinstellung zurücknehmen' })).toBeVisible();
  const plan = page.getByTestId('tweak-powerPlan');
  await plan.getByRole('combobox').selectOption(SAVER);
  await plan.getByRole('button', { name: 'Übernehmen: Energiesparplan' }).click();
  await expect(page.getByText('Energiesparplan: Energiesparmodus.', { exact: true })).toBeVisible();
  await card.getByRole('button', { name: 'Voreinstellung zurücknehmen' }).click();
  await expect(
    page.getByText('Du hast den Energiesparplan danach noch einmal umgestellt.', { exact: false }),
  ).toBeVisible();
  await expect(plan.getByRole('combobox')).toHaveValue(SAVER);
});

test('profile: without "Höchstleistung" the preview shows the fallback and "Fertig"', async ({
  page,
}) => {
  await page.addInitScript(() => {
    (globalThis as { __tmCareNoHighPlan?: boolean }).__tmCareNoHighPlan = true;
  });
  await openOptimize(page);
  const card = page.getByRole('article', { name: 'Spielen' });
  await expect(card).toContainText('4 Hinweise');
  await card.getByRole('button', { name: 'Vorschau' }).click();
  const dialog = page.getByRole('dialog', { name: 'Voreinstellung „Spielen“ – Vorschau' });
  await expect(dialog).toContainText('Dieser PC hat keinen Plan „Höchstleistung“.');
  await expect(dialog.getByRole('checkbox')).toHaveCount(0);
  await dialog.getByRole('button', { name: /^Öffnen: Dieser PC hat keinen Plan/ }).click();
  expect(
    await page.evaluate(() => (globalThis as { __tmCareTools?: string[] }).__tmCareTools),
  ).toEqual(['powerSettings']);
  await dialog.getByRole('button', { name: 'Fertig' }).click();
  await expect(dialog).toBeHidden();
  await expect(card.getByRole('button', { name: 'Vorschau' })).toBeFocused();
  await expect(page.getByRole('article', { name: 'Akku' })).toHaveCount(0);
});

test('profile "Akku" only on a laptop', async ({ page }) => {
  await page.addInitScript(() => {
    (globalThis as { __tmCareBattery?: boolean }).__tmCareBattery = true;
  });
  await openOptimize(page);
  await expect(page.getByRole('article', { name: 'Akku' })).toContainText(
    '1 Änderung · 2 Hinweise',
  );
});

test('group Spielen: states Nemo cannot check, jumps; G3 and G8 hidden below build 22000', async ({
  page,
}) => {
  await openOptimize(page);
  const group = page.getByRole('group', { name: 'Spielen' });
  await expect(group.getByRole('listitem')).toHaveCount(5);
  // One note for the rows Nemo cannot read, not one per row.
  await expect(group.getByText('Ob das schon so ist, kann Nemo hier nicht nachsehen.')).toHaveCount(
    1,
  );
  await expect(page.getByTestId('play-capture')).not.toContainText('nachsehen');
  await expect(page.getByTestId('play-refresh')).toContainText('60 Hz von 144 Hz');
  await expect(group.getByRole('button', { name: 'Nachsehen' })).toHaveCount(0);
  await group.getByRole('button', { name: 'In Windows öffnen: Spielmodus' }).click();
  expect(
    await page.evaluate(() => (globalThis as { __tmCareTools?: string[] }).__tmCareTools),
  ).toEqual(['gameMode']);

  await page.evaluate(() => {
    (globalThis as { __tmCareBuild?: number }).__tmCareBuild = 19045;
  });
  await befundCheck(page).click();
  await expect(group.getByRole('listitem')).toHaveCount(3);
  await expect(page.getByTestId('play-windowed')).toHaveCount(0);
  await expect(page.getByTestId('play-dnd')).toHaveCount(0);
  const card = page.getByRole('article', { name: 'Spielen' });
  await expect(card).not.toContainText('Nicht stören');
  await expect(card).toContainText('Aufnahme aus, Spielmodus prüfen.');
});

test('pointer acceleration: off, the history, back via the notice', async ({ page }) => {
  await openOptimize(page);
  const row = page.getByTestId('tweak-pointerPrecision');
  await expect(row).toContainText('Für: Geschmackssache – kein Tempo');
  const toggle = row.getByRole('switch', { name: 'Mausbeschleunigung' });
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await toggle.click();
  await expect(toggle).toHaveAttribute('aria-checked', 'false');
  await page.getByRole('button', { name: 'Rückgängig', exact: true }).click();
  await expect(toggle).toHaveAttribute('aria-checked', 'true');
  await openTab(page, 'Verlauf', 'Bereich');
  await expect(page.getByRole('list', { name: 'Verlauf' })).toContainText(
    'Mausbeschleunigung: Ein → Aus',
  );
  // Not part of any profile.
  await openTab(page, 'Optimieren', 'Bereich');
  await page
    .getByRole('article', { name: 'Spielen' })
    .getByRole('button', { name: 'Vorschau' })
    .click();
  await expect(page.getByRole('dialog')).not.toContainText('Maus');
});

test('pointer acceleration is not offered in a remote session', async ({ page }) => {
  await page.addInitScript(() => {
    (globalThis as { __tmCareNoMouse?: boolean }).__tmCareNoMouse = true;
  });
  await openOptimize(page);
  await expect(page.getByTestId('tweak-animations')).toBeVisible();
  await expect(page.getByTestId('tweak-pointerPrecision')).toHaveCount(0);
});

// ---- package 3: "Macht Windows selbst" and "Nur zum Ansehen" ----

test('guided card: "Nachsehen" reads the autostart list again and says the result', async ({
  page,
}) => {
  await openOptimize(page);
  const card = page.getByRole('article', { name: 'Autostart für alle Konten' });
  await expect(card).toContainText('Dieses Programm startet für jedes Konto.');
  // Three steps and the one machine entry, named with its state from the start.
  await expect(card.getByRole('listitem')).toHaveCount(4);
  await expect(card.getByRole('list', { name: 'Autostart für alle Konten' })).toContainText(
    'DruckerhelferEingeschaltet',
  );
  // Switched off in Windows with an administrator account meanwhile.
  await page.evaluate(() => {
    (globalThis as { __tmCareMachineOff?: string[] }).__tmCareMachineOff = [
      'machine:Druckerhelfer',
    ];
  });
  await card.getByRole('button', { name: 'Nachsehen: Autostart für alle Konten' }).click();
  await expect(card.getByRole('status')).toHaveText(
    'Das Programm startet nicht mehr für alle Konten.',
  );
  await expect(card.getByRole('list', { name: 'Autostart für alle Konten' })).toContainText(
    'DruckerhelferAusgeschaltet',
  );
  await card.getByRole('button', { name: 'In Windows öffnen: Autostart für alle Konten' }).click();
  expect(
    await page.evaluate(() => (globalThis as { __tmCareTools?: string[] }).__tmCareTools),
  ).toEqual(['startupApps']);
});

test('Macht Windows selbst: every jump opens its page by id, G5 only with its steps', async ({
  page,
}) => {
  await openOptimize(page);
  const group = page.getByRole('group', { name: 'Macht Windows selbst' });
  await expect(group).toContainText(
    'Diese Dinge ändert nur Windows. Nemo öffnet die richtige Stelle.',
  );
  await expect(group).not.toContainText('nachsehen.');
  const gpu = page.getByRole('article', { name: 'Hardwarebeschleunigte GPU-Planung' });
  await expect(gpu.getByRole('button', { name: /^Nachsehen/ })).toHaveCount(0);
  const jumps = group.getByRole('button', { name: /^In Windows öffnen: / });
  await expect(jumps).toHaveCount(10);
  for (const b of await jumps.all()) await b.click();
  const opened = await page.evaluate(
    () => (globalThis as { __tmCareTools?: string[] }).__tmCareTools,
  );
  expect([...new Set(opened)].sort()).toEqual(
    [
      'appsFeatures',
      'graphicsSettings',
      'notifications',
      'privacyDiagnostics',
      'privacyGeneral',
      'startupApps',
      'storageSettings',
      'windowsUpdate',
    ].sort(),
  );
});

test('Nur zum Ansehen: memory integrity without any control, the clock only on "Nachsehen"', async ({
  page,
}) => {
  await page.addInitScript(() => {
    (globalThis as { __tmCareReads?: Record<string, string> }).__tmCareReads = {
      memoryIntegrity: 'on',
    };
  });
  await openOptimize(page);
  // Folded on the first visit.
  await page.getByRole('button', { name: 'Nur zum Ansehen zeigen' }).click();
  const vbs = page.getByTestId('ansehen-vbs');
  await expect(vbs).toContainText('Nemo schlägt nicht vor, sie auszuschalten.');
  await expect(vbs.locator('button, a, input, select, [role="switch"], [tabindex]')).toHaveCount(0);
  await expect(page.getByTestId('ansehen-ram')).toHaveCount(0);
  await expect(page.getByTestId('ansehen-driver')).toContainText('Version 32.0.15.6614 vom');
  const clock = page.getByTestId('ansehen-clock');
  await expect(clock).toContainText('„Nachsehen“ zeigt');
  await clock.getByRole('button', { name: 'Nachsehen: Prozessortakt' }).click();
  await expect(clock.getByRole('status')).toContainText('unter seinem Grundtakt');
});

// ---- accessibility: wide and narrow, light and dark ----

for (const scheme of ['light', 'dark'] as const) {
  test(`optimize tab has no accessibility violations (${scheme})`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
    if (info.project.name === 'desktop-chrome')
      await page.setViewportSize({ width: 1920, height: 1080 });
    await openOptimize(page);
    const audit = async (label: string) => {
      const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
      expect(r.violations.map((v) => `${label} ${v.id}: ${v.help}`)).toEqual([]);
    };
    await audit('start');
    await openAutostart(page);
    await page.getByRole('switch', { name: musikbox }).click();
    await page.getByTestId('tweak-hiddenFiles').getByText('Mehr dazu').click();
    await page.getByTestId('tweak-powerPlan').getByRole('combobox').selectOption(SAVER);
    await page.getByRole('button', { name: 'Übernehmen: Energiesparplan' }).click();
    await expect(page.getByRole('table', { name: 'Seit deiner ersten Änderung' })).toBeVisible();
    await audit('changed');
    // No sideways scrolling, also at phone width with the comparison and a notice shown.
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
    ).toBe(true);
    await page.getByRole('button', { name: 'Alle zurücksetzen' }).click();
    await expect(page.getByRole('dialog', { name: 'Alle zurücksetzen?' })).toBeVisible();
    await audit('dialog');
    await page.keyboard.press('Escape');
    await page
      .getByRole('article', { name: 'Spielen' })
      .getByRole('button', { name: 'Vorschau' })
      .click();
    await expect(page.getByRole('dialog', { name: /Vorschau/ })).toBeVisible();
    await audit('preview');
    await page.keyboard.press('Escape');
    const card = page.getByRole('article', { name: 'Autostart für alle Konten' });
    await card.getByRole('button', { name: 'Nachsehen: Autostart für alle Konten' }).click();
    await expect(card.getByRole('status')).toContainText('für alle Konten');
    await page.getByRole('button', { name: 'Nur zum Ansehen zeigen' }).click();
    await page
      .getByTestId('ansehen-clock')
      .getByRole('button', { name: 'Nachsehen: Prozessortakt' })
      .click();
    await expect(page.getByTestId('ansehen-clock').getByRole('status')).toContainText('Grundtakt');
    await audit('package 3');
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
      ),
    ).toBe(true);
  });
}

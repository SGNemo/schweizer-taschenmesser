import { expect, test, type Page } from '@playwright/test';
import {
  backSettled,
  calendarEntry,
  enable,
  moduleSwitch,
  moreFields,
  openBookmarksMenu,
  showAllWidgets,
} from './helpers';

/** Deterministic "today": Tuesday 2026-09-29, 10:00 local time. */
test.beforeEach(async ({ page }) => {
  await showAllWidgets(page);
  await page.clock.setFixedTime(new Date('2026-09-29T10:00:00'));
});

/** A dialog just closed is a pending back traversal; `goto` before it settles can abort (`net::ERR_ABORTED`). */
async function open(page: Page, url: string) {
  await backSettled(page);
  await page.goto(url);
  await expect(page.locator('main h1')).toBeVisible();
}

/** Clicks "Speichern" and waits until the dialog is gone, i.e. the write has finished. */
async function save(page: Page) {
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^(Speichern|.+ eintragen)$/ })
    .click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

test('the extra modules are off until enabled', async ({ page }) => {
  await open(page, '/library');
  for (const id of ['bookmarks', 'notes', 'lists', 'people', 'budgets', 'vault']) {
    await expect(moduleSwitch(page.getByTestId(`module-${id}`))).not.toBeChecked();
  }
  await page.goto('/bookmarks');
  await expect(page).toHaveURL(/\/library|\/$/); // disabled module: redirected away
});

test.describe('Merkliste', () => {
  test('tags, filters and status', async ({ page }) => {
    await enable(page, 'bookmarks');
    const add = async (title: string, url: string, tags: string, kind: string) => {
      await open(page, '/bookmarks?new=1');
      const dialog = page.getByRole('dialog');
      await dialog.getByLabel('Titel').fill(title);
      if (url) await dialog.getByLabel('Adresse (Link)').fill(url);
      await moreFields(page);
      await dialog.getByLabel('Art').selectOption({ label: kind });
      await dialog.getByLabel('Tags').fill(tags);
      await save(page);
    };
    await add('Pasta Rezept', 'koch.de/pasta', 'Kochen, Rezept', 'Lesen');
    await add('Dune', '', 'Film', 'Film/Serie');

    const list = page.getByRole('group', { name: 'Merkliste' });
    await expect(list.getByRole('listitem')).toHaveCount(2);
    await expect(list.getByRole('link', { name: /Pasta Rezept/ })).toHaveAttribute(
      'href',
      'https://koch.de/pasta',
    );

    await (
      await openBookmarksMenu(page)
    )
      .getByRole('menuitemcheckbox', { name: 'Kochen (1)' })
      .click();
    await expect(list.getByRole('listitem')).toHaveCount(1);
    await expect(list).toContainText('Pasta Rezept');
    await (
      await openBookmarksMenu(page)
    )
      .getByRole('menuitemcheckbox', { name: 'Kochen (1)' })
      .click();
    await expect(list.getByRole('listitem')).toHaveCount(2);

    await page.getByLabel('Merkliste durchsuchen').fill('dune');
    await expect(list.getByRole('listitem')).toHaveCount(1);
    await page.getByLabel('Merkliste durchsuchen').fill('');

    // M1: done is the verb of the kind on the card („Gesehen“); it leaves the "Offen" view
    await page.getByRole('button', { name: 'Gesehen: Dune' }).click();
    await expect(list.getByRole('listitem')).toHaveCount(1); // "Offen" view hides it
    await (
      await openBookmarksMenu(page)
    )
      .getByRole('menuitemcheckbox', { name: 'Erledigt' })
      .click();
    await expect(list).toContainText('Dune');
  });

  test('a link shared from another app opens the create dialog prefilled', async ({ page }) => {
    await enable(page, 'bookmarks');
    await page.goto(
      '/bookmarks?title=Schöner%20Wanderweg&text=Schau%20mal%20https%3A%2F%2Fwandern.example%2Fweg&shared=1',
    );
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByLabel('Titel')).toHaveValue('Schöner Wanderweg');
    await expect(dialog.getByLabel('Adresse (Link)')).toHaveValue('https://wandern.example/weg');
  });
});

test('Notizen: create, pin, search', async ({ page }) => {
  await enable(page, 'notes');
  const editor = page.getByRole('textbox', { name: 'Text der Seite' });
  // Autosave has no button: leaving the page (or going back to the list) stores the text.
  const toList = async () => {
    const back = page.getByRole('button', { name: 'Zurück zur Liste' });
    if (await back.isVisible()) await back.click();
  };
  const add = async (title: string, body: string, pin = false) => {
    await open(page, '/notes?new=1');
    await expect(editor).toBeVisible(); // the editor loads lazily
    await page.getByLabel('Titel der Seite').fill(title);
    await page.keyboard.press('Enter');
    await page.keyboard.type(body);
    // Autosave: wait until the text is stored before pinning or leaving the page.
    await expect(page.getByText('Gespeichert')).toBeVisible();
    if (pin) await page.getByRole('button', { name: 'Oben anheften' }).click();
    await toList();
    await expect(
      page.getByRole('navigation', { name: 'Seiten' }).getByText(title).first(),
    ).toBeVisible();
  };
  await add('Einkaufsideen', 'Käse und Brot');
  await add('WLAN', 'Passwort steht im Router', true);
  const items = page.getByTestId('note-row');
  await expect(items.first()).toContainText('Schmierzettel'); // the scratch pad is always on top
  await expect(items.nth(1)).toContainText('WLAN'); // then pinned notes
  await items.first().click();
  await expect(page.getByLabel('Titel der Seite')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Löschen' })).toHaveCount(0);
  await editor.click();
  await page.keyboard.type('Paket abholen');
  await expect(page.getByText('Gespeichert')).toBeVisible();
  await toList();
  await expect(items.first()).toContainText('Paket abholen');
  await items.first().click();
  // QA 7 M8: „Schmierzettel leeren“ is an entry of the page's ⋯.
  await page.getByRole('button', { name: 'Weitere Aktionen' }).first().click();
  await page.getByRole('menuitem', { name: 'Schmierzettel leeren' }).click();
  await expect(page.getByText('Gespeichert')).toBeVisible();
  await toList();
  await expect(items.first()).toContainText('Schmierzettel');
  await expect(items.first()).not.toContainText('Paket abholen');
  await page.getByRole('button', { name: 'Notizen durchsuchen' }).click();
  await page.getByRole('searchbox', { name: 'Notizen durchsuchen' }).fill('kase');
  await expect(items).toHaveCount(1);
  await expect(items.first()).toContainText('Einkaufsideen');
});

test('Personen: next birthday, age, calendar and dashboard widget', async ({ page }) => {
  await enable(page, 'people');
  await open(page, '/people?new=1');
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name').fill('Anna');
  await dialog.getByLabel('Geburtsdatum').fill('1990-10-03');
  await save(page);
  const row = page.getByRole('button', { name: /^Anna(?! per WhatsApp)/ });
  await expect(row).toContainText('wird 36');
  await expect(row).toContainText('in 4 Tagen');

  await open(page, '/calendar?view=week&date=2026-10-03');
  await expect(calendarEntry(page, /Anna wird 36/)).toBeVisible();

  await open(page, '/');
  await expect(page.getByTestId('widget-people:next')).toContainText('Anna');
});

test('Unterlagen: cancellation deadline is flagged and on the calendar', async ({ page }) => {
  await enable(page, 'vault');
  await open(page, '/vault?new=1');
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Titel').fill('Handyvertrag');
  await dialog.getByLabel('Ende / Ablauf').fill('2026-12-31');
  // A contract keeps its notice period beside the end date, without "Mehr Felder".
  await dialog.getByLabel('Kategorie').selectOption({ label: 'Verträge' });
  await dialog.getByRole('spinbutton', { name: 'Kündigungsfrist' }).fill('90');
  await save(page);
  // The folder itself; "Verlängert: Handyvertrag" beside it is the row's own button (module package T-a).
  const row = page.locator('main [data-row]', { hasText: 'Handyvertrag' });
  await expect(row).toContainText('Kündigen bis');
  // 90 days before 31 Dec is 2 Oct, three days after the test day: the folder names the deadline and the day.
  await expect(page.getByText('Kündigungsfrist endet in 3 Tagen')).toBeVisible();

  await open(page, '/calendar?view=week&date=2026-10-02');
  await expect(calendarEntry(page, /Kündigungsfrist: 1 Unterlage/)).toBeVisible();
});

test.describe('Budgets & Sparziele', () => {
  test('needs the finance module', async ({ page }) => {
    await enable(page, 'budgets');
    // finance is enabled by default; disable it
    await page.goto('/library');
    const card = page.getByTestId('module-finance');
    await moduleSwitch(card).click(); // no data: switched off directly, no dialog
    await expect(moduleSwitch(card)).not.toBeChecked();
    await open(page, '/budgets');
    await expect(page.getByText('Budgets brauchen das Modul „Finanzen“.')).toBeVisible();
  });

  test('a budget follows the spending of its finance category', async ({ page }) => {
    await enable(page, 'budgets');
    await open(page, '/finance?new=1');
    const dialog = page.getByRole('dialog', { name: 'Buchung eintragen' });
    await dialog.getByRole('button', { name: 'Ausgabe', exact: true }).click();
    await dialog.getByLabel('Betrag').fill('60,00');
    await dialog.getByLabel('Kategorie').selectOption({ label: 'Lebensmittel' });
    await save(page);

    await open(page, '/budgets');
    await page
      .getByRole('button', { name: /Limit (hinzufügen|eintragen)/ })
      .first() // the head's action (the phone's plus) and, while the list is empty, the empty state's one verb
      .click();
    const editor = page.getByRole('dialog');
    await editor.getByLabel('Kategorie').selectOption({ label: 'Lebensmittel' });
    await editor.getByLabel('Limit pro Monat').fill('50');
    await save(page);
    const card = page.getByRole('listitem').filter({ hasText: 'Lebensmittel' });
    await expect(card).toContainText('60,00');
    await expect(card).toContainText('10,00');
    await expect(card).toContainText('drüber');
    await expect(card).toContainText('120 %');
  });

  test('savings goal with deposits', async ({ page }) => {
    await enable(page, 'budgets');
    await open(page, '/budgets?tab=goals&new=1');
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Wofür sparst du?').fill('Urlaub');
    await dialog.getByLabel('Zielbetrag').fill('1000');
    await dialog.getByLabel('Bis (optional)').fill('2026-12-29');
    await save(page);

    await page.getByRole('button', { name: 'Etwas dazulegen' }).click();
    await page.getByRole('dialog').getByLabel('Betrag').fill('250');
    await page.getByRole('dialog').getByRole('button', { name: 'Dazulegen', exact: true }).click();
    const card = page.getByRole('listitem').filter({ hasText: 'Urlaub' });
    await expect(card).toContainText(/250,00\s€ von 1\.000,00\s€/);
    await expect(card).toContainText('250,00 € pro Monat');
    await expect(card.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25');

    await card.getByRole('button', { name: 'Urlaub: weitere Aktionen' }).click();
    await page.getByRole('menuitem', { name: 'Verlauf' }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: /Löschen/ })
      .click();
    await page.keyboard.press('Escape');
    await expect(card.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '0');
  });
});

test('Unterlagen: metadata, local file and expiry', async ({ page }) => {
  await enable(page, 'vault');
  await open(page, '/vault?new=1');
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Titel').fill('Reisepass');
  await dialog.getByLabel('Kategorie').selectOption({ label: 'Ausweise' });
  await dialog.getByLabel('Ende / Ablauf').fill('2026-10-20');
  await dialog.getByLabel('Datei').setInputFiles({
    name: 'pass.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('mein pass'),
  });
  await save(page);

  const row = page.getByRole('button', { name: /^Reisepass/ });
  await expect(row).toContainText('pass.txt');
  await expect(page.getByText('Läuft bald ab', { exact: true })).toBeVisible();

  // The file survives a reload and can be downloaded with its content.
  await page.reload();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Herunterladen: Reisepass' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('pass.txt');
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk as Buffer);
  expect(Buffer.concat(chunks).toString()).toBe('mein pass');

  await open(page, '/calendar?view=week&date=2026-10-20');
  await expect(calendarEntry(page, /Läuft ab: 1 Unterlage/)).toBeVisible();
});

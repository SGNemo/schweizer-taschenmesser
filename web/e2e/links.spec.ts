import { expect, test, type Page } from '@playwright/test';
import { backSettled, enable, moreFields } from './helpers';

/** Deterministic "today": Tuesday 2026-09-29, 10:00 local time. */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-29T10:00:00'));
  // Links open in a new tab; nothing may actually leave the test machine.
  await page
    .context()
    .route(/^https:\/\/(?!localhost).*/, (route) => route.fulfill({ body: 'ok' }));
});

async function save(page: Page) {
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^(Speichern|.+ eintragen)$/ })
    .click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

test('the share page offers only enabled modules and prefills the target', async ({ page }) => {
  await enable(page, 'bookmarks');
  await enable(page, 'notes');
  // Reopened by address between the targets: `goBack()` after a dialog close raced the pending
  // back traversal on the phone project and sometimes landed one page too early.
  const share =
    '/share?title=Sch%C3%B6ner%20Weg&text=Schau%20mal%20https%3A%2F%2Fwandern.example%2Fweg';
  await page.goto(share);
  await expect(page.getByTestId('shared-content')).toContainText('Schöner Weg');
  await expect(page.getByTestId('share-todos')).toBeVisible();
  await expect(page.getByTestId('share-bookmarks')).toBeVisible();

  await page.getByTestId('share-bookmarks').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Titel')).toHaveValue('Schöner Weg');
  await expect(dialog.getByLabel('Adresse (Link)')).toHaveValue('https://wandern.example/weg');
  // The browser app has no way to ask a page without a sync server, so the preview tick is not offered
  // here (with one, or in the desktop/Android app, it is: `bookmarks/__tests__/capture.test.tsx`).
  await expect(dialog.getByRole('checkbox', { name: /Vorschau von der Seite holen/ })).toHaveCount(
    0,
  );
  await dialog.getByRole('button', { name: 'Abbrechen' }).click();

  await backSettled(page);
  await page.goto(share);
  await page.getByTestId('share-notes').click();
  await expect(page.getByLabel('Titel der Seite')).toHaveValue('Schöner Weg');
  await expect(page.getByRole('textbox', { name: 'Text der Seite' })).toContainText(
    /wandern\.example/,
  );

  await backSettled(page);
  await page.goto(share);
  await page.getByTestId('share-todos').click();
  await expect(page.getByPlaceholder('Neue Aufgabe …')).toHaveValue('Schöner Weg');
});

test('a disabled share target can be switched on right there; an empty share says so', async ({
  page,
}) => {
  await page.goto('/share?title=Nur%20ein%20Titel');
  await expect(page.getByTestId('share-todos')).toBeVisible();
  await expect(page.getByTestId('share-bookmarks')).toHaveCount(0);
  await expect(page.getByTestId('share-bookmarks-off')).toBeVisible();
  await page.getByRole('button', { name: 'Einschalten: In die Merkliste' }).click();
  await expect(page.getByTestId('share-bookmarks')).toBeVisible();
  await page.goto('/share');
  await expect(page.getByText('Es wurde nichts geteilt', { exact: false })).toBeVisible();
});

test('Lesezeichen: add a link, open it, reject unsafe addresses', async ({ page }) => {
  await enable(page, 'bookmarks');
  await page.goto('/bookmarks?view=links');
  // An empty page: the empty state holds the filled entry, the head's (or the bottom bar's plus) steps back (0b-6a).
  await page
    .getByTestId('bookmarks-empty')
    .getByRole('button', { name: 'Lesezeichen eintragen' })
    .click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Titel').fill('Sendung');
  await dialog.getByLabel('Adresse (Link)').fill('javascript:alert(1)');
  await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
  await expect(dialog.getByText('gültige http(s)-Adresse')).toBeVisible();
  await dialog.getByLabel('Adresse (Link)').fill('dhl.example');
  await moreFields(page);
  await dialog.getByLabel('Tags').fill('Pakete');
  await save(page);

  await expect(page.getByRole('heading', { name: 'Pakete', level: 2 })).toBeVisible();
  const popup = page.context().waitForEvent('page');
  await page
    .getByRole('button', { name: /Sendung/ })
    .first()
    .click();
  expect((await popup).url()).toBe('https://dhl.example/');
});

test('a calendar place can be shown on the map', async ({ page }) => {
  await page.goto('/calendar');
  // The page's one action: its button (desktop) or the plus of the bottom bar (phone, QA 7).
  await page.locator('[data-page-action]:visible, [data-testid="bottom-plus"]:visible').click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Titel').fill('Zahnarzt');
  await expect(dialog.getByRole('button', { name: 'Auf der Karte zeigen' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Mehr Felder anzeigen' }).click();
  await dialog.getByRole('textbox', { name: 'Ort' }).fill('Musterstraße 1, Beispielstadt');
  const popup = page.context().waitForEvent('page');
  await dialog.getByRole('button', { name: 'Auf der Karte zeigen' }).click();
  const url = new URL((await popup).url());
  expect(url.origin + url.pathname).toBe('https://www.google.com/maps/search/');
  expect(url.searchParams.get('query')).toBe('Musterstraße 1, Beispielstadt');
});

test('a birthday can be congratulated over WhatsApp', async ({ page }) => {
  await enable(page, 'people');
  await page.goto('/people');
  await page
    .getByRole('button', { name: /Person (hinzufügen|eintragen)/ })
    .first()
    .click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Name').fill('Anna');
  await dialog.getByLabel('Geburtsdatum').fill('1985-10-02');
  await save(page);
  const popup = page.context().waitForEvent('page');
  await page.getByRole('button', { name: 'Anna per WhatsApp gratulieren' }).click();
  const url = new URL((await popup).url());
  expect(url.origin + url.pathname).toBe('https://wa.me/');
  expect(url.searchParams.get('text')).toBe('Alles Gute zum Geburtstag, Anna! 🎂');
});

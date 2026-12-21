import { expect, test, type Locator, type Page } from '@playwright/test';
import { enable, moduleSwitch, ready } from './helpers';

/**
 * QA round 8, package 5 (forms): a double click on "Speichern" saves once (F1), a long routine name stops at the
 * schema's limit (F3), an empty required field says so beside it (F2), and times before the start say what is
 * wrong (F4).
 */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-29T15:30:00'));
});

const SAVE = /^(Speichern|.+ eintragen)$/;

/** Rows of a module's table that are not deleted, read straight from IndexedDB. */
async function liveRows(page: Page, table: string): Promise<number> {
  return page.evaluate(
    (name) =>
      new Promise<number>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const req = db.transaction(name).objectStore(name).getAll();
          req.onsuccess = () => {
            db.close();
            resolve((req.result as { deletedAt?: unknown }[]).filter((r) => !r.deletedAt).length);
          };
          req.onerror = () => reject(req.error);
        };
      }),
    table,
  );
}

/** Double-clicks the dialog's save button; the dialog closes and exactly one row more is stored. */
async function saveTwiceQuickly(page: Page, dialog: Locator, table: string, before: number) {
  await dialog.getByRole('button', { name: SAVE }).dblclick();
  await expect(dialog).toHaveCount(0);
  // Give a second save the time it would need to land.
  // eslint-disable-next-line no-restricted-syntax -- absence: a second save must not land
  await page.waitForTimeout(500);
  expect(await liveRows(page, table)).toBe(before + 1);
}

test('F1 Routinen: a double click on save adds one routine', async ({ page }) => {
  await enable(page, 'routines');
  await ready(page, '/routines?new=1');
  const before = await liveRows(page, 'routines_routine');
  const dialog = page.getByRole('dialog', { name: 'Routine eintragen' });
  await dialog.getByLabel('Name', { exact: true }).fill('Fenster putzen');
  await saveTwiceQuickly(page, dialog, 'routines_routine', before);
});

test('F1 Unterlagen: a double click on save adds one document', async ({ page }) => {
  await enable(page, 'vault');
  await ready(page, '/vault?new=1');
  const before = await liveRows(page, 'vault_document');
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Titel').fill('Mietvertrag');
  await saveTwiceQuickly(page, dialog, 'vault_document', before);
});

test('F1 Feeds: a double click on save adds one feed', async ({ page }) => {
  await enable(page, 'feeds');
  await ready(page, '/feeds');
  const before = await liveRows(page, 'feeds_feed');
  await page
    .getByRole('button', { name: /Feed (hinzufügen|eintragen)/ })
    .first()
    .click();
  const finder = page.getByRole('dialog', { name: 'Feed eintragen' });
  await finder
    .getByRole('searchbox', { name: 'Suchen oder Adresse einfügen' })
    .fill('blog.example.org/feed.xml');
  await finder.getByRole('button', { name: 'Ansehen' }).click();
  await finder.getByRole('button', { name: 'Trotzdem eintragen' }).click();
  const dialog = page.getByRole('dialog', { name: 'Feed eintragen' });
  await expect(dialog.getByRole('textbox', { name: /Adresse des Feeds/ })).toHaveValue(
    /blog\.example\.org/,
  );
  await saveTwiceQuickly(page, dialog, 'feeds_feed', before);
});

test('F1 Passwörter: a double click on save adds one entry', async ({ page }) => {
  await page.goto('/library');
  const card = page.getByTestId('module-accounts');
  await moduleSwitch(card).click();
  await expect(card.getByRole('switch', { checked: true })).toBeVisible();
  await page.goto('/accounts');
  const master = 'Mein-Master-Passwort-1';
  await page.getByLabel('Master-Passwort', { exact: true }).fill(master);
  await page.getByLabel('Master-Passwort wiederholen').fill(master);
  await page.getByRole('button', { name: 'Tresor erstellen' }).click();
  const add = page.getByRole('button', { name: 'Zugang eintragen', exact: true });
  await expect(add).toBeVisible({ timeout: 20_000 });
  const before = await liveRows(page, 'accounts_entry');
  await add.click();
  const dialog = page.getByRole('dialog', { name: 'Zugang eintragen' });
  await dialog.getByLabel('Name', { exact: true }).fill('Beispiel-Shop');
  await dialog.getByLabel('Passwort', { exact: true }).fill('nur-ein-test-passwort'); // gitleaks:allow (test fixture)
  await saveTwiceQuickly(page, dialog, 'accounts_entry', before);
});

test('F3 Routinen: the name stops at 120 characters and saves', async ({ page }) => {
  await enable(page, 'routines');
  await ready(page, '/routines?new=1');
  const dialog = page.getByRole('dialog', { name: 'Routine eintragen' });
  const name = dialog.getByLabel('Name', { exact: true });
  await name.fill('a'.repeat(200));
  await expect(name).toHaveValue('a'.repeat(120));
  await dialog.getByRole('button', { name: SAVE }).click();
  await expect(dialog).toHaveCount(0);
});

test('F2 Kalender: an empty title says so beside the field, in the app’s words', async ({
  page,
}) => {
  await enable(page, 'calendar');
  await ready(page, '/calendar?new=1');
  const dialog = page.getByRole('dialog', { name: 'Termin eintragen' });
  await dialog.getByRole('button', { name: SAVE }).click();
  await expect(dialog).toBeVisible();
  const title = dialog.getByLabel('Titel', { exact: true });
  await expect(title).toBeFocused();
  await expect(title).toHaveAttribute('aria-invalid', 'true');
  await expect(dialog.getByRole('alert')).toHaveText('Bitte ausfüllen');
  // Typing takes the message away.
  await title.fill('Zahnarzt');
  await expect(dialog.getByRole('alert')).toHaveCount(0);
});

test('F4 Kalender: a new appointment starts at the next full hour; over midnight it says so', async ({
  page,
}) => {
  await enable(page, 'calendar');
  await ready(page, '/calendar?new=1');
  const dialog = page.getByRole('dialog', { name: 'Termin eintragen' });
  await expect(dialog.getByLabel('Beginn')).toHaveValue('16:00');
  await dialog.getByLabel('Beginn').fill('19:00');
  await dialog.getByLabel('Ende', { exact: true }).fill('18:00');
  await expect(dialog.getByText('Endet am nächsten Tag')).toBeVisible();
  await dialog.getByLabel('Ende', { exact: true }).fill('20:00');
  await expect(dialog.getByText('Endet am nächsten Tag')).toHaveCount(0);
});

test('F4 Zeiterfassung: an end before the start says what is wrong', async ({ page }) => {
  await enable(page, 'timetrack');
  await ready(page, '/timetrack?new=1');
  const dialog = page.getByRole('dialog', { name: 'Zeit eintragen' });
  await dialog.getByLabel('Beginn').fill('15:00');
  await dialog.getByLabel('Ende', { exact: true }).fill('14:00');
  await dialog.getByRole('button', { name: SAVE }).click();
  await expect(dialog.getByRole('alert')).toContainText('Das Ende muss nach dem Beginn liegen.');
  await expect(dialog).toBeVisible();
});

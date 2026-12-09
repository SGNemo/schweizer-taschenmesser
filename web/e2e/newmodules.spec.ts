import { expect, test, type Page } from '@playwright/test';
import { moreFields } from './helpers';

/** Deterministic "today": Tuesday 2026-09-29, 10:00 local time. */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-29T10:00:00'));
});

/** Enables modules with a raw write into the module table (like the library would do). */
async function enable(page: Page, ids: string[]) {
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await page.evaluate(
    (list) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction('_modules', 'readwrite');
          for (const id of list)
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

test('pantry: expiry, low stock and the hand-over to the shopping list', async ({ page }) => {
  await enable(page, ['pantry', 'lists']);
  await page.goto('/pantry');
  await page.locator('[data-page-action]:visible, [data-testid="bottom-plus"]:visible').click();
  const dialog = page.getByRole('dialog', { name: 'Vorrat eintragen' });
  await dialog.getByLabel('Name', { exact: true }).fill('Milch');
  await dialog.getByLabel('Ort').selectOption('fridge');
  await dialog.getByLabel('Vorrat (Anzahl)').fill('1');
  await moreFields(page);
  await dialog.getByLabel('Nachkaufen ab (Anzahl, optional)').fill('1');
  await dialog.getByLabel('Haltbar bis (optional)').fill('2026-09-30');
  await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
  await expect(dialog).toBeHidden();

  const fridge = page.getByRole('region', { name: 'Kühlschrank' });
  const row = fridge.getByRole('listitem').filter({ hasText: 'Milch' });
  await expect(row).toContainText('Läuft morgen ab');
  await expect(row).toContainText('Wird knapp');

  await page.getByRole('button', { name: 'Nachkaufen', exact: true }).click();
  await expect(row).toBeVisible();
  await page.getByRole('button', { name: 'Läuft bald ab', exact: true }).click();
  await expect(row).toBeVisible();
  await page.getByRole('button', { name: 'Alle', exact: true }).click();

  await row.getByRole('button', { name: 'Auf die Einkaufsliste' }).click();
  await expect(page.getByText('an die Einkaufsliste gesendet')).toBeVisible();
  await page.goto('/lists');
  await expect(page.getByRole('checkbox', { name: 'Milch' })).toBeVisible();

  await page.goto('/pantry');
  await page.getByRole('button', { name: 'Milch: einer mehr' }).click();
  // The amount sits in the stepper between − and + (round 6, S01).
  await expect(
    fridge
      .getByRole('listitem')
      .filter({ hasText: 'Milch' })
      .getByRole('group', { name: 'Anzahl' }),
  ).toHaveText('2');
  await expect(fridge.getByRole('listitem').filter({ hasText: 'Milch' })).not.toContainText(
    'Wird knapp',
  );
});

test('pantry: the hand-over also arrives when the app loads slowly (services start late)', async ({
  page,
}) => {
  await enable(page, ['pantry', 'lists']);
  // Every script chunk arrives late, like on a busy CI runner: the services of the modules are
  // dynamic imports that start one after the other, long after the page can be clicked.
  await page.route('**/assets/*.js', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 800));
    // A chunk still waiting here when the test navigates away is cancelled by the browser; continuing it
    // then throws „Route is already handled!“, which says nothing about the hand-over.
    await route.continue().catch(() => undefined);
  });
  await page.goto('/pantry');
  await page.locator('[data-page-action]:visible, [data-testid="bottom-plus"]:visible').click();
  const dialog = page.getByRole('dialog', { name: 'Vorrat eintragen' });
  await dialog.getByLabel('Name', { exact: true }).fill('Milch');
  await dialog.getByLabel('Ort').selectOption('fridge');
  await dialog.getByLabel('Vorrat (Anzahl)').fill('1');
  await moreFields(page);
  await dialog.getByLabel('Nachkaufen ab (Anzahl, optional)').fill('1');
  await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
  await expect(dialog).toBeHidden();

  const row = page
    .getByRole('region', { name: 'Kühlschrank' })
    .getByRole('listitem')
    .filter({ hasText: 'Milch' });
  await row.getByRole('button', { name: 'Auf die Einkaufsliste' }).click();
  // The confirmation comes only once the item is stored, so the list shows it right away.
  await expect(page.getByText('an die Einkaufsliste gesendet')).toBeVisible();
  // The list entry links back (`ref`), so the entry here says so once the link is resolved.
  await expect(row).toContainText('Auf der Einkaufsliste');
  await page.unroute('**/assets/*.js');
  await page.goto('/lists');
  await expect(page.getByRole('checkbox', { name: 'Milch' })).toBeVisible();
});

test('pantry: without the lists module the hand-over says so and offers to switch it on', async ({
  page,
}) => {
  await enable(page, ['pantry']);
  await page.goto('/pantry');
  await page.locator('[data-page-action]:visible, [data-testid="bottom-plus"]:visible').click();
  const dialog = page.getByRole('dialog', { name: 'Vorrat eintragen' });
  await dialog.getByLabel('Name', { exact: true }).fill('Butter');
  await dialog.getByLabel('Vorrat (Anzahl)').fill('0');
  await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
  await expect(dialog).toBeHidden();
  await page.getByRole('button', { name: 'Auf die Einkaufsliste' }).click();
  await expect(page.getByText('braucht es das Modul „Listen“')).toBeVisible();
  await expect(page.getByText('an die Einkaufsliste gesendet')).toHaveCount(0);

  // One tap switches the module on and sends the entry that had nowhere to go.
  await page.getByRole('button', { name: 'Aktivieren' }).click();
  await expect(page.getByText('an die Einkaufsliste gesendet')).toBeVisible();
  await page.goto('/lists');
  await expect(page.getByRole('checkbox', { name: 'Butter' })).toBeVisible();
});

test('gift ideas: per person, status and what was spent', async ({ page }) => {
  await enable(page, ['people']);
  await page.goto('/people');
  await expect(page.getByText('Noch keine Personen')).toBeVisible();
  await page
    .getByRole('button', { name: /Person (hinzufügen|eintragen)/ })
    .first()
    .click();
  const person = page.getByRole('dialog', { name: 'Person eintragen' });
  await person.getByLabel('Name', { exact: true }).fill('Anna');
  // A new person has no date preset (it used to be today and was saved as a wrong birthday).
  await person.getByRole('checkbox', { name: 'Geburtstag eintragen' }).uncheck();
  await person.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
  await expect(person).toBeHidden();
  await page.getByRole('button', { name: /^Anna(?! per WhatsApp)/ }).click();
  await expect(page.getByRole('heading', { name: 'Anna' })).toBeVisible();

  await page.getByRole('button', { name: 'Geschenkidee hinzufügen' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Geschenkidee hinzufügen' });
  await dialog.getByLabel('Idee', { exact: true }).fill('Kochbuch');
  await dialog.getByLabel('Anlass (optional)').fill('Geburtstag');
  await dialog.getByLabel('Preis in € (optional)').fill('19,90');
  await dialog.getByLabel('Link (optional)').fill('javascript:alert(1)');
  await dialog.getByRole('button', { name: 'Geschenkidee hinzufügen' }).click();
  await expect(dialog).toBeHidden();

  const gifts = page.getByRole('list', { name: 'Geschenke' });
  await expect(gifts).toContainText('Kochbuch');
  await expect(gifts).toContainText('Geburtstag');
  await expect(gifts).toContainText('19,90 €');
  // A script link is dropped, not stored as a clickable link.
  await expect(gifts.getByRole('button', { name: /Link öffnen/ })).toHaveCount(0);
  await expect(page.getByTestId('gifts-total')).toHaveCount(0);

  // The card's name opens the editor; its step button moves the gift on.
  await gifts.getByRole('button', { name: 'Kochbuch', exact: true }).click();
  const editor = page.getByRole('dialog', { name: 'Geschenkidee bearbeiten' });
  await expect(editor).toBeVisible();
  await editor.getByRole('button', { name: 'Abbrechen' }).click();
  await expect(editor).toBeHidden();
  await gifts.getByRole('button', { name: '„Kochbuch“ als gekauft markieren' }).click();
  await expect(page.getByText('Als gekauft markiert.')).toBeVisible();
  await expect(gifts).toContainText('Gekauft');
  await expect(page.getByTestId('gifts-total')).toContainText(
    '1 Geschenk gekauft oder verschenkt für 19,90',
  );
});

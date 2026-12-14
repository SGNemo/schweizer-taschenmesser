import { expect, test, type Page } from '@playwright/test';
import { enable, moreFields, ready } from './helpers';

/** Missing functions picked in the comfort review (package 5a). */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-29T10:00:00'));
});

async function addBooking(page: Page, payee: string, amount: string, date: string) {
  await ready(page, '/finance?new=1');
  const dialog = page.getByRole('dialog', { name: 'Buchung eintragen' });
  await dialog.getByLabel('Betrag').fill(amount);
  await moreFields(page); // the date is one of the rarely used fields since UI audit 2026-11, package 0b-3
  await dialog.getByLabel('Datum').fill(date);
  await dialog.getByLabel('Empfänger / Titel').fill(payee);
  await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

test('bookings can be searched across all months and filtered by kind', async ({ page }) => {
  await addBooking(page, 'Zahnarzt Muster', '120,00', '2026-06-10');
  await addBooking(page, 'Bäckerei', '4,50', '2026-09-28');

  await ready(page, '/finance?tab=transactions');
  await expect(page.getByRole('listitem').filter({ hasText: 'Bäckerei' })).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: 'Zahnarzt' })).toHaveCount(0); // other month

  await page.getByRole('searchbox', { name: 'Buchungen durchsuchen' }).fill('zahnarzt');
  await expect(page.getByText('1 Treffer in allen Monaten')).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: 'Zahnarzt Muster' })).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: 'Bäckerei' })).toHaveCount(0);

  await page.getByRole('searchbox', { name: 'Buchungen durchsuchen' }).fill('nichts da');
  await expect(page.getByText('Keine passenden Buchungen.')).toBeVisible();

  await page.getByRole('searchbox', { name: 'Buchungen durchsuchen' }).fill('');
  await page.getByRole('button', { name: 'Einnahme', exact: true }).click();
  await expect(page.getByText('Keine passenden Buchungen.')).toBeVisible();
});

test('open gifts of all people in one list; a gift moves in two steps on the card, each undoable', async ({
  page,
}) => {
  await enable(page, 'people');
  // Empty: the first view names what it lists, and no bare list surface sits under the empty state.
  await ready(page, '/people');
  await expect(page.getByRole('button', { name: 'Geburtstage', exact: true })).toBeVisible();
  await expect(page.getByTestId('people-empty')).toBeVisible();
  await expect(page.locator('main [data-list-surface]')).toHaveCount(0);
  for (const [name, gift] of [
    ['Anna', 'Kochbuch'],
    ['Ben', 'Schal'],
  ] as const) {
    await ready(page, '/people?new=1');
    const dialog = page.getByRole('dialog', { name: 'Person eintragen' });
    await dialog.getByLabel('Name', { exact: true }).fill(name);
    await dialog.getByLabel('Geburtsdatum').fill('1990-10-03');
    await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await page
      .getByRole('button', { name: new RegExp(`^${name}`) })
      .first()
      .click();
    await page.getByRole('button', { name: 'Geschenkidee hinzufügen' }).first().click();
    await page.getByRole('dialog').getByLabel('Idee', { exact: true }).fill(gift);
    await page.getByRole('dialog').getByRole('button', { name: 'Geschenkidee hinzufügen' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }

  await ready(page, '/people');
  await page.getByRole('button', { name: 'Offene Geschenke' }).click();
  const card = (list: string, title: string) =>
    page.getByRole('list', { name: list }).getByRole('listitem').filter({ hasText: title });
  const kochbuch = card('Geschenke für Anna', 'Kochbuch');
  await expect(kochbuch).toBeVisible();
  await expect(card('Geschenke für Ben', 'Schal')).toBeVisible();

  await kochbuch.getByRole('button', { name: /als gekauft markieren/ }).click(); // step 1
  await expect(page.getByText('Als gekauft markiert.')).toBeVisible();
  await kochbuch.getByRole('button', { name: /als verschenkt markieren/ }).click(); // step 2
  await expect(page.getByText('Als verschenkt markiert.')).toBeVisible();
  await expect(kochbuch).toHaveCount(0);
  await page.getByRole('button', { name: 'Rückgängig', exact: true }).click();
  await expect(kochbuch).toBeVisible();
  await expect(kochbuch.getByRole('button', { name: /als verschenkt markieren/ })).toBeVisible(); // back as bought
});

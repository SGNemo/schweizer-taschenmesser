import { expect, test, type Page } from '@playwright/test';
import { enable, moreFields, ready } from './helpers';

/** Deterministic "today": Tuesday 2026-09-29, 10:00 local time. */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-29T10:00:00'));
});

/** Adds a person through the dialog of `/people?new=1`; a birthday only when `birthday` is given. */
async function addPerson(page: Page, name: string, birthday?: string) {
  await ready(page, '/people?new=1');
  const dialog = page.getByRole('dialog', { name: 'Person eintragen' });
  await dialog.getByLabel('Name', { exact: true }).fill(name);
  if (birthday) await dialog.getByLabel('Geburtsdatum').fill(birthday);
  else await dialog.getByRole('checkbox', { name: 'Geburtstag eintragen' }).uncheck();
  await dialog.getByRole('button', { name: 'Person eintragen', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}

/** A person's tile in the list (not its "per WhatsApp gratulieren" action). */
const tile = (page: Page, name: string) =>
  page.getByRole('button', { name: new RegExp(`^${name}(?! per WhatsApp)`) });

test('the first person: empty state, create, see it in the list, search finds it', async ({
  page,
}) => {
  await enable(page, 'people');
  await ready(page, '/people');
  await expect(page.getByTestId('people-empty')).toBeVisible();

  await page.getByRole('button', { name: 'Erste Person eintragen' }).click();
  const dialog = page.getByRole('dialog', { name: 'Person eintragen' });
  await dialog.getByLabel('Name', { exact: true }).fill('Anna Muster');
  await dialog.getByLabel('Geburtsdatum').fill('1990-10-03');
  await dialog.getByRole('button', { name: 'Person eintragen', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await expect(page.getByTestId('people-empty')).toHaveCount(0);
  await expect(tile(page, 'Anna Muster')).toBeVisible();
  // 3 October is four days away on the fixed day, and she turns 36.
  await expect(page.getByRole('listitem').filter({ hasText: 'Anna Muster' })).toContainText(
    'wird 36',
  );

  await addPerson(page, 'Ben Beispiel');
  await ready(page, '/people');
  await expect(tile(page, 'Ben Beispiel')).toBeVisible();

  const search = page.getByRole('searchbox', { name: 'Personen durchsuchen' });
  await search.fill('anna');
  await expect(tile(page, 'Anna Muster')).toBeVisible();
  await expect(tile(page, 'Ben Beispiel')).toHaveCount(0);
  await search.fill('niemand');
  await expect(page.getByText('Nichts gefunden.')).toBeVisible();
  await search.fill('');
  await expect(tile(page, 'Ben Beispiel')).toBeVisible();
});

test('edit: add a birthday and a note to a person, both are kept', async ({ page }) => {
  await enable(page, 'people');
  await addPerson(page, 'Carla');
  await ready(page, '/people');
  await expect(page.getByRole('listitem').filter({ hasText: 'Carla' })).toContainText(
    'Kein Geburtstag',
  );

  await tile(page, 'Carla').click();
  await page.getByRole('button', { name: 'Person bearbeiten' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('checkbox', { name: 'Geburtstag eintragen' }).check();
  await dialog.getByLabel('Geburtsdatum').fill('1985-11-20');
  await moreFields(page);
  await dialog.getByLabel('Notiz (optional)').fill('Mag Pfefferminztee');
  await dialog.getByRole('button', { name: 'Speichern', exact: true }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await expect(page.getByText('Mag Pfefferminztee')).toBeVisible();

  // Reopening shows what was saved.
  await page.getByRole('button', { name: 'Person bearbeiten' }).click();
  await expect(page.getByRole('dialog').getByLabel('Geburtsdatum')).toHaveValue('20.11.1985');
});

test('delete a person without a question, bring them back with "Rückgängig"', async ({ page }) => {
  await enable(page, 'people');
  await addPerson(page, 'Dora', '1992-12-24');
  await ready(page, '/people');
  await tile(page, 'Dora').click();
  await page.getByRole('button', { name: 'Person bearbeiten' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click();

  // no confirmation dialog: the person is gone and the toast offers the way back
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(tile(page, 'Dora')).toHaveCount(0);
  await expect(page.getByTestId('people-empty')).toBeVisible();
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(tile(page, 'Dora')).toBeVisible();
});

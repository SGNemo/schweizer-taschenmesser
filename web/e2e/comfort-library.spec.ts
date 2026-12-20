import { expect, test } from '@playwright/test';
import { enable, ready } from './helpers';

test('library search finds a module by a purpose word and says when nothing matches', async ({
  page,
}) => {
  await ready(page, '/library');
  const search = page.getByRole('searchbox', { name: 'Module durchsuchen' });
  await search.fill('Abo');
  await expect(page.getByTestId('module-subscriptions')).toBeVisible();
  await expect(page.getByTestId('module-todos')).toHaveCount(0);
  await search.fill('qqqunbekanntqqq');
  await expect(page.getByText('Kein Modul passt.')).toBeVisible();
});

test('an enabled module offers its start data on its library page (no detour via Settings)', async ({
  page,
}) => {
  await enable(page, 'bookmarks');
  // Enabling offers the start-data wizard once; skip it, the button stays on the module's detail page.
  await page.getByRole('button', { name: 'Überspringen' }).click();
  // The list row carries only "Details" and the switch; "Details" leads to the import.
  const row = page.getByTestId('module-bookmarks');
  await expect(row.getByRole('button', { name: 'Importieren' })).toHaveCount(0);
  await row.getByRole('link', { name: /Details/ }).click();
  await expect(page).toHaveURL(/\/library\/bookmarks$/);
  await page.getByTestId('library-detail').getByRole('button', { name: 'Importieren' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('a module card deep link marks the card', async ({ page }) => {
  await ready(page, '/library#module-calendar');
  await expect(page.locator('#module-calendar')).toHaveAttribute('data-hash-target', 'true');
});

test('the planner is finished: listed without „In Arbeit anzeigen“ and off until switched on', async ({
  page,
}) => {
  await ready(page, '/library');
  const card = page.getByTestId('module-planner');
  await expect(card).toBeVisible();
  await expect(card.getByRole('switch')).toHaveAttribute('aria-checked', 'false');
});

import { expect, test, type Page } from '@playwright/test';
import { openTodosMenu, ready } from './helpers';
import { openPageMenu } from './money-helpers';

/**
 * How many views of the open page carry this name: in the tab row, or (phone, QA 7 HD4) behind „Weitere ▾“ when
 * the row folds them. The sheet is opened and closed again, so a folded view is not mistaken for a missing one.
 */
async function viewCount(page: Page, name: string): Promise<number> {
  let n = await page.getByRole('button', { name, exact: true }).count();
  const more = page.getByTestId('tabs-more');
  if (await more.isVisible()) {
    await more.click();
    const sheet = page.getByRole('dialog');
    n += await sheet.getByRole('button', { name, exact: true }).count();
    await page.keyboard.press('Escape');
    await expect(sheet).toHaveCount(0);
  }
  return n;
}

/** Basis / Erweitert view (docs/product/comfort): rare fields behind "Mehr Felder" or the module switch. */
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-09-29T10:00:00'));
});

test('Basis hides the rare fields; "Mehr Felder" reveals them for this dialog only', async ({
  page,
}) => {
  await ready(page, '/calendar?new=1');
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByLabel('Titel')).toBeVisible();
  await expect(dialog.getByLabel('Ende (Datum)')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Mehr Felder anzeigen' }).click();
  await expect(dialog.getByLabel('Ende (Datum)')).toBeVisible();
  await expect(dialog.getByLabel('Wiederholung')).toBeVisible();
  await dialog.getByRole('button', { name: 'Abbrechen' }).click();
  // the next dialog starts in Basis again
  await ready(page, '/calendar?new=1');
  await expect(page.getByRole('dialog').getByLabel('Ende (Datum)')).toHaveCount(0);
});

test('the module switch "Erweitert" is remembered and shows the fields right away', async ({
  page,
}) => {
  await ready(page, '/calendar');
  // The calendar keeps the switch in its "⋯" menu (U25, UI round 6).
  await page.locator('main').getByRole('button', { name: 'Weitere Aktionen', exact: true }).click();
  await page.getByRole('menuitemcheckbox', { name: 'Mehr Felder anzeigen' }).click();
  // the choice is written asynchronously: wait for it before leaving the page
  await page.locator('main').getByRole('button', { name: 'Weitere Aktionen', exact: true }).click();
  await expect(
    page.getByRole('menuitemcheckbox', { name: 'Mehr Felder anzeigen' }),
  ).toHaveAttribute('aria-checked', 'true');
  await ready(page, '/calendar?new=1');
  await expect(page.getByRole('dialog').getByLabel('Ende (Datum)')).toBeVisible();
  // another module is unaffected
  await ready(page, '/todos');
  await expect(
    (await openTodosMenu(page)).getByRole('menuitemcheckbox', { name: 'Mehr Felder anzeigen' }),
  ).toHaveAttribute('aria-checked', 'false');
});

test('the global setting switches every module; a module switch overrides it', async ({ page }) => {
  await ready(page, '/settings/appearance');
  const all = page.getByRole('switch', { name: 'In allen Modulen mehr Felder anzeigen' });
  await all.click();
  await expect(all).toHaveAttribute('aria-checked', 'true');
  await ready(page, '/todos');
  const advanced = (await openTodosMenu(page)).getByRole('menuitemcheckbox', {
    name: 'Mehr Felder anzeigen',
  });
  await expect(advanced).toHaveAttribute('aria-checked', 'true');
  await advanced.click(); // picking an entry closes the menu
  await expect(
    (await openTodosMenu(page)).getByRole('menuitemcheckbox', { name: 'Mehr Felder anzeigen' }),
  ).toHaveAttribute('aria-checked', 'false');
  // Rechnungen: the switch is an entry of the page's "⋯" menu (Identity 4.0, rule 4), no switch in the head.
  await ready(page, '/invoices');
  await expect(page.getByRole('switch', { name: 'Mehr Felder anzeigen' })).toHaveCount(0);
  await expect(
    (await openPageMenu(page)).getByRole('menuitemcheckbox', { name: 'Mehr Felder anzeigen' }),
  ).toHaveAttribute('aria-checked', 'true');
});

test('a field that holds data is never hidden', async ({ page }) => {
  await ready(page, '/calendar?new=1');
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Titel').fill('Konferenz');
  await dialog.getByRole('button', { name: 'Mehr Felder anzeigen' }).click();
  await dialog.getByLabel('Ende (Datum)').fill('2026-10-01');
  await dialog.getByRole('button', { name: /^(Speichern|.+ eintragen)$/ }).click();
  await expect(dialog).toHaveCount(0);
  await ready(page, '/calendar?view=day&date=2026-09-29');
  await page
    .getByRole('button', { name: /Konferenz/ })
    .first()
    .click();
  // The date field writes the app's format (`DayField`).
  await expect(page.getByRole('dialog').getByLabel('Ende (Datum)')).toHaveValue('01.10.2026');
});

test('finance: accounts and categories sit behind "Erweitert", or show once there is more than the defaults', async ({
  page,
}) => {
  await ready(page, '/finance');
  await expect(page.getByRole('button', { name: 'Buchungen' })).toBeVisible();
  expect(await viewCount(page, 'Konten')).toBe(0);
  expect(await viewCount(page, 'Kategorien')).toBe(0);

  // The switch is an entry of the page's "⋯" menu; picking it closes the menu.
  const toggle = async () =>
    (await openPageMenu(page)).getByRole('menuitemcheckbox', { name: 'Mehr Felder anzeigen' });
  await (await toggle()).click();
  await expect(await toggle()).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  expect(await viewCount(page, 'Konten')).toBe(1);
  expect(await viewCount(page, 'Kategorien')).toBe(1);

  // A link to the tab (e.g. from the balance widget) always works, even in Basis.
  await (await toggle()).click();
  await expect(await toggle()).toHaveAttribute('aria-checked', 'false');
  await page.keyboard.press('Escape');
  await ready(page, '/finance?tab=accounts');
  await expect(page.getByRole('button', { name: 'Konto eintragen' })).toBeVisible();
});

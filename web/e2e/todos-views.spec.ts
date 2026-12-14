import { expect, test, type Page } from '@playwright/test';
import { ready } from './helpers';

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-11-03T10:00:00'));
});

async function add(page: Page, title: string) {
  await page.locator('[data-page-action]:visible, [data-testid="bottom-plus"]:visible').click();
  await page.getByRole('dialog').getByLabel('Titel').fill(title);
  await page
    .getByRole('dialog')
    .getByRole('button', { name: 'Aufgabe eintragen', exact: true })
    .click();
  await expect(page.getByText(title, { exact: true }).first()).toBeVisible();
}

/**
 * Opens a view of the page: on a narrow phone a view that does not fit the row is behind „Weitere ▾“ (QA 7 HD4). The
 * row is measured and folded after it renders (and again when it resizes), so a tab seen now can be folded away
 * before the click: the choice and the click are retried together, never decided from one `isVisible()`.
 */
async function openView(page: Page, name: string) {
  const tab = page.getByRole('button', { name, exact: true });
  const more = page.getByTestId('tabs-more');
  await expect(tab.or(more).first()).toBeVisible();
  await expect(async () => {
    if (await tab.isVisible()) {
      await tab.click({ timeout: 1_000 });
      return;
    }
    await more.click({ timeout: 1_000 });
    await page
      .getByRole('dialog')
      .getByRole('button', { name, exact: true })
      .click({ timeout: 1_000 });
  }).toPass();
}

test.describe('ToDos: views and board (plan group)', () => {
  test('a new task without a date is under Irgendwann and moves to Heute on the board', async ({
    page,
  }) => {
    await ready(page, '/todos');
    await add(page, 'Regal aufbauen');

    await openView(page, 'Irgendwann');
    await expect(page.getByText('Regal aufbauen', { exact: true }).first()).toBeVisible();

    await openView(page, 'Board');
    const someday = page.getByRole('region', { name: 'Irgendwann' });
    await expect(someday.getByText('Regal aufbauen')).toBeVisible();
    await someday.getByRole('button', { name: 'Weitere Optionen' }).click();
    await page.getByRole('menuitem', { name: 'Verschieben nach Heute' }).click();
    await expect(
      page.getByRole('region', { name: 'Heute' }).getByText('Regal aufbauen'),
    ).toBeVisible();
    await expect(page.getByRole('button', { name: 'Rückgängig' })).toBeVisible();
  });
});

test.describe('ToDos: the title edited in the row (shorter paths 2)', () => {
  test('F2 renames in the row, Enter saves, the toast undoes; Esc discards', async ({ page }) => {
    await ready(page, '/todos');
    await add(page, 'Fenster putzen');
    const row = page.locator('[data-row]', { hasText: 'Fenster putzen' }).first();
    await row.focus();
    await page.keyboard.press('F2');
    const field = page.getByRole('textbox', { name: 'Titel bearbeiten' });
    await expect(field).toBeFocused();
    await expect(field).toHaveValue('Fenster putzen');
    // F2 on the row is the row's: the quick capture does not open.
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await field.fill('Fenster innen putzen');
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-row]', { hasText: 'Fenster innen putzen' })).toBeVisible();
    await page.getByRole('button', { name: 'Rückgängig' }).last().click();
    await expect(page.locator('[data-row]', { hasText: 'Fenster putzen' }).first()).toBeVisible();

    await page.locator('[data-row]', { hasText: 'Fenster putzen' }).first().focus();
    await page.keyboard.press('F2');
    await page.keyboard.type('Weg damit');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('textbox', { name: 'Titel bearbeiten' })).toHaveCount(0);
    await expect(page.locator('[data-row]', { hasText: 'Fenster putzen' }).first()).toBeVisible();
  });
});

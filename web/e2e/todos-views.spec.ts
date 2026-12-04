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

/** Opens a view of the page: on a narrow phone a view that does not fit the row is behind „Mehr ▾“ (QA 7 HD4). */
async function openView(page: Page, name: string) {
  const tab = page.getByRole('button', { name, exact: true });
  if (!(await tab.isVisible())) {
    await page.getByTestId('tabs-more').click();
    await page.getByRole('dialog').getByRole('button', { name, exact: true }).click();
    return;
  }
  await tab.click();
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

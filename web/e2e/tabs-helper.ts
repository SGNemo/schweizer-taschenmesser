import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Selects a tab of `ui/Tabs` inside `scope`. QA 7 HD4: on a phone the row never scrolls, the tabs that do not fit
 * are folded into „Weitere ▾“ and listed in a sheet („Weitere Ansichten“). Clicks the tab in the row when it is
 * there, else opens the sheet of that row and picks it from there. The open tab always stays in the row.
 */
export async function pickTab(page: Page, scope: Locator, name: string, exact = true) {
  const tab = scope.getByRole('button', { name, exact });
  const more = scope.getByTestId('tabs-more');
  // The row measures itself in a layout effect; either the tab or „Weitere ▾“ is there once it rendered.
  await expect(tab.or(more).first()).toBeVisible();
  if (await tab.first().isVisible()) {
    await tab.first().click();
    return;
  }
  await more.first().click();
  await page
    .getByRole('dialog', { name: 'Weitere Ansichten' })
    .getByRole('button', { name, exact })
    .click();
}

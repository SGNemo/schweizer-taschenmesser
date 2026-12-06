import { expect, type Page } from '@playwright/test';

/**
 * QA 7 P15: „Vorschlag ansehen“ for the things without a day – the link at „Noch ohne Tag“ of the planner's overview
 * (beside the folded group on the desktop, inside the opened group on the phone). Opens the proposal's preview; a group
 * it had to open folds again (a scene step: the group keeps its choice on the device).
 */
export async function suggestWeek(page: Page) {
  const link = page.getByTestId('suggest-week');
  const group = page.locator('[data-group="wait"] h2').getByRole('button');
  await expect(link.or(group).first()).toBeVisible();
  const opened =
    !(await link.isVisible()) && (await group.getAttribute('aria-expanded')) !== 'true';
  if (opened) await group.click();
  await link.click();
  await expect(page.getByTestId('plan-preview')).toBeVisible();
  if (opened) await group.click();
}

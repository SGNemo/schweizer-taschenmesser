import { type Page } from '@playwright/test';

/**
 * Opens a view of a page's `Tabs` row (`ui/Tabs`). On a phone (QA 7 HD4) the views that do not fit the row are
 * behind „Weitere ▾“, which opens a sheet; this clicks the tab in the row when it is there and else through the sheet.
 * `nav` is the accessible name of the row (e.g. 'Bereich').
 */
export async function openTab(page: Page, name: string, nav?: string) {
  const row = nav ? page.getByRole('navigation', { name: nav, exact: true }) : page;
  const tab = row.getByRole('button', { name, exact: true });
  const more = row.getByTestId('tabs-more');
  // The row is laid out first (it folds in a layout effect): wait until it shows the tab or „Weitere ▾“.
  await tab.or(more).first().waitFor();
  if (await tab.isVisible()) {
    await tab.click();
    return;
  }
  await more.click();
  await page.getByRole('dialog').getByRole('button', { name, exact: true }).click();
}

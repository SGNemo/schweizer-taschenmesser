import { expect, test } from '@playwright/test';
import { dismissNotices } from './helpers';

/**
 * QA round 8, Z9: on a fresh profile the first direct call of a module that is on only through the default set of a
 * new installation (planner, device) used to land in the library – the routes were built before the start had noted
 * the default set. The address stays, the page shows, on the very first call.
 */
for (const [path, heading] of [
  ['/planner', /Planer/],
  ['/device', /Gerätestatus/],
] as const) {
  test(`fresh profile: the first direct call of ${path} opens the page`, async ({ page }) => {
    // The default set of a new installation, as a real fresh start has it (test builds keep it off otherwise).
    await page.addInitScript(() => localStorage.setItem('__tmDefaultsOn', '1'));
    await dismissNotices(page);
    await page.goto(path);
    await expect(page.locator('main h1')).toHaveText(heading);
    await expect(page).toHaveURL(new RegExp(`${path}(\\?.*)?$`));
    await expect(page.getByText('Dieses Modul ist nicht aktiv.')).toHaveCount(0);
  });
}

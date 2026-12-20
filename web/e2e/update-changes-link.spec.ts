import { expect, test } from '@playwright/test';
import { ready } from './helpers';

// The update pop-up's "Alle Änderungen ansehen" leads to /settings/updates#changelog-history: the patch notes
// must open by themselves there (before the fix the page showed only a closed toggle: "nothing happens").
test('settings → updates: the changelog anchor opens the patch notes', async ({ page }) => {
  await ready(page, '/settings/updates#changelog-history');
  const toggle = page.getByTestId('changelog-history-toggle');
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByTestId('changelog-weeks')).toBeVisible();
});

test('settings → updates: without the anchor the patch notes stay closed', async ({ page }) => {
  await ready(page, '/settings/updates');
  await expect(page.getByTestId('changelog-history-toggle')).toHaveAttribute(
    'aria-expanded',
    'false',
  );
});

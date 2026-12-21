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

// The real click path: an offered update, the button in the pop-up, a real (or touch) click, the notes open.
test('update pop-up: "Alle Änderungen ansehen" is clicked and opens the patch notes', async ({
  page,
}, info) => {
  await ready(page, '/');
  await page.evaluate(() => {
    const store = (
      window as unknown as {
        __nemoUpdateStore: { getState: () => { set: (s: unknown) => void } };
      }
    ).__nemoUpdateStore;
    const notes = Array.from(
      { length: 30 },
      (_, i) => `## Build ${200 + i}\n- feat: Thing ${i}\n- fix: Other ${i}`,
    ).join('\n');
    store.getState().set({
      phase: 'available',
      info: { version: '9.9.9', notes, publishedAt: '2026-12-20T00:00:00Z' },
    });
  });
  const seeAll = page.getByTestId('update-see-all');
  await expect(seeAll).toBeVisible();
  // Nothing may lie over the button: the click must reach it.
  await seeAll.click({ trial: true });
  if (info.project.name === 'pixel-7') await seeAll.tap();
  else await seeAll.click();
  await expect(page).toHaveURL(/\/settings\/updates#changelog-history$/);
  await expect(page.getByTestId('changelog-history-toggle')).toHaveAttribute(
    'aria-expanded',
    'true',
  );
  await expect(page.getByTestId('changelog-weeks')).toBeVisible();
});

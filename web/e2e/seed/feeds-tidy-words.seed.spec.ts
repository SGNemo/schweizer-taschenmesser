import { expect } from '@playwright/test';
import { test } from './helpers';
import { openPage, startSeeded } from './guards';

/**
 * QA 8 O1: in "Aufgeräumt" a feed tile's name breaks at word boundaries, never inside a word ("Tagesberic ht"): the
 * name has the tile's full width under the plate, so the longest word of every title fits on one line.
 */
test.describe('phone', () => {
  test.use({
    viewport: { width: 360, height: 800 },
    seeded: { scale: 'small' },
  });

  test('no feed title is broken inside a word in "Aufgeräumt"', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('tm-pictures', 'tidy'));
    await startSeeded(page, { phone: true });
    await openPage(page, '/feeds');
    await expect(page.getByTestId('feeds-tile').first()).toBeVisible();
    const broken = await page.evaluate(() => {
      const out: string[] = [];
      for (const name of document.querySelectorAll<HTMLElement>(
        '[data-testid="feeds-tile"] [class*="name"]',
      )) {
        const box = name.getBoundingClientRect().width;
        const probe = document.createElement('span');
        probe.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap;font:inherit';
        name.appendChild(probe);
        for (const word of (name.textContent ?? '').split(/[\s-]+/)) {
          probe.textContent = word;
          if (probe.getBoundingClientRect().width > box + 0.5) out.push(word);
        }
        probe.remove();
      }
      return out;
    });
    expect(broken).toEqual([]);
  });
});

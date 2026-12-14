import { expect } from '@playwright/test';
import { test } from './helpers';
import { startSeeded } from './guards';

/**
 * QA 7 W2 rest: „Vorschlag ansehen“ stands at the right end of the folded „Noch ohne Tag“ head, never over its words.
 * It used to fall back to the left edge on the desktop (`--sheet-inset` lives on the day sheet only).
 */
for (const width of [900, 1440, 1920]) {
  test.describe(`${width} px`, () => {
    test.use({
      viewport: { width, height: 900 },
      seeded: { scale: 'medium', desktop: true, preview: true },
    });
    test('the suggest link does not cover the group head', async ({ page }) => {
      test.setTimeout(180_000);
      await startSeeded(page);
      await page.goto('/planner');
      const link = page.getByTestId('suggest-week');
      await expect(link).toBeVisible({ timeout: 30_000 });
      // measured until the columns settle
      await expect(async () => {
        const lb = (await link.boundingBox())!;
        const words = await page.locator('[data-group="wait"] h2').evaluate((h) =>
          [...h.querySelectorAll('*')]
            .filter((e) => !e.children.length && e.textContent?.trim())
            .map((e) => {
              const r = e.getBoundingClientRect();
              return { t: e.textContent!.trim(), x: r.x, right: r.right, y: r.y, bottom: r.bottom };
            }),
        );
        expect(words.length).toBeGreaterThan(0);
        for (const w of words) {
          const apart =
            w.right <= lb.x ||
            w.x >= lb.x + lb.width ||
            w.bottom <= lb.y ||
            w.y >= lb.y + lb.height;
          expect(apart, `„${w.t}“ under the link`).toBe(true);
        }
      }).toPass({ timeout: 10_000 });
    });
  });
}

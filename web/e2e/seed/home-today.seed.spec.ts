import { expect, type Page } from '@playwright/test';
import { test } from './helpers';
import { startSeeded } from './guards';

/**
 * The card „Heute“ (QA round 7 H3), measured on the seeded Dev-Preview (medium, every module on) in the calm view: it
 * holds „Heute dran“ and „Gewohnheiten“ – two columns wide, one column on the phone – and stays ≤ 520 px high at 1440
 * and ≤ 760 px at 412; the routines' and habits' own cards are not repeated beside it.
 */
async function openCalm(page: Page, phone: boolean) {
  await page.addInitScript(() => localStorage.setItem('tm-home-view', 'calm'));
  await startSeeded(page, { phone });
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  const grid = page.getByTestId('home-grid');
  await expect(grid).not.toHaveAttribute('data-settling', { timeout: 15_000 });
  await expect(grid.locator('[class*="skeleton"]')).toHaveCount(0, { timeout: 15_000 });
  return page.getByTestId('widget-todos:next');
}

const cases = [
  { name: 'desktop 1440', viewport: { width: 1440, height: 900 }, phone: false, max: 520 },
  { name: 'phone 412', viewport: { width: 412, height: 915 }, phone: true, max: 760 },
] as const;

for (const c of cases)
  test.describe(`the card „Heute“ – ${c.name}`, () => {
    test.use({
      viewport: c.viewport,
      seeded: { scale: 'medium', desktop: !c.phone, preview: true },
    });

    test(`holds the day's groups and stays ≤ ${c.max} px high`, async ({ page }) => {
      const card = await openCalm(page, c.phone);
      const due = card.getByTestId('today-due');
      const habits = card.getByTestId('today-habits');
      await expect(due).toBeVisible();
      await expect(habits).toBeVisible();
      expect(await due.getByRole('checkbox').count()).toBeLessThanOrEqual(3);
      await expect(habits).not.toContainText('%');
      await expect(page.getByTestId('widget-routines:due')).toHaveCount(0);
      await expect(page.getByTestId('widget-habits:today')).toHaveCount(0);
      const box = (await card.boundingBox())!;
      const d = (await due.boundingBox())!;
      const m = (await card
        .getByTestId('next-card')
        .or(card.locator('ul').first())
        .first()
        .boundingBox())!;
      // wide: the groups stand beside the day's ToDos; narrow: below them
      if (c.phone) expect(d.y).toBeGreaterThan(m.y);
      else expect(d.x).toBeGreaterThan(m.x + 100);
      expect(box.height).toBeLessThanOrEqual(c.max);
      await page.screenshot({
        path: test.info().outputPath(`home-today-${c.phone ? '412' : '1440'}.png`),
        clip: { x: box.x, y: box.y, width: box.width, height: box.height },
      });
    });
  });

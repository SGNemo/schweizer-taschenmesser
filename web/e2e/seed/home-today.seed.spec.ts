import { expect, type Page } from '@playwright/test';
import { overviewBuilt, test } from './helpers';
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
  // a card first stands as a placeholder and is replaced by a new node when it mounts: measure only the built grid
  await overviewBuilt(page);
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
      // the three boxes in one read, retried: a late re-render (a query that answers after the first paint) can
      // swap or move a node between separate `boundingBox` calls (a null box, a wrong order under load)
      const lead = card.getByTestId('next-card').or(card.locator('ul').first()).first();
      await expect(lead).toBeVisible();
      let height = 0;
      await expect(async () => {
        const box = await card.boundingBox();
        const d = await due.boundingBox();
        const m = await lead.boundingBox();
        expect(box && d && m, 'card, „Heute dran“ and the lead are laid out').toBeTruthy();
        // wide: the groups stand beside the day's ToDos; narrow: below them
        if (c.phone) expect(d!.y).toBeGreaterThan(m!.y);
        else expect(d!.x).toBeGreaterThan(m!.x + 100);
        height = box!.height;
      }).toPass({ timeout: 10_000 });
      await card.screenshot({
        path: test.info().outputPath(`home-today-${c.phone ? '412' : '1440'}.png`),
      });
      expect(height).toBeLessThanOrEqual(c.max);
    });
  });

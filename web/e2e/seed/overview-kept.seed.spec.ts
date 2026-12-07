import { expect, type Page } from '@playwright/test';
import { test } from './helpers';
import { startSeeded } from './guards';

/**
 * The overview stays mounted, hidden, while a module is open (`layout/KeptOverview.tsx`): the way back shows the same
 * grid at once instead of building it up again, at the overview's own scroll position; while the module is open its
 * `h1` and page container are the first (and the only `h1`) in `main`. Desktop scrolls in `main`, the phone the document.
 */
const cases = [
  { name: 'desktop', viewport: { width: 1440, height: 900 }, phone: false },
  { name: 'phone', viewport: { width: 412, height: 915 }, phone: true },
] as const;

/** The element the page scrolls in (`layout/AppShell.module.css`). */
const scrollTop = (page: Page, phone: boolean) =>
  page.evaluate(
    (p) => (p ? document.scrollingElement!.scrollTop : document.getElementById('main')!.scrollTop),
    phone,
  );

/** Client-side navigation, as a nav link does it. */
const navigate = (page: Page, to: string) =>
  page.evaluate((path) => {
    history.pushState({}, '', path);
    dispatchEvent(new PopStateEvent('popstate'));
  }, to);

for (const c of cases)
  test.describe(`overview kept while a module is open – ${c.name}`, () => {
    test.use({
      viewport: c.viewport,
      seeded: { scale: 'medium', desktop: !c.phone, preview: true },
    });

    test('the way back keeps the grid and the scroll position; the module owns main h1', async ({
      page,
    }) => {
      await page.addInitScript(() => localStorage.setItem('tm-home-view', 'all'));
      await startSeeded(page, { phone: c.phone });
      await page.goto('/');
      const grid = page.getByTestId('home-grid');
      await expect(grid).not.toHaveAttribute('data-settling', { timeout: 15_000 });
      await grid.evaluate((g) => ((g as unknown as { kept: boolean }).kept = true));
      await page.evaluate(
        (p) => (p ? document.scrollingElement! : document.getElementById('main')!).scrollTo(0, 600),
        c.phone,
      );
      await expect.poll(() => scrollTop(page, c.phone)).toBe(600);

      await navigate(page, '/todos');
      await expect(page.locator('main h1')).toHaveText(/ToDos/);
      await expect(grid).toBeHidden();
      // one `page` in main, the module's: the hidden overview's container is none
      await expect(page.getByTestId('page')).toHaveCount(1);
      expect(
        await page
          .getByTestId('page')
          .evaluate((p) => !p.querySelector('[data-testid="home-grid"]')),
      ).toBe(true);
      // the module page leaves the scroller where it likes; scrolled to its top here
      await page.evaluate(
        (p) => (p ? document.scrollingElement! : document.getElementById('main')!).scrollTo(0, 0),
        c.phone,
      );

      await navigate(page, '/');
      await expect(grid).toBeVisible();
      // the same element, built up: no card waits and the grid does not settle again
      expect(await grid.evaluate((g) => (g as unknown as { kept?: boolean }).kept)).toBe(true);
      await expect(grid).not.toHaveAttribute('data-settling');
      await expect(grid.locator('> [data-wait]')).toHaveCount(0);
      expect(await scrollTop(page, c.phone)).toBe(600);
      await expect(page.locator('main h1')).toHaveCount(1);
    });
  });

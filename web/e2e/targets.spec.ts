import { expect, test } from '@playwright/test';
import { ready } from './helpers';

/**
 * One-hand use on the phone (focus audit 2, package 3): on the main pages every button and link is
 * at least 44 px high and wide, except the controls that look smaller and carry a 44 px hit area on
 * purpose (icon and small buttons, switch tracks, chips, the segment strip, and the module switch of the
 * phone head: QA 7 made the title the switch, its drawn chevron is 10 px and its hit area covers the whole title
 * block, checked below). A calendar day is a whole cell on the phone (QA 8 K1): the PC's 32 px day number with its
 * 44 px strip is no exception here any more.
 */
const PAGES = ['/', '/todos', '/finance', '/notes', '/pantry', '/bookmarks', '/calendar'];

test.describe('Touch targets on the phone', () => {
  test.skip(({ isMobile }) => !isMobile, 'a phone check');

  for (const url of PAGES) {
    test(`${url}: nothing below 44 px that is not a deliberate hit area`, async ({ page }) => {
      await ready(page, url);
      const small = await page.locator('button, a[href]').evaluateAll((els) =>
        els
          .map((el) => ({ el, r: el.getBoundingClientRect() }))
          .filter(
            ({ el, r }) =>
              r.width > 0 &&
              r.height > 0 &&
              (r.height < 44 || r.width < 44) &&
              !el.matches(
                '[class*="_icon_"], [class*="_sm_"], [class*="_track_"], [class*="_chip_"], [class*="_segment_"] button, [data-row], [data-testid="module-switch"]',
              ),
          )
          .map(
            ({ el, r }) =>
              `${el.textContent || el.getAttribute('aria-label')} ${Math.round(r.width)}x${Math.round(r.height)}`,
          ),
      );
      expect(small).toEqual([]);
      // The module switch's hit area is its `::after`, which fills the nearest positioned ancestor.
      for (const sw of await page
        .getByTestId('module-switch')
        .and(page.locator(':visible'))
        .all()) {
        const area = await sw.evaluate((el) => {
          const r = (el as HTMLElement).offsetParent?.getBoundingClientRect();
          return r ? { w: r.width, h: r.height } : null;
        });
        expect(area?.h).toBeGreaterThanOrEqual(44);
        expect(area?.w).toBeGreaterThanOrEqual(44);
      }
    });
  }
});

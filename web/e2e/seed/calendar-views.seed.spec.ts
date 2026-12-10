import { expect } from '@playwright/test';
import { bootDev, SEED_TODAY, test } from './helpers';

/**
 * UI round 6 (docs/qa/round-6/FINDINGS.md S03, S04, U25) on the seeded Dev-Preview (medium, clock 2026-09-29 10:00):
 * month entries are lines with at most three per cell, the week's all-day pane holds three entries per day and never
 * covers a timed block. QA 8 K1 (docs/design/qa8-calendar-phone/PLAN.md): on the phone two toolbar rows, three views,
 * whole day cells and the week strip, at 412 × 915 and 360 × 640.
 */
test.use({ seeded: { scale: 'medium' } });

test.describe('desktop 1920x1080', () => {
  test.use({ viewport: { width: 1920, height: 1080 } });

  test('S03: a month cell shows at most three lines plus "+n weitere"', async ({ page }) => {
    await bootDev(page);
    await page.goto(`/calendar?view=month&date=${SEED_TODAY}`);
    await expect(page.locator('main table')).toBeVisible();
    await expect(page.locator('main td button', { hasText: /weitere$/ }).first()).toBeVisible();
    const perCell = await page
      .locator('main table td')
      .evaluateAll((cells) => cells.map((td) => td.querySelectorAll('li').length));
    // three lines + the "+n" line at most
    expect(Math.max(...perCell)).toBeLessThanOrEqual(4);
  });

  test('S04: the all-day pane holds three entries per day; the 08:00 blocks sit below it', async ({
    page,
  }) => {
    await bootDev(page);
    await page.goto(`/calendar?view=week&date=${SEED_TODAY}`);
    const grid = page.getByRole('group', { name: 'Zeitraster' });
    const pane = grid.getByRole('group', { name: 'Ganztägig und ohne Uhrzeit' });
    await expect(pane).toBeVisible();
    await expect(pane.getByRole('button', { name: /weitere,/ }).first()).toBeVisible();
    const counts = await pane
      .locator('ul')
      .evaluateAll((uls) =>
        uls.map(
          (ul) =>
            [...ul.querySelectorAll('li')].filter((li) => !/weitere/.test(li.textContent ?? ''))
              .length,
        ),
      );
    expect(Math.max(...counts)).toBeLessThanOrEqual(3);
    const block = grid
      .locator(`[data-date="${SEED_TODAY}"] button`, { hasText: 'Medikament' })
      .first();
    await expect(block).toBeVisible();
    const paneBox = (await pane.boundingBox())!;
    await expect
      .poll(async () => (await block.boundingBox())!.y)
      .toBeGreaterThanOrEqual(paneBox.y + paneBox.height - 1);
    const body = grid.locator('div[class*="tgBody"]');
    const { height, hour } = await body.evaluate((el) => ({
      height: el.clientHeight,
      hour: el.scrollHeight / 24,
    }));
    expect(height).toBeGreaterThanOrEqual(8 * hour - 1);
  });
});

/** The ‹ › ⋯ and the head's module switch stay 40 px until package 11 (ui/Button.module.css); nothing else under 44. */
const PACKAGE_11 = '[class*="_icon_"], [data-testid="module-switch"]';

for (const [width, height] of [
  [412, 915],
  [360, 640],
] as const) {
  test.describe(`phone ${width}x${height}`, () => {
    test.use({ viewport: { width, height }, isMobile: true, hasTouch: true });

    test('U25 / QA 8 K1: two toolbar rows above the month grid; views and chips not in one row', async ({
      page,
    }) => {
      await bootDev(page);
      await page.goto(`/calendar?view=month&date=${SEED_TODAY}`);
      const main = page.locator('main');
      await expect(main.locator('table')).toBeVisible();
      // Identity 4.0: the phone has no "Termin eintragen" button in the page (the plus of the bottom bar adds one).
      await expect(main.getByRole('button', { name: 'Termin eintragen' })).toHaveCount(0);
      // The calendar chips moved into the page menu („Kalender …“): no chip row beside the views.
      await expect(main.getByRole('group', { name: 'Kalender' })).toHaveCount(0);
      const views = main.getByRole('group', { name: 'Ansicht' });
      await expect(views.getByRole('button')).toHaveCount(3);
      const firstWeek = (await main.locator('tbody tr').first().boundingBox())!;
      // Was 329 (412) and 363 (360, the title wrapped).
      expect(firstWeek.y).toBeLessThanOrEqual(310);
      // The tightest row: next month, „Heute“ joins the three views – still one line, nothing cut.
      await main.getByRole('button', { name: 'Weiter', exact: true }).tap();
      await expect(main.getByRole('button', { name: 'Heute', exact: true })).toBeVisible();
      expect(await views.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      const row = await views.evaluate((el) =>
        [...el.parentElement!.children].map((c) => Math.round(c.getBoundingClientRect().top)),
      );
      expect(new Set(row).size).toBe(1);
    });

    test('QA 8 K1: views fit, whole-cell targets, the month above the bar, one tap to a day and back', async ({
      page,
    }) => {
      await bootDev(page);
      await page.goto(`/calendar?view=month&date=${SEED_TODAY}`);
      const main = page.locator('main');
      await expect(main.getByTestId('month-dots').first()).toBeVisible();
      const views = main.getByRole('group', { name: 'Ansicht' });
      expect(await views.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      // Every day cell is one button of at least 44 × 44 as an element (no ::after strip).
      const cells = main.getByTestId('month-day');
      // September 2026 has five weeks.
      await expect(cells).toHaveCount(35);
      for (const box of await cells.evaluateAll((els) =>
        els.map((el) => el.getBoundingClientRect().toJSON() as DOMRect),
      )) {
        expect(box.width).toBeGreaterThanOrEqual(44);
        expect(box.height).toBeGreaterThanOrEqual(44);
      }
      // The whole five-week month stands above the bottom bar.
      const bar = (await page.locator('nav[data-bottom-bar]').boundingBox())!;
      const table = (await main.locator('table').boundingBox())!;
      expect(table.y + table.height).toBeLessThanOrEqual(bar.y);
      // Nothing in main under 44 px but the controls of package 11.
      const small = await main.locator('button, a[href]').evaluateAll(
        (els, skip) =>
          els
            .map((el) => ({ el, r: el.getBoundingClientRect() }))
            .filter(
              ({ el, r }) =>
                r.width > 0 && r.height > 0 && (r.width < 44 || r.height < 44) && !el.matches(skip),
            )
            .map(({ el, r }) => `${el.textContent} ${Math.round(r.width)}x${Math.round(r.height)}`),
        PACKAGE_11,
      );
      expect(small).toEqual([]);
      // One tap on the edge of a cell (not its number) opens the day: „Woche“ with that day chosen.
      const day = main.getByRole('button', { name: /^Donnerstag, 1\. Oktober/ });
      const box = (await day.boundingBox())!;
      await page.touchscreen.tap(box.x + box.width - 3, box.y + box.height - 3);
      await expect(page).toHaveURL(/view=day&date=2026-10-01/);
      const strip = main.getByRole('group', { name: 'Tage der Woche' });
      await expect(strip.getByRole('button', { pressed: true })).toHaveAccessibleName(
        /^Donnerstag, 1\. Oktober/,
      );
      for (const b of await strip.getByRole('button').all()) {
        const r = (await b.boundingBox())!;
        expect(r.width).toBeGreaterThanOrEqual(44);
        expect(r.height).toBeGreaterThanOrEqual(44);
      }
      // The week title in one line.
      const title = main.locator('h2');
      await expect(title).toHaveText('KW 40 · 28.9.–4.10.');
      expect(await title.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
      // One tap back to the month.
      await views.getByRole('button', { name: 'Monat' }).tap();
      await expect(main.getByTestId('month-day')).toHaveCount(35);
    });
  });
}

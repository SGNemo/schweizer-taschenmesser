import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { test } from './helpers';
import { openPage, startSeeded } from './guards';

/**
 * Finanzen on the phone and at the desk (QA 8 G5): at 360 px the month table stays inside the page, the "⋯" of a
 * booking stays in its row and 44 px big; at 1440 px the booking column does not break names into 2–3 lines; the way
 * to Abos is a named entry. `MONEY_PHONE_SHOTS=<dir>` writes the pictures for the pull request.
 */
const SHOTS = process.env.MONEY_PHONE_SHOTS;
const SIZES = [
  { width: 1440, height: 900 },
  { width: 412, height: 915 },
  { width: 360, height: 740 },
] as const;

for (const size of SIZES) {
  const phone = size.width < 900;
  test.describe(`finance at ${size.width} px`, () => {
    test.use({
      viewport: size,
      ...(phone ? { isMobile: true, hasTouch: true } : {}),
      seeded: { scale: 'medium', ...(phone ? {} : { desktop: true }), preview: true },
    });

    test('nothing runs over, rows hold their menu, Abos is named', async ({ page }) => {
      test.setTimeout(120_000);
      await startSeeded(page, { phone });
      await openPage(page, '/finance?tab=transactions');
      await expect(page.locator('main li [data-row]').first()).toBeVisible();
      await page.waitForTimeout(400);
      const sideways = () =>
        page.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
        );
      expect(await sideways(), 'bookings scroll sideways').toBe(false);
      const rows = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('main li')]
          .filter((li) => li.querySelector('[data-row]'))
          .slice(0, 12)
          .map((li) => {
            const r = li.getBoundingClientRect();
            const menu = li.querySelector<HTMLElement>('button[aria-label="Weitere Aktionen"]');
            const m = menu?.getBoundingClientRect();
            const name = li.querySelector<HTMLElement>('[data-row]')!;
            const lines = Math.round(
              name.getBoundingClientRect().height /
                parseFloat(getComputedStyle(name).lineHeight || '20'),
            );
            return {
              h: Math.round(r.height),
              menuIn: !m || (m.top >= r.top - 1 && m.bottom <= r.bottom + 1),
              mw: m && Math.round(m.width),
              mh: m && Math.round(m.height),
              lines,
            };
          }),
      );
      if (phone) {
        for (const r of rows) {
          expect(r.menuIn, 'the menu stays in its row').toBe(true);
          expect(r.mh, 'the menu is 44 px').toBeGreaterThanOrEqual(44);
          expect(r.h, 'a booking is not 52 px taller for its menu').toBeLessThanOrEqual(110);
        }
      }
      if (SHOTS) {
        mkdirSync(SHOTS, { recursive: true });
        await page.screenshot({ path: join(SHOTS, `finance-bookings-${size.width}.png`) });
      }
      if (!phone) {
        await page.locator('main li [data-row]').first().click();
        await expect(page.locator('main aside')).toBeVisible();
        const wide = await page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>('main li [data-row]')]
            .slice(0, 8)
            .map((el) => ({
              w: Math.round(el.getBoundingClientRect().width),
              h: Math.round(el.getBoundingClientRect().height),
              t: el.innerText.split('\n')[0],
            })),
        );
        console.log('panel', JSON.stringify(wide));
        if (SHOTS) await page.screenshot({ path: join(SHOTS, `finance-panel-${size.width}.png`) });
      }
      await openPage(page, '/finance?tab=overview');
      await page.waitForTimeout(600);
      if (SHOTS) await page.screenshot({ path: join(SHOTS, `finance-month-${size.width}.png`) });
      // The way to Abos is a named entry of its own, at least 44 px high.
      const subs = page.getByTestId('finance-to-subscriptions');
      await expect(subs).toContainText('Abos ansehen');
      expect((await subs.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      if (!phone) {
        // The month's bookings column keeps a name in one line (QA 8 O16).
        const lines = await page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>('main aside li [data-row] > :first-child')]
            .slice(0, 6)
            .map((el) =>
              Math.round(
                el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight),
              ),
            ),
        );
        console.log('aside', JSON.stringify(lines));
        expect(Math.max(...lines), 'a name breaks in the month column').toBe(1);
      }
      const toggles = page.getByRole('button', { name: 'Als Tabelle anzeigen' });
      for (let i = 0; i < (await toggles.count()); i++) await toggles.nth(i).click();
      await page.waitForTimeout(300);
      console.log(
        'wide',
        size.width,
        await page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>('main *')]
            .filter(
              (el) => el.getBoundingClientRect().right > document.documentElement.clientWidth + 1,
            )
            .slice(0, 6)
            .map(
              (el) =>
                `${el.tagName}.${el.className}:${Math.round(el.getBoundingClientRect().right)}`,
            ),
        ),
      );
      if (SHOTS)
        await page.screenshot({
          path: join(SHOTS, `finance-table-${size.width}.png`),
          fullPage: true,
        });
      expect(await sideways(), 'month scrolls sideways').toBe(false);
    });
  });
}

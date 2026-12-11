import { expect, type Page } from '@playwright/test';
import { test } from './helpers';
import { DESKTOP, PHONE, openPage, startSeeded } from './guards';

/**
 * Long pages on the phone (QA 8 M9, T7-16): „Nach oben“ appears only on scrolling back up more than two screen
 * heights down and leads to the start of the page, focus included; a tap on the bar's active entry does the same.
 * On a short page and on the desktop nothing appears.
 */
const TO_TOP = '[data-testid="to-top"]';

/** Scrolls the phone's page (the document) to `y` and lets the scroll event and a paint pass. */
async function scrollPage(page: Page, y: number) {
  await page.evaluate(async (top) => {
    window.scrollTo({ top, behavior: 'instant' });
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
  }, y);
}

const metrics = (page: Page) =>
  page.evaluate(() => ({
    height: document.documentElement.scrollHeight,
    vh: window.innerHeight,
    y: window.scrollY,
  }));

/** Waits until the seeded content has arrived (it comes after the heading): the page is `screens` heights tall. */
async function longerThan(page: Page, screens: number, what = 'the page is long') {
  await expect
    .poll(
      async () => {
        const m = await metrics(page);
        return m.height / m.vh;
      },
      { message: what },
    )
    .toBeGreaterThan(screens);
}

test.describe('phone', () => {
  test.use({
    viewport: PHONE,
    isMobile: true,
    hasTouch: true,
    seeded: { scale: 'medium', preview: true },
  });

  for (const path of ['/library', '/todos']) {
    test(`${path}: „Nach oben“ only on the way back up far down, and it leads to the start`, async ({
      page,
    }) => {
      test.setTimeout(120_000);
      await startSeeded(page, { phone: true });
      await openPage(page, path);
      await longerThan(page, 3, `${path} is long`);
      const { height, vh } = await metrics(page);
      const button = page.locator(TO_TOP);

      // Down to two screen heights and a little back up: not yet.
      await scrollPage(page, 2 * vh - 50);
      await scrollPage(page, 2 * vh - 250);
      await expect(button).toHaveCount(0);
      // Down to the end: nothing while going down.
      await scrollPage(page, height);
      await expect(button).toHaveCount(0);
      // Back up a bit: there it is, quiet, with text and symbol, 44 px to hit, clear of the plus.
      const end = (await metrics(page)).y;
      await scrollPage(page, end - 300);
      await expect(button).toBeVisible();
      await expect(button).toHaveAccessibleName('Nach oben');
      await expect(button.locator('svg')).toHaveCount(1);
      const hit = await button.evaluate((el) => parseFloat(getComputedStyle(el, '::after').height));
      expect(hit).toBeGreaterThanOrEqual(44);
      const own = (await button.boundingBox())!;
      const plus = (await page.getByTestId('bottom-plus').boundingBox())!;
      const nav = (await page.locator('[data-bottom-bar]').boundingBox())!;
      expect(own.y + own.height, 'above the bottom bar').toBeLessThanOrEqual(nav.y);
      expect(own.x, 'clear of the plus').toBeGreaterThanOrEqual(plus.x + plus.width);
      // Scrolling down again hides it; up again brings it back.
      await scrollPage(page, end - 100);
      await expect(button).toHaveCount(0);
      await scrollPage(page, end - 400);
      await expect(button).toBeVisible();

      await button.click();
      await expect.poll(async () => (await metrics(page)).y).toBe(0);
      await expect(button).toHaveCount(0);
      expect(await page.evaluate(() => document.activeElement?.id)).toBe('main');
      expect(new URL(page.url()).pathname).toBe(path);
    });
  }

  test('with less motion it arrives without animation and jumps at once', async ({ page }) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await startSeeded(page, { phone: true });
    await openPage(page, '/library');
    await longerThan(page, 3);
    const { height } = await metrics(page);
    await scrollPage(page, height);
    await scrollPage(page, (await metrics(page)).y - 300);
    const button = page.locator(TO_TOP);
    await expect(button).toBeVisible();
    expect(
      await button.evaluate((el) => parseFloat(getComputedStyle(el).animationDuration)),
    ).toBeLessThan(0.001);
    await button.click();
    // Read once on purpose: with less motion the page is at its start right away, not after a glide.
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test('a tap on the active entry of the bottom bar far down leads to the start', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    await startSeeded(page, { phone: true });
    // Finanzen: the "Geld" entry leads here. (From the ToDos "Planen" leads to the planner and keeps doing so.)
    await openPage(page, '/finance');
    await longerThan(page, 1.5);
    const { height } = await metrics(page);
    await scrollPage(page, height);
    expect((await metrics(page)).y).toBeGreaterThan(0);
    const active = page.locator('[data-bottom-bar] a[aria-current="page"]');
    await expect(active).toHaveCount(1);
    await active.click();
    await expect.poll(async () => (await metrics(page)).y).toBe(0);
    expect(new URL(page.url()).pathname).toBe('/finance');
    expect(await page.evaluate(() => document.activeElement?.id)).toBe('main');
  });

  test('a short page offers nothing', async ({ page }) => {
    test.setTimeout(120_000);
    await startSeeded(page, { phone: true });
    await openPage(page, '/clock');
    const { height, vh } = await metrics(page);
    expect(height).toBeLessThan(3 * vh);
    await scrollPage(page, height);
    await scrollPage(page, Math.max(0, (await metrics(page)).y - 100));
    await expect(page.locator(TO_TOP)).toHaveCount(0);
  });
});

test.describe('desktop', () => {
  test.use({ viewport: DESKTOP, seeded: { scale: 'medium', desktop: true, preview: true } });

  test('nothing appears at the desk', async ({ page }) => {
    test.setTimeout(120_000);
    await startSeeded(page);
    await openPage(page, '/library');
    // The desktop page scrolls in `#main`.
    const scroll = (y: number) =>
      page.evaluate(async (top) => {
        document.getElementById('main')!.scrollTo({ top, behavior: 'instant' });
        window.scrollTo({ top, behavior: 'instant' });
        for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
      }, y);
    await scroll(20_000);
    await scroll(15_000);
    await expect(page.locator(TO_TOP)).toHaveCount(0);
  });
});

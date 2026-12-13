import { expect, test } from '@playwright/test';
import { ready, showAllWidgets } from './helpers';

/**
 * Living scenes, package 2 (docs/design/living-scenes/CONCEPT-HOME.md): in "Ausführlich" the overview's page takes the
 * day's tone behind plain cards and the head stands on the panorama "Mein Tag"; "Bilder: Aufgeräumt", "Dezent" and the
 * home view "Kurz" keep today's overview. No weather place: the sky is the clock's.
 */
test.beforeEach(async ({ page }) => {
  // Tuesday 2026-09-29, 19:30 local time: the golden hour by the clock.
  await page.clock.setFixedTime(new Date('2026-09-29T19:30:00'));
});

test('"Verspielt": the tone behind the cards and the panorama in the head, cards unchanged', async ({
  page,
}) => {
  await showAllWidgets(page);
  await ready(page, '/');
  const frame = page.locator('[data-view="all"]');
  await expect(frame).toHaveAttribute('data-sky-tone', 'golden');
  await expect(page.getByTestId('panorama')).toBeVisible();
  await expect(page.getByTestId('panorama').locator(':scope > svg')).toHaveAttribute(
    'aria-hidden',
    'true',
  );
  // greeting and date are ordinary text, the page keeps its one h1
  await expect(page.locator('main h1')).toHaveCount(1);
  // the content area is toned (its own layer behind the page, faded in by opacity), the cards keep their surface
  const [main, card] = await Promise.all([
    page.locator('#main').evaluate((el) => getComputedStyle(el, '::before').backgroundColor),
    page
      .locator('[data-testid^="widget-"] > section')
      .first()
      .evaluate((el) => getComputedStyle(el).backgroundColor),
  ]);
  expect(main).not.toBe(card);
  expect(card).toBe('rgb(255, 255, 255)');
  // spots are drawn by now (home pictures): a picture slot only ever sits on a card in scene mode
  const pictures = page.locator('[data-card-picture]');
  await expect(pictures).toHaveCount(
    await page.locator('[data-picture="scene"] [data-card-picture]').count(),
  );
});

for (const [name, choice] of [
  ['Aufgeräumt', 'tidy'],
  ['Dezent', 'subtle'],
] as const)
  test(`"${name}": no panorama${choice === 'tidy' ? ', no tone' : ''}`, async ({ page }) => {
    await showAllWidgets(page);
    await page.addInitScript((c) => localStorage.setItem('tm-pictures', c), choice);
    await ready(page, '/');
    await expect(page.getByTestId('overview-head')).toBeVisible();
    await expect(page.getByTestId('panorama')).toHaveCount(0);
    const tone = page.locator('[data-view="all"]');
    if (choice === 'tidy') await expect(tone).not.toHaveAttribute('data-sky-tone', /.+/);
    else await expect(tone).toHaveAttribute('data-sky-tone', 'golden');
  });

test('the home view "Kurz": no tone, no panorama', async ({ page }) => {
  await ready(page, '/');
  await expect(page.getByTestId('overview-head')).toBeVisible();
  await expect(page.getByTestId('panorama')).toHaveCount(0);
  await expect(page.locator('[data-sky-tone]')).toHaveCount(0);
});

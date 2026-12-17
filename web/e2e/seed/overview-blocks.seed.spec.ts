import { expect, type Page } from '@playwright/test';
import { overviewBuilt, pageSettled, test } from './helpers';
import { startSeeded } from './guards';

/**
 * No odd field on a card (maintainer report 2026-11-29: "bei Chat und Posteingang ist ein komisches Feld in der
 * Übersicht, wie ein Block"). On the overview ("Ausführlich") and in the cockpit, light and dark, every card: a card
 * that is not a scene card has no visible picture slot; no card holds an empty coloured box (a filled box without
 * text, icon or drawing); the `notiz` paper lies on the card's own surface.
 */
test.use({
  seeded: { scale: 'small', desktop: true, preview: true },
  viewport: { width: 1920, height: 1080 },
});
test.setTimeout(180_000);

function oddFields(): string[] {
  const found: string[] = [];
  const transparent = (c: string) => c === 'transparent' || /rgba\(.*,\s*0\)$/.test(c);
  for (const card of document.querySelectorAll<HTMLElement>(
    '[data-testid^="widget-"][data-size]',
  )) {
    const id = card.dataset.testid!;
    const scene = card.dataset.picture === 'scene';
    for (const slot of card.querySelectorAll<HTMLElement>('[data-card-picture]'))
      if (!scene && !slot.hidden && slot.getBoundingClientRect().height > 0)
        found.push(`${id}: a picture slot on a card without a scene`);
    for (const notiz of card.querySelectorAll<HTMLElement>('[data-body="notiz"]'))
      if (!transparent(getComputedStyle(notiz).backgroundColor))
        found.push(`${id}: the notiz paper has a surface of its own`);
    for (const el of card.querySelectorAll<HTMLElement>('section *')) {
      const r = el.getBoundingClientRect();
      if (r.width < 32 || r.height < 32) continue;
      const s = getComputedStyle(el);
      if (transparent(s.backgroundColor) && s.backgroundImage === 'none') continue;
      if (el.closest('[data-card-picture], [data-testid="sky-tile"], [data-variant="scene"]'))
        continue;
      const content =
        (el.textContent ?? '').trim() !== '' ||
        !!el.querySelector('svg, img, canvas, input, button, a, [role="img"]') ||
        el.matches('svg, img, canvas, input, button, a');
      if (!content)
        found.push(
          `${id}: an empty filled box (${el.tagName.toLowerCase()} ${Math.round(r.width)}×${Math.round(r.height)})`,
        );
    }
  }
  return found;
}

async function cards(page: Page) {
  // every card mounted and its pictures settled
  await pageSettled(page); // every card mounted and its pictures in
  const list = page.locator('[data-testid^="widget-"][data-size]');
  for (const card of await list.all()) await card.scrollIntoViewIfNeeded();
  await pageSettled(page);
  return page.evaluate(oddFields);
}

for (const scheme of ['light', 'dark'] as const)
  test(`no card shows an empty field or a picture slot without a picture (${scheme})`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: scheme });
    await page.addInitScript(() => localStorage.setItem('tm-home-view', 'all'));
    await startSeeded(page);
    await page.goto('/');
    await expect(page.getByTestId('home-grid')).toBeVisible();
    await overviewBuilt(page);
    expect(await cards(page), 'overview').toEqual([]);
    await page.getByTestId('cockpit-enter').click();
    await expect(page.getByTestId('cockpit-grid')).toBeVisible();
    expect(await cards(page), 'cockpit').toEqual([]);
  });

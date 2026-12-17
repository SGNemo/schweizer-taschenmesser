import { expect, type Locator } from '@playwright/test';
import { overviewBuilt, test } from './helpers';
import { DESKTOP, PHONE, startSeeded } from './guards';

/**
 * Living scenes, follow-up `fix/sign-colour`: the kit's `.sign` draws every sign in the card's module hue. Under
 * "Bilder: Dezent" the scene cards show their fallback sign (habits: the ring, ToDos: the ticks), which carry no
 * colour of their own – before the fix they were drawn in the text ink.
 */
const FALLBACKS = [
  ['habits:today', 'ring'],
  ['todos:next', 'ticks'],
] as const;

/** The sign's computed colour, the card title's and the module hue's, read inside the card. */
const inks = (card: Locator) =>
  card.evaluate((el) => {
    const sign = el.querySelector('[data-testid="card-sign"]')!;
    const probe = document.createElement('i');
    probe.style.color = 'var(--module-color)';
    el.appendChild(probe);
    const out = {
      sign: getComputedStyle(sign).color,
      title: getComputedStyle(el.querySelector('h2')!).color,
      hue: getComputedStyle(probe).color,
    };
    probe.remove();
    return out;
  });

for (const [name, size] of [
  ['desktop', DESKTOP],
  ['phone', PHONE],
] as const)
  test.describe(name, () => {
    test.use({
      viewport: size,
      seeded: { scale: 'small', desktop: name === 'desktop', preview: true },
    });
    test('"Dezent": the fallback signs of scene cards in the module hue', async ({ page }) => {
      test.setTimeout(180_000);
      await startSeeded(page, { phone: name === 'phone' });
      await page.evaluate(() => {
        localStorage.setItem('tm-home-view', 'all');
        localStorage.setItem('tm-pictures', 'subtle');
      });
      await page.goto('/');
      await expect(page.getByTestId('overview-head')).toBeVisible();
      await overviewBuilt(page);
      for (const [key, sign] of FALLBACKS) {
        const card = page.getByTestId(`widget-${key}`);
        await card.scrollIntoViewIfNeeded();
        await expect(card.getByTestId('card-sign'), key).toHaveAttribute('data-sign', sign);
        const ink = await inks(card);
        expect(ink.sign, key).toBe(ink.hue);
        expect(ink.sign, key).not.toBe(ink.title);
      }
    });
  });

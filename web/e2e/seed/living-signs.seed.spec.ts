import { expect, type Page } from '@playwright/test';
import { test } from './helpers';
import { DESKTOP, PHONE, startSeeded } from './guards';

/**
 * Living scenes, package 8 (docs/design/living-scenes/modules/signs.md): Wochenlast, Laufende Downloads and Vorräte
 * show their sign in the card head – one drawing in the module hue (not the text ink), hidden from assistive tech –
 * and "Bilder: Aufgeräumt" gives the grey mark back. `SHOTS=1` keeps pictures for the PR in `.screens/signs/`.
 */
const CARDS = [
  ['planner:week', 'weekBars'],
  ['downloads:running', 'arrowBand'],
  ['pantry:expiring', 'shelf'],
] as const;

/** The fallback signs of scene cards: shown under "Dezent" (and beyond the scene cap). */
const FALLBACKS = [
  ['habits:today', 'ring'],
  ['todos:open', 'ticks'],
] as const;

/** The sign's computed colour, the card title's and the module hue's, read inside the card. */
const inks = (card: ReturnType<Page['getByTestId']>) =>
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

async function overview(page: Page) {
  await page.evaluate(() => localStorage.setItem('tm-home-view', 'all'));
  await page.goto('/');
  await expect(page.getByTestId('overview-head')).toBeVisible();
}

for (const [name, size] of [
  ['desktop', DESKTOP],
  ['phone', PHONE],
] as const)
  test.describe(name, () => {
    test.use({
      viewport: size,
      seeded: { scale: 'small', desktop: name === 'desktop', preview: true },
    });
    test('the three signs in the module hue, the mark under "Aufgeräumt"', async ({ page }) => {
      test.setTimeout(180_000);
      await startSeeded(page, { phone: name === 'phone' });
      await overview(page);
      for (const [key, sign] of CARDS) {
        if (name === 'phone' && key.startsWith('downloads')) continue; // desktop-only module
        const card = page.getByTestId(`widget-${key}`);
        await card.scrollIntoViewIfNeeded();
        const drawn = card.getByTestId('card-sign');
        await expect(drawn, key).toHaveAttribute('data-sign', sign);
        await expect(drawn).toHaveAttribute('aria-hidden', 'true');
        await expect(card.getByTestId('signature-mark')).toHaveCount(0);
        const [ink, text, hue] = await card.evaluate((el) => {
          const svg = el.querySelector('[data-testid="card-sign"] svg')!;
          const probe = document.createElement('i');
          probe.style.color = 'var(--module-color)';
          el.appendChild(probe);
          const out = [
            getComputedStyle(svg).color,
            getComputedStyle(el.querySelector('h2')!).color,
            getComputedStyle(probe).color,
          ];
          probe.remove();
          return out;
        });
        expect(ink, key).toBe(hue);
        expect(ink, key).not.toBe(text);
        if (process.env.SHOTS)
          await card.screenshot({ path: `.screens/signs/${name}-${key.replace(':', '-')}.png` });
      }
      if (process.env.SHOTS) {
        await page.screenshot({ path: `.screens/signs/${name}-overview.png`, fullPage: true });
        await page.emulateMedia({ colorScheme: 'dark' });
        for (const [key] of CARDS) {
          const card = page.getByTestId(`widget-${key}`);
          if (await card.count())
            await card.screenshot({
              path: `.screens/signs/${name}-dark-${key.replace(':', '-')}.png`,
            });
        }
        await page.emulateMedia({ colorScheme: 'light' });
      }
      await page.evaluate(() => localStorage.setItem('tm-pictures', 'tidy'));
      await page.reload();
      await expect(page.getByTestId('overview-head')).toBeVisible();
      const week = page.getByTestId('widget-planner:week');
      await expect(week.getByTestId('signature-mark')).toBeVisible();
      await expect(page.getByTestId('card-sign')).toHaveCount(0);
    });

    test('"Dezent": the fallback signs of scene cards in the module hue (the kit\'s .sign)', async ({
      page,
    }) => {
      test.setTimeout(180_000);
      await startSeeded(page, { phone: name === 'phone' });
      await page.evaluate(() => localStorage.setItem('tm-pictures', 'subtle'));
      await overview(page);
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

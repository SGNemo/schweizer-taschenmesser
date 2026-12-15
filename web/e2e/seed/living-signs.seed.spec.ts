import { expect, type Page } from '@playwright/test';
import { overviewBuilt, test } from './helpers';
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

async function overview(page: Page) {
  await page.evaluate(() => {
    localStorage.setItem('tm-home-view', 'all');
    // "Ausführlich" folds areas (phone: only the first two open; wide: system closed): open every area here.
    const open = Object.fromEntries(
      ['plan', 'money', 'household', 'knowledge', 'vault', 'system', 'other'].map((a) => [a, true]),
    );
    localStorage.setItem('tm-home-areas', JSON.stringify(open));
  });
  await page.goto('/');
  await expect(page.getByTestId('overview-head')).toBeVisible();
  await overviewBuilt(page);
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
      await overviewBuilt(page);
      const week = page.getByTestId('widget-planner:week');
      await expect(week.getByTestId('signature-mark')).toBeVisible();
      await expect(page.getByTestId('card-sign')).toHaveCount(0);
    });
  });

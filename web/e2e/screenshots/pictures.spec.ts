import { mkdirSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { animationsDone, ready } from '../helpers';

/**
 * "Bilder" (living scenes, package 0) for the PR text: the three choices in Settings → Darstellung and in the setup
 * step "Aussehen", at 1920 and 412, light and dark. Manual tooling: `npm run screenshots -- --project=plain -g Bilder`.
 */
const OUT = process.env.SCREENS_DIR ?? '.screens/pictures';
const VIEWPORTS: [number, number][] = [
  [1920, 1080],
  [412, 915],
];

for (const [w, h] of VIEWPORTS)
  for (const scheme of ['light', 'dark'] as const)
    test(`Bilder ${w} ${scheme}`, async ({ browser }) => {
      mkdirSync(OUT, { recursive: true });
      const context = await browser.newContext({
        viewport: { width: w, height: h },
        colorScheme: scheme,
        reducedMotion: 'reduce',
        locale: 'de-DE',
        serviceWorkers: 'block',
      });
      const page = await context.newPage();
      await page.clock.setFixedTime(new Date('2026-09-29T10:00:00'));
      await ready(page, '/settings/appearance');
      const group = page.getByTestId('appearance-group-pictures');
      await group.locator('summary').click();
      await expect(group.getByRole('radio', { name: 'Verspielt' })).toBeVisible();
      await group.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${OUT}/settings-${w}-${scheme}.png` });
      await group.screenshot({ path: `${OUT}/settings-group-${w}-${scheme}.png` });
      // The setup step, reached from its settings tab.
      await ready(page, '/settings/setup');
      await page
        .getByRole('button', { name: /Einrichtung (erneut )?starten|Fortsetzen/ })
        .first()
        .click();
      const dialog = page.getByRole('dialog', { name: 'Einrichtung' });
      const all = dialog.getByRole('button', { name: 'Alle Schritte ansehen' });
      await all.click();
      await expect(dialog.getByRole('heading', { name: 'Grundlagen' })).toBeVisible();
      await dialog.getByRole('button', { name: 'Weiter' }).click();
      await expect(dialog.getByRole('heading', { name: 'Aussehen' })).toBeVisible();
      await animationsDone(page);
      await page.screenshot({ path: `${OUT}/setup-${w}-${scheme}.png` });
      await context.close();
    });

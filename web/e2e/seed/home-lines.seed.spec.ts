import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';
import { pageSettled, test } from './helpers';
import { startSeeded } from './guards';

/**
 * „Der Tag im Kopf“ (QA 8 T2, `docs/design/qa8-today/PLAN.md`, direction C), on the seeded Dev-Preview (medium) in
 * „Kurz“: the head's lines „Heute“, „Fällig“, „Morgen“ and the title of „Jetzt dran“ stand in the first screen; each
 * line is one link of touch height and at most two rows, without an icon; on the phone the page is shorter than with
 * the switch off (the page as it was).
 */
async function openBrief(page: Page, phone: boolean) {
  await page.addInitScript(() => localStorage.setItem('tm-home-view', 'calm'));
  await startSeeded(page, { phone });
  await page.goto('/');
  await settle(page);
}

async function settle(page: Page) {
  await expect(page.locator('main h1')).toBeVisible();
  const grid = page.getByTestId('home-grid');
  await expect(grid).not.toHaveAttribute('data-settling', { timeout: 15_000 });
  await expect(grid.locator('[class*="skeleton"]')).toHaveCount(0, { timeout: 15_000 });
  await pageSettled(page);
}

/** The page's whole height: the scrolling `main` or the document, whichever scrolls. */
const pageHeight = (page: Page) =>
  page.evaluate(() =>
    Math.max(
      document.getElementById('main')?.scrollHeight ?? 0,
      document.scrollingElement?.scrollHeight ?? 0,
    ),
  );

const cases = [
  { name: 'desktop 1440', viewport: { width: 1440, height: 900 }, phone: false, fold: 900 },
  // the bottom bar takes the rest of the 915 px
  { name: 'phone 412', viewport: { width: 412, height: 915 }, phone: true, fold: 851 },
] as const;

for (const c of cases)
  test.describe(`the morning lines – ${c.name}`, () => {
    test.use({
      viewport: c.viewport,
      seeded: { scale: 'medium', desktop: !c.phone, preview: true },
    });

    test('stand in the first screen with „Jetzt dran“, and shorten the page', async ({ page }) => {
      await openBrief(page, c.phone);
      const lines = page.getByTestId('head-lines');
      await expect(lines).toBeVisible();
      await expect(lines.locator('svg, img')).toHaveCount(0);
      for (const key of ['today', 'due', 'tomorrow']) {
        const line = page.getByTestId(`head-line-${key}`);
        await expect(line, key).toBeVisible();
        const box = (await line.boundingBox())!;
        expect(box.y + box.height, `${key} in the first screen`).toBeLessThan(c.fold);
        expect(box.height, `${key} touch height`).toBeGreaterThanOrEqual(44);
        // at most two rows of text
        const rows = await line
          .locator('span')
          .last()
          .evaluate((el) => {
            const lh = parseFloat(getComputedStyle(el).lineHeight);
            return Math.round(el.getBoundingClientRect().height / lh);
          });
        expect(rows, `${key} rows`).toBeLessThanOrEqual(2);
      }
      // nothing twice: the card names no appointment and no „in n Min“, the strip no ToDo entry
      const card = page.getByTestId('widget-todos:next');
      await expect(card.getByTestId('today-appointments')).toHaveCount(0);
      await expect(card.getByTestId('today-until')).toHaveCount(0);
      await expect(page.getByTestId('attention')).not.toContainText('ToDos für heute');
      const title = card.getByTestId('next-card').locator('[class*="title"]').first();
      await expect(title).toBeVisible();
      const t = (await title.boundingBox())!;
      expect(t.y + t.height, '„Jetzt dran“ title in the first screen').toBeLessThan(c.fold);
      const withLines = await pageHeight(page);
      await page.screenshot({
        path: test.info().outputPath(`home-lines-${c.phone ? '412' : '1440'}.png`),
      });

      // the switch off: the page as it was
      await page.getByRole('button', { name: 'Anpassen' }).click();
      await page.getByRole('button', { name: 'Karten', exact: true }).click();
      await page.getByRole('switch', { name: /Der Tag im Kopf/ }).click();
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Fertig' }).click();
      await settle(page);
      await expect(lines).toHaveCount(0);
      await expect(
        card.getByTestId('today-appointments').or(card.getByTestId('today-until')).first(),
      ).toBeVisible();
      const without = await pageHeight(page);
      test.info().annotations.push({
        type: 'measure',
        description: `height ${without} → ${withLines}; „Jetzt dran“ y ${Math.round(t.y)}`,
      });
      // 412: shorter (the card's appointments left it); 1440: the card's height is its groups' column, which the
      // lines do not change, so the head's lines cost at most a few pixels there
      if (c.phone) expect(withLines).toBeLessThan(without);
      else expect(withLines).toBeLessThanOrEqual(without + 50);
    });

    for (const scheme of ['light', 'dark'] as const)
      test(`axe on „Kurz“ with the lines (${scheme})`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: scheme, reducedMotion: 'reduce' });
        await openBrief(page, c.phone);
        await expect(page.getByTestId('head-lines')).toBeVisible();
        // the head with its lines (the cards below are the seed a11y spec's)
        const results = await new AxeBuilder({ page })
          .include('[data-testid="overview-head"]')
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze();
        expect(
          results.violations.map(
            (v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
          ),
        ).toEqual([]);
      });
  });

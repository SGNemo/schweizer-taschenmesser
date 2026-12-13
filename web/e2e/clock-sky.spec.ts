import { expect, test, type Page } from '@playwright/test';
import { backSettled, enable, showAllWidgets, showPreview } from './helpers';

/**
 * Living scenes, package 5 (docs/design/living-scenes/modules/clock.md): every place's tile on the overview is the sky
 * of its hour over a horizon. The acceptance of A11Y §2: for every hour 0–23 at tile widths 162, 220 and 363 px, the
 * three lines keep ≥ 4.5 : 1 against every rendered pixel under them (sampled from a screenshot with the text hidden),
 * and the word of the line matches the sky. "Bilder: Aufgeräumt" keeps today's plain tiles.
 */
test.use({ timezoneId: 'UTC' });

/** Four zones without summer time, 6 h apart (the card's size m shows four): at UTC 00:00–05:00 they show every hour. */
const PLACES = [
  ['UTC', 'UTC'],
  ['Dhaka', 'Dhaka'],
  ['Tarawa', 'Tarawa'],
  ['Guatemala', 'Guatemala'],
] as const;

const WORDS: Record<string, string> = {
  night: 'Nacht',
  morning: 'Früh',
  day: 'Tag',
  evening: 'Abend',
};

async function addPlace(page: Page, query: string, hit: string) {
  // The plus lives in the phone's bottom bar (QA 7), so the dialog is opened by its address on both.
  await page.goto('/clock?new=1');
  const dialog = page.getByRole('dialog', { name: 'Ort eintragen' });
  await dialog.getByLabel('Stadt oder Zeitzone').fill(query);
  await dialog.getByTestId('clock-hit').filter({ hasText: hit }).first().click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await backSettled(page);
  await expect(page.getByTestId('clock-place').filter({ hasText: hit }).first()).toBeVisible();
}

async function setUp(page: Page, at: string) {
  await page.clock.setFixedTime(new Date(at));
  await showPreview(page);
  await showAllWidgets(page);
  await enable(page, 'clock');
  await page.goto('/clock');
  for (const [q, hit] of PLACES) await addPlace(page, q, hit);
}

/** The lowest contrast of each tile's lines against the pixels under them (text hidden for the shot). */
async function worstContrast(page: Page, width: number) {
  const card = page.getByTestId('widget-clock:places');
  await card.locator('ul').evaluate((ul, w) => {
    (ul as HTMLElement).style.gridTemplateColumns = `repeat(auto-fill, ${w}px)`;
  }, width);
  // the tiles redraw for their new box (ResizeObserver), then the text is measured and hidden
  await page.waitForTimeout(150);
  await card.scrollIntoViewIfNeeded();
  const boxes = await card.locator('li').evaluateAll((lis) => {
    // px inside the card's own screenshot
    const base = lis[0]!.closest('[data-testid="widget-clock:places"]')!.getBoundingClientRect();
    return lis.map((li) => {
      const tile = li.querySelector('[data-testid="sky-tile"]')!;
      const link = tile.querySelector('a')!;
      const spans = Array.from(link.children) as HTMLElement[];
      const rects = spans.flatMap((s) => {
        const r = document.createRange();
        r.selectNodeContents(s);
        return Array.from(r.getClientRects()).map((q) => ({
          x: q.left - base.left,
          y: q.top - base.top,
          w: q.width,
          h: q.height,
        }));
      });
      return {
        ink: getComputedStyle(spans[0]!).color,
        band: li.getAttribute('data-band')!,
        word: spans[2]!.textContent!.split(' · ')[0]!,
        tileW: Math.round(tile.getBoundingClientRect().width),
        rects,
      };
    });
  });
  await page.addStyleTag({
    content: '[data-testid="sky-tile"] a { color: transparent !important; }',
  });
  const shot = (await card.screenshot({ scale: 'css' })).toString('base64');
  const worst = await page.evaluate(
    async ({ shot, boxes }) => {
      const img = await createImageBitmap(
        await (await fetch(`data:image/png;base64,${shot}`)).blob(),
      );
      const c = new OffscreenCanvas(img.width, img.height);
      const g = c.getContext('2d')!;
      g.drawImage(img, 0, 0);
      const lum = (r: number, gg: number, b: number) => {
        const f = (v: number) => {
          const s = v / 255;
          return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        };
        return 0.2126 * f(r) + 0.7152 * f(gg) + 0.0722 * f(b);
      };
      return boxes.map((b) => {
        const [r, gg, bb] = b.ink.match(/\d+/g)!.map(Number) as [number, number, number];
        const li = lum(r, gg, bb);
        let min = Infinity;
        for (const q of b.rects) {
          const d = g.getImageData(
            Math.floor(q.x),
            Math.floor(q.y),
            Math.ceil(q.w),
            Math.ceil(q.h),
          ).data;
          for (let i = 0; i < d.length; i += 4) {
            const lp = lum(d[i]!, d[i + 1]!, d[i + 2]!);
            const ratio = (Math.max(li, lp) + 0.05) / (Math.min(li, lp) + 0.05);
            if (ratio < min) min = ratio;
          }
        }
        return { band: b.band, word: b.word, tileW: b.tileW, min };
      });
    },
    { shot, boxes },
  );
  await page.reload();
  return worst;
}

for (const colorScheme of ['light', 'dark'] as const)
  test.describe(`${colorScheme} theme`, () => {
    test.use({ colorScheme });
    // @desktop: tile widths are forced
    test(
      'every tile keeps 4.5 : 1 under its text at every hour and width; word and sky agree',
      { tag: '@desktop' },
      async ({ page }) => {
        // the widths are set on the grid, so the phone project adds nothing here
        test.setTimeout(180_000);
        await setUp(page, '2026-11-29T00:00:00Z');
        const seen = new Set<string>();
        for (const hour of [0, 1, 2, 3, 4, 5]) {
          await page.clock.setFixedTime(new Date(`2026-11-29T0${hour}:00:00Z`));
          await page.goto('/');
          const card = page.getByTestId('widget-clock:places');
          await expect(card.getByTestId('sky-tile')).toHaveCount(4);
          for (const width of [162, 220, 363]) {
            const rows = await worstContrast(page, width);
            expect(rows).toHaveLength(4);
            if (process.env.CLOCK_SKY_LOG)
              console.log(
                colorScheme,
                hour,
                width,
                JSON.stringify(rows.map((r) => [r.word, r.min.toFixed(2)])),
              );
            for (const row of rows) {
              seen.add(row.band);
              expect.soft(row.tileW, 'tile width').toBe(width);
              expect.soft(row.word, `word of the ${row.band} band`).toBe(WORDS[row.band]);
              expect
                .soft(row.min, `${row.band} at ${width} px, UTC 0${hour}:00`)
                .toBeGreaterThanOrEqual(4.5);
            }
          }
        }
        // four zones 6 h apart at six hours: all 24 hours, so all four bands
        expect([...seen].sort()).toEqual(['day', 'evening', 'morning', 'night']);
      },
    );
  });

test('"Bilder: Aufgeräumt" keeps the plain tiles and the four words', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('tm-pictures', 'tidy'));
  await setUp(page, '2026-11-29T01:00:00Z');
  await page.goto('/');
  const card = page.getByTestId('widget-clock:places');
  await expect(card).toContainText('Dhaka');
  await expect(card.getByTestId('sky-tile')).toHaveCount(0);
  // all four words without their sky: 01:00 here, 07:00 in Dhaka, 13:00 in Tarawa, 19:00 the evening before in Guatemala
  await expect(card).toContainText('Nacht · gleiche Zeit');
  await expect(card).toContainText('Früh · +6 h');
  await expect(card).toContainText('Tag · +12 h');
  await expect(card).toContainText('Abend · gestern · −6 h');
  await page.goto('/clock');
  await expect(page.getByTestId('clock-sky-panel')).toHaveCount(0);
});

test('the page: the sky as a flush panel in each row, the text beside it', async ({ page }) => {
  await setUp(page, '2026-11-29T03:00:00Z');
  await page.goto('/clock');
  const rows = page.getByTestId('clock-place');
  await expect(rows).toHaveCount(4);
  await expect(page.getByTestId('clock-sky-panel')).toHaveCount(4);
  const overlap = await rows.evaluateAll((els) =>
    els.map((row) => {
      const panel = row.querySelector('[data-testid="clock-sky-panel"]')!.getBoundingClientRect();
      const time = row.querySelector('time')!.getBoundingClientRect();
      return time.right > panel.left;
    }),
  );
  expect(overlap).toEqual([false, false, false, false]);
  for (const vp of [
    { width: 1920, height: 1080 },
    { width: 412, height: 915 },
  ]) {
    await page.setViewportSize(vp);
    const scroll = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(scroll).toBeLessThanOrEqual(0);
  }
});

test('a sky tile is one link, 44 px high at least, its focus ring inside the tile; the sky is hidden from readers', async ({
  page,
}) => {
  await setUp(page, '2026-11-29T01:00:00Z');
  await page.goto('/');
  const link = page.getByTestId('widget-clock:places').getByRole('link', { name: /Dhaka/ });
  await link.focus();
  await expect(link).toBeFocused();
  const ring = await link.evaluate((a) => {
    const s = getComputedStyle(a);
    return {
      style: s.outlineStyle,
      width: s.outlineWidth,
      offset: parseFloat(s.outlineOffset),
      h: a.getBoundingClientRect().height,
    };
  });
  expect(ring.style).toBe('solid');
  // drawn inside the link: the tile's overflow would cut a ring outside it
  expect(ring.offset + parseFloat(ring.width)).toBeLessThanOrEqual(0);
  expect(ring.h).toBeGreaterThanOrEqual(44);
  await expect(
    page.getByTestId('widget-clock:places').locator('[data-testid="sky-tile"] > svg').first(),
  ).toHaveAttribute('aria-hidden', 'true');
});

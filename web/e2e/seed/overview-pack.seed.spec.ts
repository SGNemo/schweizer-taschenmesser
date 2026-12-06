import { expect, type Page } from '@playwright/test';
import { test } from './helpers';
import { startSeeded } from './guards';

/**
 * The overview packs its cards without holes (fix "home tiles"; `home/pack.ts`, `usePackedGrid` in `home/masonry.ts`),
 * measured on the seeded Dev-Preview with every module on, in the detailed view, on narrow and wide desktops and on
 * phones (Samsung, Flip open and cover):
 * - the `notiz` body (Chat, Posteingang, Notizen) draws no ruled lines;
 * - no card overlaps another, the grid never overflows sideways;
 * - every card and heading stands at the grid's top or exactly one gap below an item over it (nothing floats);
 * - neighbours side by side are exactly one gap apart;
 * - holes: under a card whose next item below is a one-column card there is none (≤ 1 px). A hole is allowed only
 *   where the item below is a heading or a multi-column card (the ragged end of a band, or a wide card that had to go
 *   under the deepest column it covers when no later one-column card of the band fitted into the hole). Bound: such a
 *   hole is at most `HOLE_MAX`. Measured with gap fill and dead-space
 *   widening (round 2): at most 343 px at 1920, 373 px at 2560, 325 px at 1440/1600, 72 px at 1280 (the seeded
 *   "Heute" card's height changes with the time of day, so the bound keeps some headroom); before the packing (CSS
 *   rows, `align-items: start`) 577 / 626 / 390 / 187 px. The largest left is a band end ("Wissen" at 1920: Posteingang,
 *   two columns wide, goes under the deepest of the columns it covers; no later one-column card is left to fill in);
 * - no dead space: no card has an empty column directly to its right over its whole height (it would have taken it);
 * - a resize (1280 → 1920 → 1280) keeps every invariant and ends in the layout it started from.
 */
test.setTimeout(180_000);

/** Largest hole allowed above a heading or a multi-column card (px); see the comment above. */
const HOLE_MAX = 420;

interface Report {
  cols: number;
  gap: number;
  problems: string[];
  maxHole: number;
  /** Largest empty stretch of one column inside a band (above a card, under a heading or a card), for the record. */
  maxEmpty: number;
}

/**
 * Measures the grid. `unpacked` first takes the packing off (synchronously, so nothing re-packs before the
 * measurement): the plain CSS rows as before, for a comparison only.
 */
function measure({ unpacked, holeMax }: { unpacked: boolean; holeMax: number }): Report {
  const grid = document.querySelector<HTMLElement>('[data-testid="home-grid"]')!;
  if (unpacked) {
    grid.removeAttribute('data-packed');
    for (const el of Array.from(grid.children) as HTMLElement[])
      for (const p of ['grid-column-start', 'grid-column-end', 'grid-row-start', 'grid-row-end'])
        el.style.removeProperty(p);
  }
  const problems: string[] = [];
  const gs = getComputedStyle(grid);
  const gap = parseFloat(gs.columnGap) || 0;
  const cols = gs.gridTemplateColumns.trim().split(/\s+/).length;
  const g = grid.getBoundingClientRect();
  const colWidth = (g.width - gap * (cols - 1)) / cols;
  for (const n of document.querySelectorAll<HTMLElement>('[data-body="notiz"]'))
    if (getComputedStyle(n).backgroundImage !== 'none')
      problems.push(
        `notiz ${n.closest('[data-testid]')?.getAttribute('data-testid')}: ruled lines`,
      );
  if (grid.scrollWidth > grid.clientWidth + 1) problems.push('grid overflows sideways');
  const items = (Array.from(grid.children) as HTMLElement[])
    .map((el) => {
      const r = el.getBoundingClientRect();
      return {
        id: el.getAttribute('data-testid') ?? el.tagName,
        head: (el.getAttribute('data-testid') ?? '').startsWith('home-area-'),
        top: r.top,
        bottom: r.bottom,
        left: r.left,
        right: r.right,
        height: r.height,
        wide: r.width > colWidth + 1,
      };
    })
    .filter((x) => x.height > 0);
  const xOver = (a: (typeof items)[0], b: (typeof items)[0]) =>
    a.left < b.right - 1 && b.left < a.right - 1;
  const yOver = (a: (typeof items)[0], b: (typeof items)[0]) =>
    a.top < b.bottom - 1 && b.top < a.bottom - 1;
  for (const a of items) {
    if (a.left < g.left - 1 || a.right > g.right + 1) problems.push(`${a.id} sticks out`);
    for (const b of items)
      if (a !== b && xOver(a, b) && yOver(a, b)) problems.push(`${a.id} overlaps ${b.id}`);
  }
  let maxHole = 0;
  for (const a of items) {
    // nothing floats: at the grid's top, or one gap under an item over it
    const above = items.filter((b) => b !== a && xOver(a, b) && b.bottom <= a.top + 1);
    const flush =
      Math.abs(a.top - g.top) <= 1 || above.some((b) => Math.abs(a.top - b.bottom - gap) <= 1);
    if (!flush) problems.push(`${a.id} floats`);
    // side by side: one gap to the next item on the right (or a whole empty column between them, a ragged band end
    // that the hole check below judges)
    const right = items
      .filter((b) => b !== a && yOver(a, b) && b.left >= a.right - 1)
      .sort((p, q) => p.left - q.left)[0];
    const apart = right ? right.left - a.right : 0;
    if (right && Math.abs(apart - gap) > 1 && apart < colWidth + 2 * gap - 1)
      problems.push(`${a.id} → ${right.id}: ${Math.round(apart)} px apart`);
    if (a.head) continue;
    // holes below a card
    const below = items
      .filter((b) => b !== a && xOver(a, b) && b.top >= a.bottom - 1)
      .sort((p, q) => p.top - q.top)[0];
    if (!below) continue;
    const hole = below.top - a.bottom - gap;
    maxHole = Math.max(maxHole, hole);
    if (hole <= 1) continue;
    if (!below.head && !below.wide)
      problems.push(`${a.id}: ${Math.round(hole)} px hole above ${below.id}`);
    else if (hole > holeMax)
      problems.push(`${a.id}: ${Math.round(hole)} px hole above ${below.id} (at most ${holeMax})`);
  }
  // No dead space: no card has an empty column directly to its right over its whole height (it would have taken it).
  for (const a of items) {
    if (a.head) continue;
    const from = a.right + gap;
    const to = from + colWidth;
    if (to > g.right + 1) continue;
    const taken = items.some(
      (b) =>
        b !== a &&
        b.left < to - 1 &&
        b.right > from + 1 &&
        b.top < a.bottom + gap - 1 &&
        b.bottom + gap > a.top + 1,
    );
    if (!taken) problems.push(`${a.id}: an empty column beside it`);
  }
  let maxEmpty = 0;
  for (let c = 0; c < cols; c++) {
    const x = g.left + c * (colWidth + gap) + colWidth / 2;
    const stack = items.filter((i) => i.left < x && x < i.right).sort((p, q) => p.top - q.top);
    for (let i = 1; i < stack.length; i++)
      maxEmpty = Math.max(maxEmpty, stack[i]!.top - stack[i - 1]!.bottom - gap);
  }
  return { cols, gap, problems, maxHole: Math.round(maxHole), maxEmpty: Math.round(maxEmpty) };
}

async function openDetailed(page: Page, phone: boolean) {
  await page.addInitScript(() => localStorage.setItem('tm-home-view', 'all'));
  await startSeeded(page, { phone });
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  const grid = page.getByTestId('home-grid');
  await expect(grid).not.toHaveAttribute('data-settling', { timeout: 15_000 });
  await expect(grid.locator('[class*="skeleton"]')).toHaveCount(0, { timeout: 15_000 });
  // every card mounted, its content and pictures in place
  await page.waitForTimeout(1500);
  return grid;
}

async function check(page: Page, minCols: number, record = true) {
  const grid = page.getByTestId('home-grid');
  let report: Report | undefined;
  await expect(async () => {
    // after a frame: a size change re-packs in the next one
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    report = await page.evaluate(measure, { unpacked: false, holeMax: HOLE_MAX });
    expect(report.problems).toEqual([]);
  }).toPass({ timeout: 10_000 });
  expect(report!.cols).toBeGreaterThanOrEqual(minCols);
  if (report!.cols > 1) await expect(grid).toHaveAttribute('data-packed', '');
  else await expect(grid).not.toHaveAttribute('data-packed');
  test.info().annotations.push({
    type: 'pack',
    description: `${report!.cols} columns, gap ${report!.gap}, largest hole ${report!.maxHole} px, largest empty column stretch ${report!.maxEmpty} px, ${await grid.getAttribute('data-pack-rounds')} pack rounds`,
  });
  // For the record: the same page in plain CSS rows (the layout before the packing); never asserted.
  // (it takes the packing off: never in the middle of a test that goes on)
  if (record && report!.cols > 1) {
    const before = await page.evaluate(measure, { unpacked: true, holeMax: Infinity });
    test.info().annotations.push({
      type: 'unpacked',
      description: `largest hole ${before.maxHole} px, largest empty column stretch ${before.maxEmpty} px`,
    });
  }
}

const desktops = [
  { width: 700, height: 800, cols: 1 },
  { width: 1280, height: 800, cols: 2 },
  { width: 1440, height: 900, cols: 2 },
  { width: 1600, height: 900, cols: 2 },
  { width: 1920, height: 1080, cols: 3 },
  { width: 2560, height: 1440, cols: 4 },
];
for (const vp of desktops)
  test.describe(`overview packing – desktop ${vp.width}`, () => {
    test.use({
      viewport: { width: vp.width, height: vp.height },
      seeded: { scale: 'medium', desktop: true, preview: true },
    });
    test('no holes, no overlaps, one gap everywhere, no ruled lines', async ({ page }) => {
      await openDetailed(page, false);
      await check(page, vp.cols === 1 ? 1 : 2);
    });
  });

/** Every card's box relative to the grid, rounded. */
async function rects(page: Page) {
  return page.getByTestId('home-grid').evaluate((grid) => {
    const g = grid.getBoundingClientRect();
    return Object.fromEntries(
      (Array.from(grid.children) as HTMLElement[]).map((el) => {
        const r = el.getBoundingClientRect();
        return [
          el.getAttribute('data-testid') ?? '',
          [r.left - g.left, r.top - g.top, r.width, r.height].map(Math.round),
        ];
      }),
    );
  });
}

test.describe('overview packing – a resize leaves no state behind', () => {
  test.use({
    viewport: { width: 1280, height: 800 },
    seeded: { scale: 'medium', desktop: true, preview: true },
  });
  test('1280 → 1920 → 1280: the same invariants, and the same layout as at first', async ({
    page,
  }) => {
    await openDetailed(page, false);
    await check(page, 2, false);
    const first = await rects(page);
    await page.setViewportSize({ width: 1920, height: 1080 });
    await check(page, 2, false);
    await page.setViewportSize({ width: 1280, height: 800 });
    await check(page, 2, false);
    await expect(async () => {
      const again = await rects(page);
      expect(Object.keys(again)).toEqual(Object.keys(first));
      const moved = Object.keys(first).filter((id) =>
        first[id]!.some((v, k) => Math.abs(v - again[id]![k]!) > 1),
      );
      expect(moved.map((id) => `${id} ${first[id]} → ${again[id]}`)).toEqual([]);
    }).toPass({ timeout: 5_000 });
  });
});

const phones = [
  { width: 412, height: 915, name: 'Samsung' },
  { width: 360, height: 880, name: 'Flip open' },
  { width: 360, height: 420, name: 'Flip cover' },
];
for (const vp of phones)
  test.describe(`overview packing – ${vp.name} ${vp.width}×${vp.height}`, () => {
    test.use({
      viewport: { width: vp.width, height: vp.height },
      seeded: { scale: 'medium', preview: true },
    });
    test('one plain column without holes or overlaps, no ruled lines', async ({ page }) => {
      await openDetailed(page, true);
      await check(page, 1);
    });
  });

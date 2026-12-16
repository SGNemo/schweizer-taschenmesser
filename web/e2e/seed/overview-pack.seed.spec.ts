import { expect, type Page } from '@playwright/test';
import { pageSettled, test } from './helpers';
import { startSeeded } from './guards';

/**
 * The overview packs its cards without any hole (`home/pack.ts`, `usePackedGrid` in `home/masonry.ts`), measured on
 * the seeded Dev-Preview with every module on, in the detailed view, the calm view and the cockpit, on narrow and
 * wide desktops and on phones (Samsung, Flip open and cover). Strict invariants, per grid:
 * - the `notiz` body (Chat, Posteingang, Notizen) draws no ruled lines;
 * - no card overlaps another, the grid never overflows sideways;
 * - every card and heading stands at the grid's top or exactly one gap below an item over it (nothing floats);
 * - neighbours side by side are exactly one gap apart;
 * - no hole: in every column two vertically consecutive items are exactly one gap apart (1 px tolerance), also a
 *   card above a heading or a multi-column card;
 * - band ends may stay open (a card is stretched only down to the card below it, never to the band's end): the next
 *   band's heading sits below the deepest band end (no overlap), and every column holds an item; cards that show only
 *   their empty state (`data-compact`) close their band in full rows one gap below its deepest card;
 * - no dead space: no card has an empty column directly to its right over its whole height;
 * - the layout survives a resize (1280 → 1920 → 1280), hiding / showing a card, a size change and a height change of
 *   a card (the grid re-packs on ResizeObserver).
 */
test.setTimeout(180_000);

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
function measure({ unpacked, testId }: { unpacked: boolean; testId: string }): Report {
  const grid = document.querySelector<HTMLElement>(`[data-testid="${testId}"]`)!;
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
        // a card that shows only its empty state: a slim row in its band's closing rows (`pack.ts`, rule 4)
        compact: el.hasAttribute('data-compact'),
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
  for (const a of items) {
    // nothing floats: at the grid's top, or one gap under an item over it (a closing row of compact cards: under the
    // deepest item of its band, in any column)
    const above = items.filter(
      (b) => b !== a && (xOver(a, b) || a.compact) && b.bottom <= a.top + 1,
    );
    const flush =
      Math.abs(a.top - g.top) <= 1 || above.some((b) => Math.abs(a.top - b.bottom - gap) <= 1);
    if (!flush) problems.push(`${a.id} floats`);
    // side by side: one gap to the next item on the right (or a whole empty column between them)
    const right = items
      .filter((b) => b !== a && yOver(a, b) && b.left >= a.right - 1)
      .sort((p, q) => p.left - q.left)[0];
    const apart = right ? right.left - a.right : 0;
    if (right && Math.abs(apart - gap) > 1 && apart < colWidth + 2 * gap - 1)
      problems.push(`${a.id} → ${right.id}: ${Math.round(apart)} px apart`);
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
  // Per column (sampled at its centre): no hole between a card and the card below it, open band ends allowed, never empty.
  let maxEmpty = 0;
  const seen = new Set<string>();
  for (let c = 0; c < cols; c++) {
    const x = g.left + c * (colWidth + gap) + colWidth / 2;
    const stack = items.filter((i) => i.left < x && x < i.right).sort((p, q) => p.top - q.top);
    if (stack.length === 0) problems.push(`col ${c}: no item`);
    for (let i = 1; i < stack.length; i++) {
      const hole = stack[i]!.top - stack[i - 1]!.bottom - gap;
      if (stack[i]!.head || (stack[i]!.compact && !stack[i - 1]!.compact)) {
        // a band end (a heading or the band's closing row of compact cards): it may stay open, but nothing overlaps it
        if (hole < -1) problems.push(`col ${c}: ${stack[i]!.id} overlaps ${stack[i - 1]!.id}`);
        continue;
      }
      maxEmpty = Math.max(maxEmpty, hole);
      const key = `${stack[i - 1]!.id}|${stack[i]!.id}`;
      if (Math.abs(hole) > 1 && !seen.has(key)) {
        seen.add(key);
        problems.push(
          `col ${c}: ${Math.round(hole)} px between ${stack[i - 1]!.id} and ${stack[i]!.id}`,
        );
      }
    }
  }
  return { cols, gap, problems, maxHole: Math.round(maxEmpty), maxEmpty: Math.round(maxEmpty) };
}

type View = 'all' | 'calm' | 'cockpit';
const gridId = (view: View) => (view === 'cockpit' ? 'cockpit-grid' : 'home-grid');

/** Empties every collection of the given modules (their widgets then show only their empty state). */
async function emptyModules(page: Page, ids: readonly string[]) {
  await page.evaluate(
    (list) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const names = Array.from(db.objectStoreNames).filter((n) =>
            list.some((id) => n.startsWith(`${id}_`)),
          );
          const tx = db.transaction(names, 'readwrite');
          for (const n of names) tx.objectStore(n).clear();
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    ids,
  );
}

async function openView(
  page: Page,
  phone: boolean,
  view: View = 'all',
  empty: readonly string[] = [],
) {
  await page.addInitScript((v) => {
    localStorage.setItem('tm-home-view', v === 'calm' ? 'calm' : 'all');
    if (v === 'cockpit') localStorage.setItem('tm-cockpit', '1');
  }, view);
  await startSeeded(page, { phone });
  if (empty.length > 0) await emptyModules(page, empty);
  await page.goto('/');
  const grid = page.getByTestId(gridId(view));
  if (view === 'cockpit') await expect(grid).toBeVisible({ timeout: 15_000 });
  else await expect(page.locator('main h1')).toBeVisible();
  await expect(grid).not.toHaveAttribute('data-settling', { timeout: 15_000 });
  // every card mounted and showing its content: a placeholder or a card that waits paints its shell already (P5 A)
  await expect(grid.locator('> [data-placeholder], > [data-wait], > [data-loading]')).toHaveCount(
    0,
    {
      timeout: 15_000,
    },
  );
  await expect(grid.locator('[class*="skeleton"]')).toHaveCount(0, { timeout: 15_000 });
  // every card mounted, its content and pictures in place
  await pageSettled(page);
  return grid;
}

async function check(page: Page, minCols: number, record = true, view: View = 'all') {
  const testId = gridId(view);
  const grid = page.getByTestId(testId);
  let report: Report | undefined;
  await expect(async () => {
    // after a frame: a size change re-packs in the next one
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );
    report = await page.evaluate(measure, { unpacked: false, testId });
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
    const before = await page.evaluate(measure, { unpacked: true, testId });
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
  // 2560×1440 at 150 % and 125 % Windows scaling
  { width: 1707, height: 960, cols: 2 },
  { width: 1920, height: 1080, cols: 3 },
  { width: 2048, height: 1152, cols: 3 },
  { width: 2560, height: 1440, cols: 4 },
];
for (const vp of desktops)
  test.describe(`overview packing – desktop ${vp.width}`, () => {
    test.use({
      viewport: { width: vp.width, height: vp.height },
      seeded: { scale: 'medium', desktop: true, preview: true },
    });
    test('no holes, open band ends only, no overlaps, one gap everywhere, no ruled lines', async ({
      page,
    }) => {
      await openView(page, false);
      await check(page, vp.cols === 1 ? 1 : 2);
    });
  });

for (const view of ['calm', 'cockpit'] as const)
  for (const vp of [
    { width: 1280, height: 800 },
    { width: 1920, height: 1080 },
    { width: 2560, height: 1440 },
  ])
    test.describe(`overview packing – ${view} view ${vp.width}`, () => {
      test.use({ viewport: vp, seeded: { scale: 'medium', desktop: true, preview: true } });
      test('no holes, open band ends only, no overlaps', async ({ page }) => {
        await openView(page, false, view);
        await check(page, 2, true, view);
      });
    });

for (const vp of [
  { width: 1700, height: 1000, phone: false },
  { width: 2560, height: 1440, phone: false },
  { width: 412, height: 915, phone: true },
])
  test.describe(`overview packing – empty cards are slim rows (${vp.width})`, () => {
    test.use({
      viewport: { width: vp.width, height: vp.height },
      seeded: { scale: 'medium', desktop: !vp.phone, preview: true },
    });
    test('they close their band in full rows, the other cards keep their rules', async ({
      page,
    }) => {
      // Haushalt and Planen get cards with and without content side by side (maintainer 2026-12-16)
      await openView(page, vp.phone, 'all', ['routines', 'fitness', 'feeds', 'people']);
      await check(page, vp.phone ? 1 : 2, false);
      const compact = page.getByTestId('home-grid').locator('> [data-compact]');
      await expect(compact.first()).toBeVisible();
      const sizes = await compact.evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect();
          const title = el.querySelector('h2 a');
          const h2 = el.querySelector('h2')!.getBoundingClientRect();
          const mark = el.querySelector('[data-testid="signature-mark"]')?.getBoundingClientRect();
          return {
            // the signature mark stays: at the row's right end, centred on the title's line
            markOff: mark
              ? Math.abs(h2.top + h2.height / 2 - (mark.top + mark.height / 2)) +
                (mark.width > 0 && mark.left >= h2.right - 1 && r.right - mark.right < 40 ? 0 : 100)
              : 0,
            id: el.getAttribute('data-testid'),
            height: Math.round(r.height),
            title: title ? Math.round(title.getBoundingClientRect().height) : 0,
            empty: el.querySelector('[data-card-body] [data-empty]') !== null,
          };
        }),
      );
      for (const s of sizes) {
        // one slim row: about the head's height (two lines where a narrow card wraps), the title link a full target
        expect(s.height, s.id!).toBeLessThanOrEqual(vp.phone ? 120 : 100);
        expect(s.title, s.id!).toBeGreaterThanOrEqual(44);
        expect(s.empty, s.id!).toBe(true);
        expect(s.markOff, s.id!).toBeLessThanOrEqual(1);
      }
      // the edit mode keeps the cards in their normal form
      await page.getByRole('button', { name: 'Anpassen', exact: true }).click();
      await expect(page.getByTestId('home-grid').locator('> [data-compact]')).toHaveCount(0);
      await page.getByRole('button', { name: 'Fertig', exact: true }).click();
      await expect(compact.first()).toBeVisible();
      await check(page, vp.phone ? 1 : 2, false);
    });
  });

test.describe('overview packing – changing the cards re-packs without holes (1920)', () => {
  test.use({
    viewport: { width: 1920, height: 1080 },
    seeded: { scale: 'medium', desktop: true, preview: true },
  });
  const CARD = 'widget-finance:balance';

  test('hide and show a card', async ({ page }) => {
    await openView(page, false);
    const card = page.getByTestId('home-grid').getByTestId(CARD);
    await check(page, 3, false);
    await page.getByRole('button', { name: 'Anpassen', exact: true }).click();
    await card.getByRole('button', { name: 'Ausblenden', exact: true }).click();
    await page.getByRole('button', { name: 'Fertig', exact: true }).click();
    await expect(card).toHaveCount(0);
    await check(page, 3, false);
    await page.getByRole('button', { name: 'Anpassen', exact: true }).click();
    await page
      .getByTestId('home-grid')
      .getByTestId(CARD)
      .getByRole('button', { name: 'Einblenden', exact: true })
      .click();
    await page.getByRole('button', { name: 'Fertig', exact: true }).click();
    await expect(card).toHaveCount(1);
    await check(page, 3, false);
  });

  test('change a card size', async ({ page }) => {
    await openView(page, false);
    await page.getByRole('button', { name: 'Anpassen', exact: true }).click();
    const card = page.getByTestId('home-grid').getByTestId(CARD);
    const sizes = card.getByRole('group', { name: /^Größe von / });
    // the last option that is not the current one
    const options = sizes.locator('button, [role="radio"]');
    const n = await options.count();
    for (let i = n - 1; i >= 0; i--) {
      const o = options.nth(i);
      const on = (await o.getAttribute('aria-pressed')) ?? (await o.getAttribute('aria-checked'));
      if (on !== 'true') {
        await o.click();
        break;
      }
    }
    await page.getByRole('button', { name: 'Fertig', exact: true }).click();
    await check(page, 3, false);
  });

  test('the ToDo card gets shorter when its list does (content behind display: contents)', async ({
    page,
  }) => {
    await openView(page, false);
    await check(page, 3, false);
    const todos = page.getByTestId('widget-todos:next');
    const height = () => todos.evaluate((el) => Math.round(el.getBoundingClientRect().height));
    const before = await height();
    const removed = await todos.evaluate((el) => {
      const items = Array.from(el.querySelectorAll('li')).slice(1);
      for (const li of items) li.remove();
      return items.length;
    });
    expect(removed).toBeGreaterThan(0);
    await expect.poll(height).toBeLessThan(before);
    await check(page, 3, false);
  });

  test('a card grows by 237 px and shrinks back', async ({ page }) => {
    await openView(page, false);
    await check(page, 3, false);
    const before = await rects(page);
    await page.getByTestId(CARD).evaluate((el) => {
      const block = document.createElement('div');
      block.setAttribute('data-test-block', '');
      block.style.height = '237px';
      (el.querySelector('section') ?? el).appendChild(block);
    });
    await check(page, 3, false);
    await page.getByTestId(CARD).evaluate((el) => el.querySelector('[data-test-block]')?.remove());
    await check(page, 3, false);
    // the stretched card gets short again: its content is watched, not only its (stretched) box
    await expect.poll(() => rects(page)).toEqual(before);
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
    await openView(page, false);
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
      await openView(page, true);
      await check(page, 1);
    });
  });

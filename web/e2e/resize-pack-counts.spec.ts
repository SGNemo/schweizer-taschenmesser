import { expect, test, type Page } from '@playwright/test';

/**
 * Regression test for the overview packer's resize cost (`home/masonry.ts`): it caches each card's CSS span and the
 * grid's columns by the width probe's container step, and writes only the placement values that changed. Drag
 * 1280 -> 1580 in 30 steps on the unseeded overview (every module on, a few calendar events). Per step it counts
 * layouts + style recalcs (CDP) and the packer's inline style writes (`setProperty`/`removeProperty` of the four grid
 * placement properties and `min-height`).
 * Measured per step (3 runs each, packer before -> after the cached reads):
 *   layouts 8.5 / 8.5 / 8.7 -> 5.2 / 5.6 / 5.5, style recalcs 8.7 / 8.7 / 9.0 -> 5.6 / 5.9 / 6.0
 *   (combined 17.2-17.7 -> 10.8-11.9; limit 14), packer style writes 195 / 202 / 208 -> 54 / 60 / 58 (limit 120).
 * The overview must show every card: the calm default view has one, which packs nothing ("Mehr anzeigen" first).
 *
 * Counts, not times: the numbers do not depend on the machine.
 */
test.use({ viewport: { width: 1280, height: 720 } });
test.skip(
  ({ browserName, isMobile }) => browserName !== 'chromium' || isMobile,
  'CDP metrics, desktop drag',
);

const LAYOUT_STYLE_LIMIT = 14;
const WRITES_LIMIT = 120;

const MODULES = [
  'calendar',
  'todos',
  'finance',
  'invoices',
  'subscriptions',
  'bookmarks',
  'notes',
  'lists',
  'budgets',
  'vault',
  'accounts',
  'pantry',
  'people',
];

/** Enables every module straight into IndexedDB (as e2e/layout.spec.ts does). */
async function enableModules(page: Page) {
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await page.evaluate(
    (ids) =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const env = { createdAt: 1, updatedAt: 1, deviceId: 'e2e', deletedAt: null, _f: {} };
          const tx = db.transaction(['_modules'], 'readwrite');
          for (const id of ids)
            tx.objectStore('_modules').put({ id, enabled: true, dataPolicy: null, ...env });
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
    MODULES,
  );
}

const twoFrames = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );

test('dragging the window keeps layouts and the packer style writes per step low', async ({
  page,
}) => {
  await enableModules(page);
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await expect(page.getByTestId(/^widget-/).first()).toBeVisible();
  // The calm default view shows one card: switch to all cards, the grid the packer works on.
  await page.getByRole('button', { name: /^Mehr anzeigen · \d+ Karten$/ }).click();
  await expect(page.getByTestId('widget-finance:balance')).toBeVisible();
  await expect(page.locator('[data-settling]')).toHaveCount(0);
  const cards = await page.getByTestId(/^widget-/).count();
  expect(cards, 'cards in the grid').toBeGreaterThan(8);

  // Count the packer's inline style writes (placement + stretch) from here on.
  await page.evaluate(() => {
    const w = window as unknown as { __packWrites: number };
    w.__packWrites = 0;
    const props = new Set([
      'grid-column-start',
      'grid-column-end',
      'grid-row-start',
      'grid-row-end',
      'min-height',
    ]);
    const proto = CSSStyleDeclaration.prototype;
    for (const name of ['setProperty', 'removeProperty'] as const) {
      const original = proto[name] as (this: CSSStyleDeclaration, prop: string) => string;
      proto[name] = function (this: CSSStyleDeclaration, prop: string, ...rest: unknown[]) {
        if (props.has(prop)) w.__packWrites++;
        return (original as (...a: unknown[]) => string).call(this, prop, ...rest);
      } as never;
    }
  });
  const writes = () =>
    page.evaluate(() => (window as unknown as { __packWrites: number }).__packWrites);

  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const counts = async () => {
    const { metrics } = await cdp.send('Performance.getMetrics');
    const get = (name: string) => metrics.find((m) => m.name === name)?.value ?? 0;
    return { layouts: get('LayoutCount'), styles: get('RecalcStyleCount') };
  };

  const STEPS = 30;
  let layouts = 0;
  let styles = 0;
  let styleWrites = 0;
  for (let i = 1; i <= STEPS; i++) {
    const width = 1280 + Math.round((300 * i) / STEPS);
    await twoFrames(page); // settle the previous step, so each step is counted alone
    const before = await counts();
    const writesBefore = await writes();
    await page.setViewportSize({ width, height: Math.round((width * 9) / 16) });
    await twoFrames(page);
    const after = await counts();
    layouts += after.layouts - before.layouts;
    styles += after.styles - before.styles;
    styleWrites += (await writes()) - writesBefore;
  }
  const perStep = {
    layouts: layouts / STEPS,
    styles: styles / STEPS,
    styleWrites: styleWrites / STEPS,
  };
  console.log(
    `resize-pack-counts: layouts ${perStep.layouts.toFixed(2)} styles ${perStep.styles.toFixed(2)} writes ${perStep.styleWrites.toFixed(1)}`,
  );

  expect
    .soft(perStep.layouts + perStep.styles, 'layouts + style recalcs per step')
    .toBeLessThanOrEqual(LAYOUT_STYLE_LIMIT);
  expect
    .soft(perStep.styleWrites, 'packer style writes per step')
    .toBeLessThanOrEqual(WRITES_LIMIT);
});

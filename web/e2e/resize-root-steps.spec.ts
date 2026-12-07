import { expect, test, type Page } from '@playwright/test';

/**
 * Regression test for "root font steps" (tokens.css): above 1920 px the root font size changes in fixed steps
 * (16 px, 18 px from 2240 px, 20 px from 3000 px). A fluid root re-derived every rem size on each resize step
 * (overview drag 2000 -> 2560, this spec: the old fluid root measured ~5 layouts + ~6 style recalcs per step with
 * 30 root sizes, the steps ~2.8 + ~2.1 with 2 root sizes; limit: 7 combined).
 *
 * Counts, not times: the numbers do not depend on the machine. Unseeded overview (every module on, a few calendar
 * events): the seeded build of e2e/perf/feel.spec.ts is too heavy for the app suite; the drag measures less
 * than with 31 cards, the counts still separate the fluid root (before) from the steps (after) clearly.
 */
test.use({ viewport: { width: 2000, height: 1125 } });
test.skip(
  ({ browserName, isMobile }) => browserName !== 'chromium' || isMobile,
  'CDP metrics, desktop drag',
);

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

test('dragging the window above 1920 px changes the root font once and keeps layout counts low', async ({
  page,
}) => {
  await enableModules(page);
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await expect(page.getByTestId(/^widget-/).first()).toBeVisible();
  await expect(page.locator('[data-settling]')).toHaveCount(0);

  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  const counts = async () => {
    const { metrics } = await cdp.send('Performance.getMetrics');
    const get = (name: string) => metrics.find((m) => m.name === name)?.value ?? 0;
    return { layouts: get('LayoutCount'), styles: get('RecalcStyleCount') };
  };

  const STEPS = 30;
  const fontSizes = new Set<string>();
  let layouts = 0;
  let styles = 0;
  for (let i = 1; i <= STEPS; i++) {
    const width = 2000 + Math.round((560 * i) / STEPS);
    await twoFrames(page); // settle the previous step, so each step is counted alone
    const before = await counts();
    await page.setViewportSize({ width, height: Math.round((width * 9) / 16) });
    await twoFrames(page);
    const after = await counts();
    layouts += after.layouts - before.layouts;
    styles += after.styles - before.styles;
    // Read after the metrics of this step, so the probe's own style recalc is not counted.
    fontSizes.add(await page.evaluate(() => getComputedStyle(document.documentElement).fontSize));
  }
  const perStep = { layouts: layouts / STEPS, styles: styles / STEPS };
  console.log(`root-steps: font sizes ${[...fontSizes].join(',')}, per step`, perStep);

  expect.soft([...fontSizes].length, 'distinct root font sizes').toBeLessThanOrEqual(2);
  expect
    .soft(perStep.layouts + perStep.styles, 'layouts + style recalcs per step')
    .toBeLessThanOrEqual(7);
});

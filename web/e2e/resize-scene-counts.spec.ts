import { expect, test, type Page } from '@playwright/test';

/**
 * Regression test for the scene pictures' resize cost (`ui/scene/SceneSvg.tsx`, `morph.ts`, `useBox.ts`): a picture
 * drawn again for a new box changes only the nodes whose markup changed instead of being rebuilt through `innerHTML`;
 * the clock tile's text box is read in the shared observer's read phase and drawn in the same commit as its box; the
 * ToDo card renders only when it crosses its wide threshold. Drag 1280 -> 1580 in 30 steps on the unseeded overview
 * (every module on, "Mehr anzeigen"). Counts per drag: React commits (a minimal devtools hook) and the elements added
 * inside the scene pictures (`MutationObserver`), and how many pictures there are.
 * Measured (3 runs each, before -> after, 2 pictures: the panorama and one card picture):
 *   React commits per drag 68 / 63 / 62 -> 35 / 36 / 39 / 42 (limit 50),
 *   elements added inside the pictures per step 129.8 / 125.1 / 125.1 -> 0.8 / 0.8 / 0.9 (limit 30).
 *
 * Counts, not times: the numbers do not depend on the machine.
 */
test.use({ viewport: { width: 1280, height: 720 } });
test.skip(({ browserName, isMobile }) => browserName !== 'chromium' || isMobile, 'desktop drag');

const COMMITS_LIMIT = 50;
const ADDED_PER_STEP_LIMIT = 30;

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
  'pantry',
  'people',
  'clock',
  'weather',
];

/** Enables every module straight into IndexedDB (as e2e/resize-pack-counts.spec.ts does). */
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

/** A minimal React devtools hook (as e2e/perf/feel.spec.ts): counts commits while `__countCommits` is set. */
function commitHook() {
  const w = window as unknown as Record<string, unknown> & { __commits: number };
  w.__commits = 0;
  w.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    renderers: new Map(),
    supportsFiber: true,
    inject: () => 1,
    onScheduleFiberRoot() {},
    onCommitFiberUnmount() {},
    onPostCommitFiberRoot() {},
    checkDCE() {},
    onCommitFiberRoot() {
      if (w.__countCommits) w.__commits++;
    },
  };
}

const twoFrames = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );

const PICTURES = ['panorama', 'sky-tile', 'card-picture', 'weather-scene']
  .map((id) => `[data-testid="${id}"] > svg, svg[data-testid="${id}"]`)
  .join(', ');

test('dragging the window redraws the scene pictures without rebuilding them, in few commits', async ({
  page,
}) => {
  await page.addInitScript(commitHook);
  await enableModules(page);
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await expect(page.getByTestId(/^widget-/).first()).toBeVisible();
  // the panorama belongs to „Ausführlich“; „Mehr anzeigen“ no longer switches the view (QA 8 T1)
  await page
    .getByRole('group', { name: 'Übersicht' })
    .getByRole('button', { name: 'Ausführlich' })
    .click();
  await expect(page.getByTestId('widget-finance:balance')).toBeVisible();
  await expect(page.locator('[data-settling]')).toHaveCount(0);
  // the pictures follow once the page stands (`hold.ts`)
  await expect(page.locator('[data-testid="panorama"] > svg')).toHaveCount(1);
  const pictures = await page.locator(PICTURES).count();

  // From here on: elements added inside the pictures, and React commits.
  await page.evaluate((sel) => {
    const w = window as unknown as { __added: number; __countCommits: boolean; __commits: number };
    w.__added = 0;
    const mo = new MutationObserver((records) => {
      for (const r of records)
        for (const n of Array.from(r.addedNodes))
          if (n instanceof Element) w.__added += 1 + n.querySelectorAll('*').length;
    });
    for (const svg of Array.from(document.querySelectorAll(sel)))
      mo.observe(svg, { childList: true, subtree: true });
    w.__commits = 0;
    w.__countCommits = true;
  }, PICTURES);

  const STEPS = 30;
  for (let i = 1; i <= STEPS; i++) {
    const width = 1280 + Math.round((300 * i) / STEPS);
    await page.setViewportSize({ width, height: Math.round((width * 9) / 16) });
    await twoFrames(page);
  }
  await twoFrames(page);
  const { added, commits } = await page.evaluate(() => {
    const w = window as unknown as { __added: number; __commits: number; __countCommits: boolean };
    w.__countCommits = false;
    return { added: w.__added, commits: w.__commits };
  });
  console.log(
    `resize-scene-counts: pictures ${pictures} commits ${commits} added per step ${(added / STEPS).toFixed(1)}`,
  );

  expect(pictures, 'scene pictures on the overview').toBeGreaterThanOrEqual(1);
  expect.soft(commits, 'React commits per drag').toBeLessThanOrEqual(COMMITS_LIMIT);
  expect
    .soft(added / STEPS, 'elements added inside the scene pictures per step')
    .toBeLessThanOrEqual(ADDED_PER_STEP_LIMIT);
});

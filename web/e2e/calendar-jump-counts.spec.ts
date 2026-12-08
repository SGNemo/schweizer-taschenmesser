import { expect, test, type Page } from '@playwright/test';

/**
 * Regression test for the calendar's window jump 1600×900 → 2560×1440 (resize phase 2, calendar jump): the month
 * view shows more lines per day at the larger window (`useLineLimit`, 3 → 6), and every new line's title reads
 * "Werte ausblenden" (`ItemTitle` → `useAmountMask` → `core/focus/hideValues.ts`). Each reader ran its own
 * `useLiveQuery` on `_meta`, so every new line did one IndexedDB read and its answer re-rendered that line in a React
 * commit of its own (feel run, seeded build, 4×: 35–40 commits for the jump). Now one shared live query
 * (`useSharedLiveQuery`) answers all readers, and a new line gets the known value in its first render.
 *
 * Unseeded app, calendar module on, 180 events in the month of the fixed date (6 a day). Per jump, until the
 * lines are there and the page has been quiet: React commits, and lines in the month view (the jump must add some).
 * Measured (4 runs of 3 jumps each; before -> after): commits per jump 6–49 (highest per run 20 / 21 / 49 / 20) -> 1 in
 * every jump; lines 120 -> 180 in both. How many reads one commit takes up varies, so the old count spreads: the limit
 * (3) sits above the new count and below the old highest per run, which the test checks.
 *
 * Counts, not times: the numbers do not depend on the machine.
 */
test.use({ viewport: { width: 1600, height: 900 } });
test.skip(
  ({ browserName, isMobile }) => browserName !== 'chromium' || isMobile,
  'desktop month lines',
);

const COMMITS_LIMIT = 3;
const TODAY = '2026-09-29';

/** Calendar on and 180 events in September 2026, straight into IndexedDB (as e2e/sidebar-toggle-counts.spec.ts). */
async function prepare(page: Page) {
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await page.evaluate(
    () =>
      new Promise<void>((resolve, reject) => {
        const open = indexedDB.open('taschenmesser');
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const env = { createdAt: 1, updatedAt: 1, deviceId: 'e2e', deletedAt: null, _f: {} };
          const tx = db.transaction(['_modules', 'calendar_event'], 'readwrite');
          tx.objectStore('_modules').put({
            id: 'calendar',
            enabled: true,
            dataPolicy: null,
            ...env,
          });
          for (let i = 0; i < 180; i++) {
            const day = String(1 + (i % 30)).padStart(2, '0');
            tx.objectStore('calendar_event').put({
              id: `jump-${i}`,
              title: `Termin ${i + 1}`,
              allDay: false,
              startDate: `2026-09-${day}`,
              startTime: `${String(8 + Math.floor(i / 30)).padStart(2, '0')}:00`,
              ...env,
            });
          }
          tx.oncomplete = () => {
            db.close();
            resolve();
          };
          tx.onerror = () => reject(tx.error);
        };
      }),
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

/** Resolves once no React commit came for `ms` (at most `cap` ms). */
const quietCommits = (page: Page, ms = 500, cap = 5000) =>
  page.evaluate(
    ([ms, cap]) =>
      new Promise<void>((resolve) => {
        const w = window as unknown as { __commits: number };
        const start = performance.now();
        let last = w.__commits;
        let since = performance.now();
        const tick = () => {
          const now = performance.now();
          if (w.__commits !== last) {
            last = w.__commits;
            since = now;
          }
          if (now - since >= ms || now - start >= cap) resolve();
          else setTimeout(tick, 50);
        };
        tick();
      }),
    [ms, cap] as const,
  );

const lines = (page: Page) => page.locator('main table li button').count();

test('calendar month: the window jump to 2560×1440 renders the new lines in few commits', async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T10:00:00`));
  await page.addInitScript(commitHook);
  await prepare(page);
  await page.goto('/calendar?view=month');
  await expect(page.getByText('Termin 1', { exact: true }).first()).toBeVisible();
  await quietCommits(page);
  const before = await lines(page);

  const commits: number[] = [];
  let wide = 0;
  for (let i = 0; i < 3; i++) {
    await page.evaluate(() => {
      const w = window as unknown as { __commits: number; __countCommits: boolean };
      w.__commits = 0;
      w.__countCommits = true;
    });
    await page.setViewportSize({ width: 2560, height: 1440 });
    await expect.poll(() => lines(page)).toBeGreaterThan(before);
    await quietCommits(page);
    wide = await lines(page);
    commits.push(
      await page.evaluate(() => {
        const w = window as unknown as { __commits: number; __countCommits: boolean };
        w.__countCommits = false;
        return w.__commits;
      }),
    );
    await page.setViewportSize({ width: 1600, height: 900 });
    await expect.poll(() => lines(page)).toBe(before);
    await quietCommits(page);
  }
  const after = await lines(page);
  console.log(`calendar jump: lines ${before} -> ${wide}, commits per jump ${commits.join(' / ')}`);
  expect(after).toBe(before);
  expect(Math.max(...commits), 'React commits per jump').toBeLessThanOrEqual(COMMITS_LIMIT);
});

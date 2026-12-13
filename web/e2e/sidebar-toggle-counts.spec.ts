import { expect, test, type CDPSession, type Page } from '@playwright/test';
import { animationsDone, pageSettled } from './helpers';

/**
 * Regression test for the sidebar toggle's cost (`layout/Sidebar.tsx`, resize phase 2 package 4): the rail and the
 * wide sidebar are one tree (the parts only one form shows are kept and hidden, the footer and the toggle are the same
 * elements), the shell keys on attributes the pages set (`layout/pageMark.ts`) instead of `:has()` over the page, and
 * no loaded rule has a `:has()` with a child after it (the weather card's `:has(> .widgetScene) > …` made Chromium
 * restyle nearly the whole document on DOM changes anywhere; pinned by `src/ui/hasSelectors.test.ts`). Unseeded app at
 * 1920×1080, every module on, the overview with every card ("Mehr anzeigen"), then the finance page reached in the app
 * (the overview's sheets stay loaded). Per click on "Einklappen" / "Seitenleiste ausklappen", three times each, until two frames and
 * 300 ms after it: React commits, layouts + style recalcs (CDP), elements whose style was recalculated (trace,
 * `UpdateLayoutTree` elementCount), nodes added or removed in the sidebar; the focus stays on the toggle.
 * Measured per click (median of 6 clicks; 3 runs each gave the same numbers; before -> after):
 *   elements restyled: overview 1829 -> 163, finance 430 -> 182 (limit 300),
 *   nodes added or removed in the sidebar: 151 / 196 -> 10 (limit 40),
 *   clicks after which the toggle kept the focus: 0 -> 6 of 6,
 *   React commits 3 / 2 -> 2 / 2 (limit 3), layouts + style recalcs 16 / 9 -> 17 / 10 (limit 22: after the fold the
 *   toggle stays under the pointer and its tooltip fades in, one element per frame; these two do not tell the builds
 *   apart and only guard against more work coming back).
 *
 * Counts, not times: the numbers do not depend on the machine.
 */
test.use({ viewport: { width: 1920, height: 1080 } });
test.skip(
  ({ browserName, isMobile }) => browserName !== 'chromium' || isMobile,
  'CDP metrics, desktop sidebar',
);

const COMMITS_LIMIT = 3;
const LAYOUT_STYLE_LIMIT = 22;
const RESTYLED_LIMIT = 300;
const SIDEBAR_NODES_LIMIT = 40;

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

/** Enables every module straight into IndexedDB (as e2e/resize-scene-counts.spec.ts does). */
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

async function cdpCounts(cdp: CDPSession) {
  const { metrics } = await cdp.send('Performance.getMetrics');
  const get = (n: string) => metrics.find((m) => m.name === n)?.value ?? 0;
  return get('LayoutCount') + get('RecalcStyleCount');
}

/** Elements restyled while `fn` runs: the sum of `UpdateLayoutTree` elementCount in a trace. */
async function restyled(cdp: CDPSession, fn: () => Promise<void>): Promise<number> {
  await cdp.send('Tracing.start', {
    transferMode: 'ReturnAsStream',
    traceConfig: { includedCategories: ['devtools.timeline'] },
  });
  await fn();
  const done = new Promise<string>((resolve) =>
    cdp.once('Tracing.tracingComplete', (e: { stream?: string }) => resolve(e.stream ?? '')),
  );
  await cdp.send('Tracing.end');
  const stream = await done;
  let text = '';
  for (;;) {
    const chunk = (await cdp.send('IO.read', { handle: stream })) as { data: string; eof: boolean };
    text += chunk.data;
    if (chunk.eof) break;
  }
  await cdp.send('IO.close', { handle: stream });
  const parsed = JSON.parse(text) as
    | { traceEvents: { name: string; ph: string; args?: { elementCount?: number } }[] }
    | { name: string; ph: string; args?: { elementCount?: number } }[];
  const events = Array.isArray(parsed) ? parsed : parsed.traceEvents;
  return events
    .filter((e) => e.name === 'UpdateLayoutTree' && e.ph === 'X')
    .reduce((a, e) => a + (e.args?.elementCount ?? 0), 0);
}

const median = (v: number[]) => [...v].sort((a, b) => a - b)[v.length >> 1]!;

async function clicks(page: Page, cdp: CDPSession) {
  const rows: {
    commits: number;
    counts: number;
    restyled: number;
    nodes: number;
    focused: boolean;
  }[] = [];
  for (let i = 0; i < 6; i++) {
    const name = i % 2 === 0 ? 'Einklappen' : 'Seitenleiste ausklappen';
    const toggle = page.getByRole('button', { name, exact: true });
    await page.evaluate(() => {
      const w = window as unknown as {
        __countCommits: boolean;
        __commits: number;
        __nodes: number;
        __mo?: MutationObserver;
      };
      w.__nodes = 0;
      w.__mo = new MutationObserver((records) => {
        for (const r of records)
          for (const n of [...Array.from(r.addedNodes), ...Array.from(r.removedNodes)])
            if (n instanceof Element) w.__nodes += 1 + n.querySelectorAll('*').length;
      });
      w.__mo.observe(document.querySelector('[data-testid="sidebar"]')!, {
        childList: true,
        subtree: true,
      });
      w.__commits = 0;
      w.__countCommits = true;
    });
    const before = await cdpCounts(cdp);
    const styled = await restyled(cdp, async () => {
      await toggle.click();
      await twoFrames(page);
      await animationsDone(page); // the sidebar has finished its width change
    });
    const counts = (await cdpCounts(cdp)) - before;
    const { commits, nodes } = await page.evaluate(() => {
      const w = window as unknown as {
        __countCommits: boolean;
        __commits: number;
        __nodes: number;
        __mo: MutationObserver;
      };
      w.__countCommits = false;
      w.__mo.disconnect();
      return { commits: w.__commits, nodes: w.__nodes };
    });
    // The toggle keeps the focus across the switch (one element in both forms).
    const focused = await page.evaluate(
      () => document.activeElement?.closest('[data-testid="sidebar"] button') != null,
    );
    rows.push({ commits, counts, restyled: styled, nodes, focused });
    await animationsDone(page);
  }
  return {
    focusKept: rows.filter((r) => r.focused).length,
    commits: median(rows.map((r) => r.commits)),
    counts: median(rows.map((r) => r.counts)),
    restyled: median(rows.map((r) => r.restyled)),
    nodes: median(rows.map((r) => r.nodes)),
  };
}

test('folding and unfolding the sidebar swaps no DOM and restyles little of the page', async ({
  page,
}) => {
  await page.addInitScript(commitHook);
  await enableModules(page);
  await page.goto('/');
  await expect(page.locator('main h1')).toBeVisible();
  await expect(page.getByTestId(/^widget-/).first()).toBeVisible();
  await page.getByRole('button', { name: /^Mehr anzeigen · \d+ Karten$/ }).click();
  await expect(page.getByTestId('widget-finance:balance')).toBeVisible();
  await expect(page.locator('[data-settling]')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Einklappen', exact: true })).toBeVisible();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');

  const overview = await clicks(page, cdp);
  // In the app, so the overview's sheets (the weather card's among them) stay loaded.
  await page.evaluate(() => {
    history.pushState(null, '', '/finance');
    dispatchEvent(new PopStateEvent('popstate'));
  });
  await expect(page.locator('main h1')).toHaveText(/Finanzen/);
  await pageSettled(page);
  const finance = await clicks(page, cdp);
  console.log(`sidebar-toggle-counts: overview ${JSON.stringify(overview)}`);
  console.log(`sidebar-toggle-counts: finance ${JSON.stringify(finance)}`);

  for (const [where, m] of [
    ['overview', overview],
    ['finance', finance],
  ] as const) {
    expect.soft(m.commits, `${where}: React commits per click`).toBeLessThanOrEqual(COMMITS_LIMIT);
    expect
      .soft(m.counts, `${where}: layouts + style recalcs per click`)
      .toBeLessThanOrEqual(LAYOUT_STYLE_LIMIT);
    expect
      .soft(m.restyled, `${where}: elements restyled per click`)
      .toBeLessThanOrEqual(RESTYLED_LIMIT);
    expect.soft(m.focusKept, `${where}: clicks after which the toggle kept the focus`).toBe(6);
    expect
      .soft(m.nodes, `${where}: nodes added or removed in the sidebar per click`)
      .toBeLessThanOrEqual(SIDEBAR_NODES_LIMIT);
  }
});

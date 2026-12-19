import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, type Page } from '@playwright/test';
import { test } from '../seed/helpers';
import { startSeeded } from '../seed/guards';

/**
 * Layout shift while a page loads (manual tooling, not part of `npm run e2e` / CI): opens each page directly on the
 * seeded Dev-Preview build and sums the `layout-shift` entries (PerformanceObserver, the same entries CLS is made
 * of) from navigation until the page has been quiet for SHIFT_SETTLE ms. Phone 412×915 (touch) and desktop
 * 1440×900, SHIFT_RUNS runs each; the table shows the median and the largest shift with its time and the nodes
 * that moved, so a jump can be traced to its element.
 *
 * Env: SHIFT_PAGES (comma list of paths, default `/timetrack,/todos`), SHIFT_RUNS (3), SHIFT_RATE (CPU slow-down
 * through CDP, 1), SHIFT_SETTLE (ms without a new shift after the heading, 2000), SHIFT_KINDS (`phone,desktop`),
 * SHIFT_LABEL, SHIFT_OUT (`node_modules/.cache/shift`). Usage: `npm run measure:shift`.
 */

const PAGES = (process.env.SHIFT_PAGES ?? '/timetrack,/todos')
  .split(',')
  .map((p) => p.trim())
  .filter(Boolean);
const RUNS = Number(process.env.SHIFT_RUNS ?? 3);
const RATE = Number(process.env.SHIFT_RATE ?? 1);
const SETTLE = Number(process.env.SHIFT_SETTLE ?? 2000);
const KINDS = (process.env.SHIFT_KINDS ?? 'phone,desktop').split(',');
const LABEL = process.env.SHIFT_LABEL ?? 'shift';
const OUT = process.env.SHIFT_OUT ?? 'node_modules/.cache/shift';
const PHONE = { width: 412, height: 915 };
const DESKTOP = { width: 1440, height: 900 };

interface Shift {
  t: number;
  v: number;
  input: boolean;
  nodes: string[];
}

/** Init script: collects every layout shift of the document with the nodes that moved. */
function shiftProbe() {
  const w = window as unknown as { __shifts: Shift[] };
  w.__shifts = [];
  const name = (n: Node | null): string => {
    if (!(n instanceof Element)) return n ? n.nodeName.toLowerCase() : '?';
    const id = n.getAttribute('data-testid');
    const cls = typeof n.className === 'string' ? n.className.split(/\s+/)[0] : '';
    return `${n.tagName.toLowerCase()}${id ? `[${id}]` : ''}${cls ? `.${cls}` : ''}`;
  };
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        const s = e as PerformanceEntry & {
          value: number;
          hadRecentInput: boolean;
          sources?: {
            node: Node | null;
            previousRect: DOMRectReadOnly;
            currentRect: DOMRectReadOnly;
          }[];
        };
        w.__shifts.push({
          t: Math.round(s.startTime),
          v: s.value,
          input: s.hadRecentInput,
          nodes: (s.sources ?? []).map(
            (src) =>
              `${name(src.node)} y${Math.round(src.previousRect.y)}→${Math.round(src.currentRect.y)} h${Math.round(src.previousRect.height)}→${Math.round(src.currentRect.height)}`,
          ),
        });
      }
    }).observe({ type: 'layout-shift', buffered: true });
  } catch {
    // no layout-shift entries in this engine
  }
}

interface Sample {
  cls: number;
  count: number;
  last: number;
  top: Shift | null;
}

async function measure(page: Page, path: string): Promise<Sample> {
  await page.goto(path);
  await expect(page.locator('main h1').first(), path).toBeVisible({ timeout: 60_000 });
  // Quiet = no new shift for SETTLE ms (polled); capped at 20 s.
  let seen = -1;
  let since = Date.now();
  const began = Date.now();
  while (Date.now() - since < SETTLE && Date.now() - began < 20_000) {
    // fixed wait on purpose: poll interval of the quiet-window loop, quiet is defined by time
    await page.waitForTimeout(100);
    const n = await page.evaluate(
      () => (window as unknown as { __shifts: Shift[] }).__shifts.length,
    );
    if (n !== seen) {
      seen = n;
      since = Date.now();
    }
  }
  const shifts = (
    await page.evaluate(() => (window as unknown as { __shifts: Shift[] }).__shifts)
  ).filter((s) => !s.input);
  const top = shifts.reduce<Shift | null>((a, s) => (!a || s.v > a.v ? s : a), null);
  return {
    cls: shifts.reduce((a, s) => a + s.v, 0),
    count: shifts.length,
    last: shifts.length ? shifts[shifts.length - 1].t : 0,
    top,
  };
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor((s.length - 1) / 2)] : 0;
};
const r4 = (x: number) => Math.round(x * 10_000) / 10_000;

async function run(page: Page, kind: 'phone' | 'desktop') {
  test.setTimeout(3_600_000);
  await page.addInitScript(shiftProbe);
  await startSeeded(page, { phone: kind === 'phone' });
  if (RATE !== 1) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
  }
  const raw: Record<string, Sample[]> = {};
  for (let r = 0; r < RUNS; r++)
    for (const path of PAGES) (raw[path] ??= []).push(await measure(page, path));

  const summary = Object.fromEntries(
    Object.entries(raw).map(([path, xs]) => {
      const worst = xs.reduce((a, s) => (s.cls > a.cls ? s : a));
      return [
        path,
        {
          cls: r4(median(xs.map((s) => s.cls))),
          max: r4(Math.max(...xs.map((s) => s.cls))),
          shifts: median(xs.map((s) => s.count)),
          lastMs: median(xs.map((s) => s.last)),
          top: worst.top ? { ...worst.top, v: r4(worst.top.v) } : null,
          runs: xs.map((s) => r4(s.cls)),
        },
      ];
    }),
  );
  console.log(
    `\n${LABEL} ${RATE}x ${kind} ${kind === 'phone' ? '412×915' : '1440×900'} (${RUNS} runs)`,
  );
  console.table(
    Object.entries(summary).map(([path, s]) => ({
      page: path,
      'cls (median)': s.cls,
      'cls (max)': s.max,
      shifts: s.shifts,
      'last ms': s.lastMs,
      'top shift': s.top ? `${s.top.v} @${s.top.t} ms` : '',
    })),
  );
  for (const [path, s] of Object.entries(summary))
    if (s.top)
      console.log(`${path} top shift nodes: ${s.top.nodes.join(' | ') || '(none reported)'}`);
  let commit = '';
  try {
    commit = execSync('git rev-parse --short HEAD').toString().trim();
  } catch {
    // not a checkout
  }
  mkdirSync(OUT, { recursive: true });
  const file = `${OUT}/${LABEL}-${RATE}x-${kind}.json`;
  writeFileSync(
    file,
    JSON.stringify(
      {
        meta: { label: LABEL, rate: RATE, runs: RUNS, kind, commit, settleMs: SETTLE },
        pages: summary,
      },
      null,
      2,
    ),
  );
  console.log(`written ${file}`);
}

test.describe('phone 412×915', () => {
  test.skip(!KINDS.includes('phone'), 'SHIFT_KINDS');
  test.use({
    viewport: PHONE,
    isMobile: true,
    hasTouch: true,
    seeded: { scale: 'medium', preview: true },
  });
  test('shift', async ({ page }) => run(page, 'phone'));
});

test.describe('desktop 1440×900', () => {
  test.skip(!KINDS.includes('desktop'), 'SHIFT_KINDS');
  test.use({ viewport: DESKTOP, seeded: { scale: 'medium', desktop: true, preview: true } });
  test('shift', async ({ page }) => run(page, 'desktop'));
});

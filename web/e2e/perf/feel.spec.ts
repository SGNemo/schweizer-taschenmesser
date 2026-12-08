import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, type CDPSession, type Page } from '@playwright/test';
import { mainNav, openNavArea } from '../helpers';
import { test } from '../seed/helpers';
import { startSeeded } from '../seed/guards';
import {
  arm,
  cdpDeltas,
  feelProbe,
  med,
  metrics,
  nativeFrames,
  readTrace,
  startTrace,
  waitSettled,
  type Arm,
  type CpuProfile,
  type Feel,
} from './feelProbe';

/**
 * "How the app feels" (manual tooling, `npm run measure:feel`; not in CI or `npm run e2e`). Same set-up as the click
 * measurement (e2e/perf/click.spec.ts): seeded Dev-Preview build (`medium`) on :4174, every module of the window on,
 * the overview in "Ausführlich" (`tm-home-view=all`), dark scheme, fixed date, CPU slowed through CDP.
 *
 * Env: FEEL_RUNS (5), FEEL_RATE (4; 1 = unthrottled), FEEL_LABEL (`baseline`), FEEL_OUT (node_modules/.cache/feel),
 * FEEL_ONLY (comma list of scenario names or prefixes), FEEL_PHONE=0 (skip the phone pass),
 * FEEL_PROFILE=1 (CDP CPU profile around the fullscreen scenarios and the drags: self time per file and per function – best on an
 * unminified build, `vite build --mode e2e-seed --outDir dist-e2e-seed --minify false`),
 * FEEL_TRACE=1 (Chrome trace of the fullscreen-on, drag, jump and sidebar scenarios: main-thread/raster time per event,
 * forced layouts, per drag step),
 * FEEL_RENDERS=1 (React commits and rendered components through a minimal devtools hook; adds walk cost).
 *
 * Every scenario runs from a start mark to "settled": no DOM mutation in `main`, no pending IndexedDB request and no
 * long task for QUIET ms (capped at CAP); `settled` is the time of the last such activity after the mark (the quiet
 * window is not counted). Per scenario: `first` (first frame after the trigger, double rAF), CDP `Performance` deltas
 * (task/script/layout/style ms, layout and style counts; mark to end of the quiet window), long tasks (max, sum,
 * count), mutation batches in `main`, IndexedDB requests. Fullscreen scenarios also run a second, separate pass
 * (`…-stable`) that samples the bounding rects of the cards every frame: `rectLast` = the last frame in which any
 * rect changed, `rectFrames` = frames with a change (kept apart: reading rects each frame forces layouts of its own).
 *
 * Above full HD (`wideRun`; the root font size steps there: 16 px, 18 px from 2240 px, 20 px from 3000 px, tokens.css):
 * window drags 1280→1580 and 2000→2560 px (30 steps each, `stepMed`/`stepP95`/`stepMax` per step), jumps 1600×900 ↔
 * 2560×1440 and sidebar off/on at 1920 and 2560 px, each on the overview, calendar, finance and settings.
 * `rootChanges` = distinct root font sizes seen in the scenario (drags: read once per step after the step's frame
 * is timed; jumps and sidebar: before the trigger and at settled).
 *
 * Clock: the seed helpers fix the date with `page.clock.setFixedTime`, which also replaces `performance`,
 * `requestAnimationFrame` (timer-driven, 16 ms) and friends. The probe keeps the native ones and puts rAF and
 * `performance` back after the seed start, so frames are real frames for the app and the probe; `Date` stays fixed.
 */
const RUNS = Number(process.env.FEEL_RUNS ?? 5);
const RATE = Number(process.env.FEEL_RATE ?? 4);
const LABEL = process.env.FEEL_LABEL ?? 'baseline';
const OUT = process.env.FEEL_OUT ?? 'node_modules/.cache/feel';
const ONLY = process.env.FEEL_ONLY?.split(',').filter(Boolean);
const PROFILE = process.env.FEEL_PROFILE === '1';
const TRACE = process.env.FEEL_TRACE === '1';
const RENDERS = process.env.FEEL_RENDERS === '1';
const QUIET = 500;
const CAP = 15_000;

const DESKTOP = { width: 1280, height: 800 };
const FULL = { width: 1920, height: 1080 };
const PHONE = { width: 412, height: 915 };
const PHONE_ROTATED = { width: 915, height: 412 };
const MODULES = ['calendar', 'finance', 'mail'] as const;
const GRID = '[data-testid="home-grid"]';
/** Pages of the scenarios above full HD (`wideRun`). */
const WIDE_PAGES = ['overview', 'calendar', 'finance', 'settings'] as const;
const JUMP_SMALL = { width: 1600, height: 900 };
const JUMP_BIG = { width: 2560, height: 1440 };

const wanted = (name: string) => !ONLY || ONLY.some((o) => name === o || name.startsWith(o));

/** Numbers of one measurement; optional fields only where the scenario has them. */
type Sample = Record<string, number | boolean | string | Record<string, number> | undefined>;

// ---------------------------------------------------------------------------------------------------------------
// In-page probe (feelProbe.ts)

/**
 * "More than two minutes away" without waiting: remembers the pending `setTimeout`s of 60–120 s (the shared queries'
 * linger, `core/modules/sharedQuery.ts`) and `__feelAway()` fires them at once, as two minutes would have.
 */
function awayTimers() {
  const st = window.setTimeout.bind(window);
  const ct = window.clearTimeout.bind(window);
  const pending = new Map<number, () => void>();
  window.setTimeout = ((fn: TimerHandler, ms?: number, ...args: unknown[]) => {
    if (typeof fn !== 'function' || !ms || ms < 60_000 || ms > 120_000) return st(fn, ms, ...args);
    const run = () => {
      pending.delete(id);
      (fn as (...a: unknown[]) => void)(...args);
    };
    const id = st(run, ms) as unknown as number;
    pending.set(id, run);
    return id;
  }) as typeof window.setTimeout;
  window.clearTimeout = ((id?: number) => {
    if (id !== undefined) pending.delete(id);
    ct(id);
  }) as typeof window.clearTimeout;
  (window as unknown as { __feelAway: () => number }).__feelAway = () => {
    const due = [...pending];
    for (const [id, run] of due) {
      ct(id);
      run();
    }
    return due.length;
  };
}

// ---------------------------------------------------------------------------------------------------------------
// CDP helpers (the rest in feelProbe.ts)

/**
 * Self time of a CDP CPU profile (ms, sampled), per file or per function, the largest first; native time, GC and idle
 * as `=…` totals. Copied from click.spec.ts (`selfTimeByFile`) with the mode as a parameter.
 */
function selfTime(profile: CpuProfile, mode: 'file' | 'fn', top: number): Record<string, number> {
  const byNode = new Map(profile.nodes.map((n) => [n.id, n]));
  const out: Record<string, number> = {};
  const totals: Record<string, number> = {};
  (profile.samples ?? []).forEach((id, i) => {
    const node = byNode.get(id);
    const dt = (profile.timeDeltas?.[i] ?? 0) / 1000;
    const url = node?.callFrame.url ?? '';
    const name = node?.callFrame.functionName ?? '';
    const file = url
      ? url.replace(/^.*\/assets\//, '').replace(/-[\w-]{8}\.js$/, '')
      : `(${name || '?'})`;
    // Anonymous functions (callbacks) are told apart by their line (1-based) in the file.
    const fn = name || `(anonymous):${(node?.callFrame.lineNumber ?? -1) + 1}`;
    const key = mode === 'fn' && url ? `${file}:${fn}` : file;
    if (!url && ['(idle)', '(program)', '(garbage collector)', '(root)'].includes(name)) {
      const k = `=${name.replace(/[()]/g, '')}`;
      totals[k] = (totals[k] ?? 0) + dt;
      return;
    }
    totals['=js'] = (totals['=js'] ?? 0) + dt;
    out[key] = (out[key] ?? 0) + dt;
  });
  return Object.fromEntries([
    ...Object.entries(totals).map(([k, v]) => [k, Math.round(v)] as const),
    ...Object.entries(out)
      .sort((a, b) => b[1] - a[1])
      .slice(0, top)
      .map(([k, v]) => [k, Math.round(v * 10) / 10] as const),
  ]);
}

// ---------------------------------------------------------------------------------------------------------------
// Scenarios

interface Ctx {
  page: Page;
  cdp: CDPSession;
  raw: Record<string, Sample[]>;
  profiles: Record<string, Record<string, number>[]>;
  traces: Record<string, Record<string, unknown>[]>;
}

/** Arms the probe, runs `trigger`, waits for settled; CDP deltas around it. Optional CPU profile / trace. */
async function measure(
  c: Ctx,
  name: string,
  o: Arm & { extra?: string; profile?: boolean; trace?: boolean; steps?: number },
  trigger: () => Promise<void>,
): Promise<Sample> {
  const prof = PROFILE && o.profile;
  const trace = TRACE && o.trace;
  if (prof) {
    await c.cdp.send('Profiler.enable');
    await c.cdp.send('Profiler.setSamplingInterval', { interval: 200 });
    await c.cdp.send('Profiler.start');
  }
  if (trace) await startTrace(c.cdp);
  const before = await metrics(c.cdp);
  if (o.first !== 'cold') await c.page.evaluate(arm, o);
  await trigger();
  const r = (await c.page.evaluate(waitSettled, [QUIET, CAP, o.extra ?? ''] as const)) as Sample & {
    frames?: number[] | null;
  };
  const after = await metrics(c.cdp);
  if (prof) {
    const { profile } = (await c.cdp.send('Profiler.stop')) as { profile: CpuProfile };
    (c.profiles[`${name}:file`] ??= []).push(selfTime(profile, 'file', 12));
    (c.profiles[`${name}:fn`] ??= []).push(selfTime(profile, 'fn', 30));
  }
  if (trace) (c.traces[name] ??= []).push(await readTrace(c.cdp, o.steps));
  const { frames, ...rest } = r;
  const sample: Sample = { ...rest, ...cdpDeltas(before, after) };
  if (!RENDERS) {
    delete sample.commits;
    delete sample.rendered;
  } else {
    const rendered = rest.rendered as Record<string, number>;
    sample.renderedTotal = Object.values(rendered).reduce((a, b) => a + b, 0);
    sample.rendered = Object.fromEntries(
      Object.entries(rendered)
        .sort((a, b) => b[1] - a[1])
        .slice(0, Number(process.env.FEEL_TOP ?? 15)),
    );
  }
  if (!o.rects) {
    delete sample.rectLast;
    delete sample.rectFrames;
  }
  if (frames) Object.assign(sample, frameStats(frames));
  (c.raw[name] ??= []).push(sample);
  return sample;
}

function frameStats(times: number[]) {
  const iv = times.slice(1).map((t, i) => t - times[i]!);
  const s = [...iv].sort((a, b) => a - b);
  const q = (p: number) => s[Math.min(s.length - 1, Math.floor(p * s.length))] ?? 0;
  return {
    frameCount: iv.length,
    frameMed: Math.round(q(0.5) * 10) / 10,
    frameP95: Math.round(q(0.95) * 10) / 10,
    frameMax: Math.round((s.at(-1) ?? 0) * 10) / 10,
    framesOver33: iv.filter((x) => x > 33).length,
  };
}

/** Waits until the page is quiet (same rule as `settled`), outside any measurement. */
async function quiet(page: Page, extra = '') {
  await page.evaluate(arm, { first: 'now' } as Arm);
  await page.evaluate(waitSettled, [QUIET, CAP, extra] as const);
}

async function openOverview(page: Page) {
  await page.goto('/');
  await expect(page.locator(GRID)).toBeVisible({ timeout: 30_000 });
  await quiet(page, 'grid');
}

const RECTS_HOME = `${GRID} > *`;
const RECTS_PAGE = 'main > *, main > * > *';

/** Resize on/off with metrics, then a separate pass with the rect sampler. */
async function fullscreen(
  c: Ctx,
  base: string,
  small: { width: number; height: number },
  big: { width: number; height: number },
  rects: string,
) {
  const { page } = c;
  await measure(c, `fullscreen-on-${base}`, { first: 'resize', profile: true, trace: true }, () =>
    page.setViewportSize(big),
  );
  await measure(c, `fullscreen-off-${base}`, { first: 'resize', profile: true }, () =>
    page.setViewportSize(small),
  );
  // Stability pass: rects every frame (forces layouts of its own, hence not mixed with the numbers above).
  await measure(c, `fullscreen-on-${base}-stable`, { first: 'resize', rects }, () =>
    page.setViewportSize(big),
  );
  await measure(c, `fullscreen-off-${base}-stable`, { first: 'resize', rects }, () =>
    page.setViewportSize(small),
  );
}

async function scrollOverview(c: Ctx, name: string) {
  const { page } = c;
  const box = await page.evaluate(() => {
    const main = document.querySelector('main')!;
    const scroller =
      main.scrollHeight > main.clientHeight + 4 && getComputedStyle(main).overflowY !== 'visible'
        ? main
        : (document.scrollingElement as HTMLElement);
    scroller.scrollTop = 0;
    const r = main.getBoundingClientRect();
    return {
      x: r.x + r.width / 2,
      y: Math.min(innerHeight - 40, r.y + r.height / 2),
      range: scroller.scrollHeight - scroller.clientHeight,
      own: scroller === main,
    };
  });
  await page.mouse.move(box.x, box.y);
  await quiet(page);
  const s = await measure(c, name, { first: 'now', frames: true }, async () => {
    for (let i = 0; i < 60; i++) {
      await page.mouse.wheel(0, 120);
      await page.evaluate(
        () =>
          new Promise<void>((r) => (window as unknown as { __feel: Feel }).__feel.raf(() => r())),
      );
    }
    // Stop the frame log at the last wheel step, not at settled.
    await page.evaluate(() => {
      const f = (window as unknown as { __feel: Feel }).__feel;
      if (f.frames) (f as unknown as { log: number[] }).log = f.frames;
      f.frames = null;
      // The wheel steps are activity too: settled counts from the last one on.
      f.busyUntil = f.now();
      (f as unknown as { scrollMs: number }).scrollMs = f.busyUntil - f.t0;
    });
  });
  const { log, scrollMs } = await page.evaluate(() => {
    const f = (window as unknown as { __feel: { log?: number[]; scrollMs?: number } }).__feel;
    return { log: f.log ?? [], scrollMs: Math.round(f.scrollMs ?? 0) };
  });
  Object.assign(s, frameStats(log), { scrollRange: box.range, scrollMs });
  const top = await page.evaluate(() => {
    const main = document.querySelector('main')!;
    return Math.max(main.scrollTop, document.scrollingElement?.scrollTop ?? 0);
  });
  s.scrolledTo = top;
}

async function desktopRun(c: Ctx) {
  const { page } = c;
  await page.setViewportSize(DESKTOP);
  // 1 start
  if (wanted('start-overview')) {
    await page.goto('/settings');
    await quiet(page, 'h1');
    await measure(c, 'start-overview', { first: 'cold', extra: 'grid' }, async () => {
      await page.goto('/', { waitUntil: 'commit' });
    });
  } else await openOverview(page);
  await quiet(page, 'grid');
  // 2, 3
  if (wanted('fullscreen-on-overview') || wanted('fullscreen-off-overview'))
    await fullscreen(c, 'overview', DESKTOP, FULL, RECTS_HOME);
  // 4 drag
  if (wanted('resize-drag-overview')) {
    await page.setViewportSize({ width: 1000, height: 800 });
    await quiet(page, 'grid');
    const steps: number[] = [];
    await measure(
      c,
      'resize-drag-overview',
      { first: 'now', profile: true, trace: true },
      async () => {
        for (let i = 1; i <= 30; i++) {
          const t = await page.evaluate(() => (window as unknown as { __feel: Feel }).__feel.now());
          await page.setViewportSize({ width: 1000 + i * 30, height: 800 });
          const done = await page.evaluate(
            () =>
              new Promise<number>((r) => {
                const f = (window as unknown as { __feel: Feel }).__feel;
                f.raf(() => f.raf(() => r(f.now())));
              }),
          );
          steps.push(done - t);
        }
      },
    );
    const s = c.raw['resize-drag-overview']!.at(-1)!;
    const sorted = [...steps].sort((a, b) => a - b);
    s.stepMed = Math.round(sorted[Math.floor(sorted.length / 2)]!);
    s.stepP95 = Math.round(sorted[Math.floor(sorted.length * 0.95)]!);
    s.stepMax = Math.round(sorted.at(-1)!);
    await page.setViewportSize(DESKTOP);
    await quiet(page, 'grid');
  }
  // 6 cockpit
  if (wanted('cockpit')) {
    await measure(c, 'cockpit-on', { first: 'input' }, () =>
      page.getByTestId('cockpit-enter').click(),
    );
    await measure(c, 'cockpit-off', { first: 'input' }, () => page.keyboard.press('Escape'));
    await expect(page.locator(GRID)).toBeVisible();
    await quiet(page, 'grid');
  }
  // 8 scroll
  if (wanted('scroll-overview')) await scrollOverview(c, 'scroll-overview');
  // 7 module switch
  if (wanted('module-switch')) {
    await openOverview(page);
    const hops: [string, string, string | null][] = [
      ['calendar', '/calendar', 'Planen'],
      ['todos', '/todos', 'Planen'],
      ['finance', '/finance', 'Geld'],
      ['overview', '/', null],
    ];
    for (const [id, href, area] of hops) {
      if (area) await openNavArea(page, area);
      const link = mainNav(page).locator(`a[href="${href}"]`).first();
      await measure(
        c,
        `module-switch-${id}`,
        { first: 'input', extra: id === 'overview' ? 'grid' : 'h1', profile: true, trace: true },
        () => link.click(),
      );
      await expect(page).toHaveURL(new RegExp(`${href === '/' ? '/$' : href}`));
    }
    // The way back after more than two minutes in a module: the lingering queries have stopped.
    await openNavArea(page, 'Planen');
    await mainNav(page).locator('a[href="/calendar"]').first().click();
    await quiet(page, 'h1');
    const fired = await page.evaluate(() =>
      (window as unknown as { __feelAway: () => number }).__feelAway(),
    );
    expect(fired).toBeGreaterThan(0);
    await quiet(page, 'h1');
    await measure(
      c,
      'module-switch-overview-away',
      { first: 'input', extra: 'grid', profile: true },
      () => mainNav(page).locator('a[href="/"]').first().click(),
    );
    await expect(page).toHaveURL(/\/$/);
  }
  // 5 modules
  for (const id of MODULES) {
    if (!wanted(`fullscreen-on-${id}`) && !wanted(`fullscreen-off-${id}`)) continue;
    await page.goto(`/${id}`);
    await quiet(page, 'h1');
    await fullscreen(c, id, DESKTOP, FULL, RECTS_PAGE);
  }
  // 9 around and above full HD
  await wideRun(c);
}

/** Root font size of the document (px). */
const rootPx = (page: Page) =>
  page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));

async function openWidePage(page: Page, id: (typeof WIDE_PAGES)[number]) {
  if (id === 'overview') return openOverview(page);
  await page.goto(`/${id}`);
  await expect(page.locator('main h1').first()).toBeVisible({ timeout: 30_000 });
  await quiet(page, 'h1');
}

/**
 * A window drag in `steps` equal steps from `from` to `to` px wide (as `resize-drag-overview`): per step the time from
 * the resize to the second frame after it. The root font size is read after that frame is timed (one style read of a
 * clean document, outside the step's time) and counted as `rootChanges`.
 */
async function drag(
  c: Ctx,
  name: string,
  extra: string,
  [from, to, height]: readonly [number, number, number],
  steps = 30,
) {
  const { page } = c;
  await page.setViewportSize({ width: from, height });
  await quiet(page, extra);
  const times: number[] = [];
  const roots = new Set<number>([await rootPx(page)]);
  await measure(c, name, { first: 'now', trace: true, profile: true, steps }, async () => {
    for (let i = 1; i <= steps; i++) {
      const t = await page.evaluate(() => (window as unknown as { __feel: Feel }).__feel.now());
      await page.setViewportSize({ width: Math.round(from + ((to - from) * i) / steps), height });
      const [done, root] = await page.evaluate(
        () =>
          new Promise<[number, number]>((r) => {
            const f = (window as unknown as { __feel: Feel }).__feel;
            f.raf(() =>
              f.raf(() => {
                const at = f.now();
                r([at, parseFloat(getComputedStyle(document.documentElement).fontSize)]);
              }),
            );
          }),
      );
      times.push(done - t);
      roots.add(root);
    }
  });
  const s = c.raw[name]!.at(-1)!;
  const sorted = [...times].sort((a, b) => a - b);
  s.stepMed = Math.round(sorted[Math.floor(sorted.length / 2)]!);
  s.stepP95 = Math.round(sorted[Math.floor(sorted.length * 0.95)]!);
  s.stepMax = Math.round(sorted.at(-1)!);
  s.rootChanges = roots.size;
}

/** `measure` with the root font size read before the trigger and at settled (`rootChanges`). */
async function measureRoot(
  c: Ctx,
  name: string,
  o: Arm & { extra?: string; profile?: boolean },
  trigger: () => Promise<void>,
) {
  const before = await rootPx(c.page);
  const s = await measure(c, name, { ...o, trace: true }, trigger);
  s.rootChanges = new Set([before, await rootPx(c.page)]).size;
}

/** Sidebar off and on at one window size; starts (and ends) with the wide sidebar. */
async function sidebarToggle(
  c: Ctx,
  id: string,
  vp: { width: number; height: number },
  extra: string,
) {
  const { page } = c;
  await page.setViewportSize(vp);
  const expand = page.getByRole('button', { name: 'Seitenleiste ausklappen' });
  if (await expand.isVisible()) await expand.click();
  await quiet(page, extra);
  await measureRoot(
    c,
    `sidebar-off-${vp.width}-${id}`,
    { first: 'input', extra, profile: true },
    () => page.getByRole('button', { name: 'Einklappen', exact: true }).click(),
  );
  await measureRoot(
    c,
    `sidebar-on-${vp.width}-${id}`,
    { first: 'input', extra, profile: true },
    () => expand.click(),
  );
}

/** Scenarios around and above full HD, where the root font size steps (see the header). */
async function wideRun(c: Ctx) {
  const { page } = c;
  for (const id of WIDE_PAGES) {
    const extra = id === 'overview' ? 'grid' : 'h1';
    const names = [
      `drag-1280-${id}`,
      `drag-2000-${id}`,
      `jump-2560-on-${id}`,
      `jump-2560-off-${id}`,
      ...[1920, 2560].flatMap((w) => [`sidebar-off-${w}-${id}`, `sidebar-on-${w}-${id}`]),
    ];
    if (!names.some(wanted)) continue;
    await page.setViewportSize(DESKTOP);
    await openWidePage(page, id);
    if (wanted(`drag-1280-${id}`)) await drag(c, `drag-1280-${id}`, extra, [1280, 1580, 800]);
    if (wanted(`drag-2000-${id}`)) await drag(c, `drag-2000-${id}`, extra, [2000, 2560, 1200]);
    if (wanted(`jump-2560-on-${id}`) || wanted(`jump-2560-off-${id}`)) {
      await page.setViewportSize(JUMP_SMALL);
      await quiet(page, extra);
      await measureRoot(c, `jump-2560-on-${id}`, { first: 'resize', extra }, () =>
        page.setViewportSize(JUMP_BIG),
      );
      await measureRoot(c, `jump-2560-off-${id}`, { first: 'resize', extra }, () =>
        page.setViewportSize(JUMP_SMALL),
      );
    }
    for (const vp of [FULL, JUMP_BIG])
      if (wanted(`sidebar-off-${vp.width}-${id}`) || wanted(`sidebar-on-${vp.width}-${id}`))
        await sidebarToggle(c, id, vp, extra);
  }
  await page.setViewportSize(DESKTOP);
}

async function phoneRun(c: Ctx) {
  const { page } = c;
  await page.setViewportSize(PHONE);
  if (wanted('phone-start-overview')) {
    await page.goto('/settings');
    await quiet(page, 'h1');
    await measure(c, 'phone-start-overview', { first: 'cold', extra: 'grid' }, async () => {
      await page.goto('/', { waitUntil: 'commit' });
    });
  } else await openOverview(page);
  await quiet(page, 'grid');
  if (wanted('phone-rotate')) {
    await fullscreen(c, 'phone-rotate', PHONE, PHONE_ROTATED, RECTS_HOME);
  }
  if (wanted('phone-scroll-overview')) {
    await page.setViewportSize(PHONE);
    await quiet(page, 'grid');
    await scrollOverview(c, 'phone-scroll-overview');
  }
}

// ---------------------------------------------------------------------------------------------------------------
// Summary and output

const NUM_KEYS = [
  'settled',
  'first',
  'gridAt',
  'resizeAt',
  'taskMs',
  'scriptMs',
  'layoutMs',
  'styleMs',
  'layouts',
  'styles',
  'ltMax',
  'ltSum',
  'ltCount',
  'mutBatches',
  'idbOps',
  'rectLast',
  'rectFrames',
  'scrollMs',
  'stepMed',
  'stepP95',
  'stepMax',
  'frameCount',
  'frameMed',
  'frameP95',
  'frameMax',
  'framesOver33',
  'commits',
  'renderedTotal',
  'rootChanges',
];

function summarise(samples: Sample[]) {
  const out: Record<string, unknown> = { runs: samples.length };
  for (const k of NUM_KEYS) {
    const xs = samples.map((s) => s[k]).filter((x): x is number => typeof x === 'number');
    if (!xs.length) continue;
    const m = med(xs);
    const min = Math.min(...xs);
    const max = Math.max(...xs);
    out[k] = {
      med: Math.round(m * 10) / 10,
      min,
      max,
      spread: m > 0 ? Math.round(((max - min) / m) * 100) : 0,
    };
  }
  out.capped = samples.filter((s) => s.capped).length;
  out.lastBy = samples.map((s) => s.lastBy).join(' | ');
  if (samples.some((s) => s.rendered)) out.rendered = samples.at(-1)!.rendered;
  out.raw = samples;
  return out;
}

/** Mean of per-run profile tables (keys missing in a run count as 0). */
function meanTables(list: Record<string, number>[]) {
  const sum: Record<string, number> = {};
  for (const t of list) for (const [k, v] of Object.entries(t)) sum[k] = (sum[k] ?? 0) + v;
  return Object.fromEntries(
    Object.entries(sum)
      .map(([k, v]) => [k, Math.round((v / list.length) * 10) / 10] as const)
      .sort((a, b) =>
        a[0].startsWith('=') === b[0].startsWith('=') ? b[1] - a[1] : a[0].startsWith('=') ? -1 : 1,
      ),
  );
}

function printTable(kind: string, summary: Record<string, Record<string, unknown>>) {
  const cell = (s: Record<string, unknown>, k: string) => {
    const v = s[k] as { med: number; min: number; max: number; spread: number } | undefined;
    return v ? `${v.med}` : '-';
  };
  const range = (s: Record<string, unknown>, k: string) => {
    const v = s[k] as { min: number; max: number; spread: number } | undefined;
    return v ? `${v.min}–${v.max} (${v.spread}%)` : '-';
  };
  const rows = Object.entries(summary).map(([name, s]) => ({
    scenario: name,
    settled: cell(s, 'settled'),
    'settled min–max': range(s, 'settled'),
    first: cell(s, 'first'),
    task: cell(s, 'taskMs'),
    script: cell(s, 'scriptMs'),
    layout: cell(s, 'layoutMs'),
    style: cell(s, 'styleMs'),
    layouts: cell(s, 'layouts'),
    ltMax: cell(s, 'ltMax'),
    extra: [
      s.rectLast ? `rect ${cell(s, 'rectLast')}ms/${cell(s, 'rectFrames')}f` : '',
      s.gridAt ? `grid ${cell(s, 'gridAt')}` : '',
      s.stepMed ? `step ${cell(s, 'stepMed')}/${cell(s, 'stepP95')}` : '',
      s.frameP95
        ? `frame p95 ${cell(s, 'frameP95')} max ${cell(s, 'frameMax')} >33:${cell(s, 'framesOver33')}`
        : '',
      s.idbOps ? `idb ${cell(s, 'idbOps')}` : '',
      s.rootChanges ? `root ${cell(s, 'rootChanges')}` : '',
      s.capped ? `capped ${String(s.capped)}` : '',
    ]
      .filter(Boolean)
      .join(' '),
  }));
  console.log(`\n${LABEL} ${RATE}x ${kind} (${RUNS} runs, median; ms)`);
  console.table(rows);
}

async function run(page: Page, kind: 'desktop' | 'phone') {
  test.setTimeout(6 * 3_600_000);
  await page.addInitScript(feelProbe, { renders: RENDERS });
  await page.addInitScript(() => localStorage.setItem('tm-home-view', 'all'));
  await startSeeded(page, { phone: kind === 'phone' });
  await page.addInitScript(nativeFrames);
  await page.addInitScript(awayTimers);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
  const c: Ctx = { page, cdp, raw: {}, profiles: {}, traces: {} };
  for (let r = 0; r < RUNS; r++) {
    const began = Date.now();
    if (kind === 'desktop') await desktopRun(c);
    else await phoneRun(c);
    console.log(
      `${LABEL} ${RATE}x ${kind} run ${r + 1}/${RUNS} (${Math.round((Date.now() - began) / 1000)} s)`,
    );
  }
  const summary = Object.fromEntries(Object.entries(c.raw).map(([k, v]) => [k, summarise(v)]));
  let commit = '';
  try {
    commit = execSync('git rev-parse --short HEAD').toString().trim();
  } catch {
    // not a checkout
  }
  const result = {
    meta: {
      label: LABEL,
      rate: RATE,
      runs: RUNS,
      kind,
      commit,
      quietMs: QUIET,
      capMs: CAP,
      at: new Date().toISOString(),
    },
    scenarios: summary,
    ...(PROFILE
      ? {
          profile: Object.fromEntries(
            Object.entries(c.profiles).map(([k, v]) => [k, meanTables(v)]),
          ),
        }
      : {}),
    ...(TRACE ? { trace: c.traces } : {}),
  };
  mkdirSync(OUT, { recursive: true });
  const file = `${OUT}/${LABEL}-${RATE}x-${kind}.json`;
  writeFileSync(file, JSON.stringify(result, null, 2));
  printTable(kind, summary as Record<string, Record<string, unknown>>);
  console.log(`written ${file}`);
}

test.describe('desktop 1280×800', () => {
  test.use({
    viewport: DESKTOP,
    seeded: { scale: 'medium', desktop: true, preview: true },
  });
  test('feel', async ({ page }) => run(page, 'desktop'));
});

test.describe('phone 412×915', () => {
  test.skip(process.env.FEEL_PHONE === '0', 'FEEL_PHONE=0');
  test.use({
    viewport: PHONE,
    isMobile: true,
    hasTouch: true,
    seeded: { scale: 'medium', preview: true },
  });
  test('feel', async ({ page }) => run(page, 'phone'));
});

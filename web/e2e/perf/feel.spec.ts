import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { expect, type CDPSession, type Locator, type Page } from '@playwright/test';
import { mainNav, openNavArea } from '../helpers';
import { settingsSearch } from '../settingsSearch';
import { mainAction } from './clickProbe';
import { test } from '../seed/helpers';
import { startSeeded } from '../seed/guards';
import { mockSpotify, seedConnected } from '../spotify-mock';
import { mockWeather, pickWeatherPlace } from '../weather-mock';

/**
 * "How the app feels" (manual tooling, `npm run measure:feel`; not in CI or `npm run e2e`). Same set-up as the click
 * measurement (e2e/perf/click.spec.ts): seeded Dev-Preview build (`medium`) on :4174, every module of the window on,
 * the overview in "Ausführlich" (`tm-home-view=all`), dark scheme, fixed date, CPU slowed through CDP.
 *
 * Env: FEEL_RUNS (5), FEEL_RATE (4; 1 = unthrottled), FEEL_LABEL (`baseline`), FEEL_OUT (node_modules/.cache/feel),
 * FEEL_ONLY (comma list of scenario names or prefixes), FEEL_PHONE=0 (skip the phone pass),
 * FEEL_LATENCY (added latency per request in ms through CDP network emulation; unset = none),
 * FEEL_PROFILE=1 (CDP CPU profile around the fullscreen scenarios and the drags: self time per file and per function – best on an
 * unminified build, `vite build --mode e2e-seed --outDir dist-e2e-seed --minify false`),
 * FEEL_TRACE=1 (Chrome trace of the fullscreen-on, drag, jump and sidebar scenarios: main-thread/raster time per event,
 * forced layouts, per drag step),
 * FEEL_RENDERS=1 (React commits and rendered components through a minimal devtools hook; adds walk cost),
 * FEEL_ARRIVAL=<fade>,<hold|nohold> (e.g. `out60,hold`; the seed fixture writes the Dev-Preview's "Seitenwechsel"
 * setting `nemo-dev-arrival` before boot, `layout/arrival/devArrival.ts`; unset = the default `linear120,hold`).
 *
 * Every scenario runs from a start mark to "settled": no DOM mutation in `main`, no pending IndexedDB request and no
 * long task for QUIET ms (capped at CAP); `settled` is the time of the last such activity after the mark (the quiet
 * window is not counted). Per scenario: `first` (first frame after the trigger, double rAF), on page arrivals
 * (`module-switch-*`, `arrival-*`) `visible50` / `visible` (the first rAF frame after the trigger in which a new page
 * container is in `main` with its h1 – the overview: its grid built up –, no `[data-held]` in `main`, and the page's
 * computed opacity ≥ 0.5 / ≥ 0.95: what the crossfade and the first-read hold add), CDP `Performance` deltas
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
 * Arrival (`arrival-weather-first|second`, `arrival-music-first|second`; FEEL_ONLY=arrival): the weather and music entry
 * pages (the first-read hold, `identity.firstRead`) opened from the sidebar, the first visit of the document without a
 * cached forecast and the second one, open-meteo and Spotify mocked with answers after ARRIVAL_NET_MS (a normal
 * network); also `cls`: the layout shift from the click to settled, every entry counted (a click's own 500 ms
 * `hadRecentInput` window would hide the arrival's shifts).
 *
 * Typing, idle, module scroll (`typeRun`, `idleRun`, `moduleScroll`; phone with the `phone-` prefix):
 * `type-<target>` types `abcdefghijklmnopqrst` (80 ms key delay) into the palette, quick add, the to-dos dialog's
 * title, a new notes page, the settings search and the finance bookings search: per character keydown → second frame,
 * Event Timing, long tasks, IndexedDB and renders per character. `idle-overview`/`idle-calendar`: 10 s without input
 * after settled, with the probe's frame loop off (CDP deltas, `taskPerS`, app rAF frames, long tasks, IndexedDB,
 * commits). `scroll-<module>`: the scroll measurement on the longest scrollable element of finance (bookings), to-dos,
 * mail and settings.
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
/** Arrival scenarios: the mocked services answer after this long. */
const ARRIVAL_NET_MS = 300;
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
// In-page probe

interface Feel {
  now: () => number;
  raf: (cb: FrameRequestCallback) => number;
  caf: (id: number) => void;
  st: (cb: () => void, ms: number) => number;
  perf: Performance;
  t0: number;
  lastMut: number;
  mutBatches: number;
  lastIdb: number;
  pending: number;
  idbOps: number;
  lts: { start: number; dur: number }[];
  lastLt: number;
  first: number;
  resizeAt: number;
  busyUntil: number;
  cold: boolean;
  gridAt: number;
  rectSel: string;
  rectKey: () => string;
  rectLast: number;
  rectFrames: number;
  frames: number[] | null;
  stop: boolean;
  commits: number;
  rendered: Record<string, number>;
  countRenders: boolean;
  /** Typing: ms from each keydown (its `timeStamp`) to the second frame after it; on while not null. */
  keys: number[] | null;
  /** Event Timing entries (duration ≥ 16 ms) while not null. */
  evts: { name: string; dur: number; id: number }[] | null;
  /** Idle: the probe's own frame loop stops while true (it would keep frames coming by itself). */
  loopOff: boolean;
  /** Idle: frame times of the app's own rAF callbacks while not null. */
  appFrames: number[] | null;
  /** Page arrival: first frame with the new page shown at opacity ≥ 0.5 / ≥ 0.95 (0 = not yet); run id of the watch. */
  vis50: number;
  vis: number;
  visRun: number;
  /** Layout shifts (every entry, time and value). */
  shifts: { t: number; v: number }[];
}

/** Runs before any app code (added before the seed start, so before Playwright's clock): keeps the native clock. */
function feelProbe(opts: { renders: boolean }) {
  const perf = window.performance;
  const f: Feel = {
    now: perf.now.bind(perf),
    raf: window.requestAnimationFrame.bind(window),
    caf: window.cancelAnimationFrame.bind(window),
    st: window.setTimeout.bind(window) as unknown as Feel['st'],
    perf,
    t0: 0,
    lastMut: 0,
    mutBatches: 0,
    lastIdb: 0,
    pending: 0,
    idbOps: 0,
    lts: [],
    lastLt: 0,
    first: 0,
    resizeAt: 0,
    busyUntil: 0,
    cold: true,
    gridAt: 0,
    rectSel: '',
    rectKey: () => '',
    rectLast: 0,
    rectFrames: 0,
    frames: null,
    stop: false,
    commits: 0,
    rendered: {},
    countRenders: false,
    keys: null,
    evts: null,
    loopOff: false,
    appFrames: null,
    vis50: 0,
    vis: 0,
    visRun: 0,
    shifts: [],
  };
  (window as unknown as { __feel: Feel }).__feel = f;
  new MutationObserver((recs) => {
    if (
      recs.some((r) => {
        const el = r.target.nodeType === 1 ? (r.target as Element) : r.target.parentElement;
        return !!el?.closest('main');
      })
    ) {
      f.lastMut = f.now();
      f.mutBatches++;
    }
  }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
  /** Requests without an answer yet (a counter would go wrong with cursors: one request, many answers). */
  const open = new Set<IDBRequest>();
  const wrap = (proto: object, method: string) => {
    const original = (proto as Record<string, (...a: unknown[]) => IDBRequest>)[method];
    if (!original) return;
    (proto as Record<string, unknown>)[method] = function (this: unknown, ...a: unknown[]) {
      const req = original.apply(this, a);
      f.idbOps++;
      open.add(req);
      f.pending = open.size;
      // A cursor answers on the same request after each continue(): open again there (see below), closed here.
      const end = () => {
        open.delete(req);
        f.pending = open.size;
        f.lastIdb = f.now();
      };
      req.addEventListener('success', end);
      req.addEventListener('error', end);
      return req;
    };
  };
  for (const m of ['continue', 'advance', 'continuePrimaryKey'] as const) {
    const original = IDBCursor.prototype[m] as (this: IDBCursor, ...a: unknown[]) => void;
    (IDBCursor.prototype as unknown as Record<string, unknown>)[m] = function (
      this: IDBCursor,
      ...a: unknown[]
    ) {
      original.apply(this, a);
      open.add(this.request);
      f.pending = open.size;
    };
  }
  for (const proto of [IDBObjectStore.prototype, IDBIndex.prototype])
    for (const m of [
      'getAll',
      'getAllKeys',
      'get',
      'getKey',
      'count',
      'openCursor',
      'openKeyCursor',
      'put',
      'add',
      'delete',
      'clear',
    ])
      wrap(proto, m);
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        f.lts.push({ start: e.startTime, dur: e.duration });
        f.lastLt = Math.max(f.lastLt, e.startTime + e.duration);
      }
    }).observe({ type: 'longtask' });
  } catch {
    // no long-task timing in this engine
  }
  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries())
        f.shifts.push({ t: e.startTime, v: (e as PerformanceEntry & { value: number }).value });
    }).observe({ type: 'layout-shift', buffered: true });
  } catch {
    // no layout-shift entries in this engine
  }
  // Typing latency: keydown (window, capture: before any app handler) to the next presented frame (double rAF); only
  // the duration is kept. Not `event.timeStamp`: Playwright's clock moves that off the native timeline.
  addEventListener(
    'keydown',
    () => {
      if (!f.keys) return;
      const at = f.now();
      f.raf(() => f.raf(() => f.keys?.push(f.now() - at)));
    },
    true,
  );
  try {
    new PerformanceObserver((list) => {
      if (!f.evts) return;
      for (const e of list.getEntries())
        f.evts.push({
          name: e.name,
          dur: e.duration,
          id: (e as PerformanceEntry & { interactionId?: number }).interactionId ?? 0,
        });
    }).observe({ type: 'event', durationThreshold: 16 } as PerformanceObserverInit);
  } catch {
    // no Event Timing in this engine
  }
  // Cold start: the first frame after navigation start, and the first frame with the overview grid built up.
  f.raf(() => f.raf(() => (f.first = f.now())));
  if (location.pathname === '/') {
    const watch = () => {
      const g = document.querySelector('[data-testid="home-grid"]');
      if (g?.checkVisibility() && !g.hasAttribute('data-settling') && g.children.length > 0)
        f.gridAt = f.now();
      else if (f.now() < 30_000) f.raf(watch);
    };
    f.raf(watch);
  }
  f.rectKey = () =>
    Array.from(document.querySelectorAll(f.rectSel))
      .map((el) => {
        const r = el.getBoundingClientRect();
        return `${Math.round(r.x)},${Math.round(r.y)},${Math.round(r.width)},${Math.round(r.height)}`;
      })
      .join('|');
  // Rect sampler and frame log: one native frame loop, idle unless a scenario switches one on.
  const loop = () => {
    if (f.loopOff) {
      // Idle measurement: no frames of our own; `idle()` starts the loop again.
      (window as unknown as { __feelLoop: () => void }).__feelLoop = loop;
      return;
    }
    if (f.frames) f.frames.push(f.now());
    if (f.rectSel) {
      const key = f.rectKey();
      const w = window as unknown as { __feelRects?: string };
      if (w.__feelRects !== undefined && w.__feelRects !== key) {
        f.rectLast = f.now() - f.t0;
        f.rectFrames++;
      }
      w.__feelRects = key;
    }
    f.raf(loop);
  };
  f.raf(loop);
  if (opts.renders) {
    // Minimal React devtools hook (works with production builds): counts commits and the function/class components
    // that rendered in each commit (PerformedWork flag), skipping subtrees that bailed out unchanged.
    interface Fiber {
      tag: number;
      flags: number;
      type: { displayName?: string; name?: string; render?: { name?: string } } | string | null;
      child: Fiber | null;
      sibling: Fiber | null;
      alternate: Fiber | null;
    }
    const nameOf = (fb: Fiber) => {
      const t = fb.type;
      if (!t || typeof t === 'string') return '?';
      return t.displayName || t.name || t.render?.name || '(anonymous)';
    };
    (window as unknown as Record<string, unknown>).__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
      renderers: new Map(),
      supportsFiber: true,
      inject() {
        return 1;
      },
      onScheduleFiberRoot() {},
      onCommitFiberUnmount() {},
      onPostCommitFiberRoot() {},
      checkDCE() {},
      onCommitFiberRoot(_id: number, root: { current: Fiber }) {
        if (!f.countRenders) return;
        f.commits++;
        const stack: Fiber[] = root.current.child ? [root.current.child] : [];
        while (stack.length) {
          const fb = stack.pop()!;
          if (fb.sibling) stack.push(fb.sibling);
          const comp = [0, 1, 11, 14, 15].includes(fb.tag);
          if (comp && (fb.alternate === null || (fb.flags & 1) === 1)) {
            const n = nameOf(fb);
            f.rendered[n] = (f.rendered[n] ?? 0) + 1;
          }
          if (fb.child && (fb.alternate === null || fb.child !== fb.alternate.child))
            stack.push(fb.child);
        }
      },
    };
  }
}

/** Added after the seed start (after Playwright's clock): real frames and `performance` for the app again. */
function nativeFrames() {
  const f = (window as unknown as { __feel?: Feel }).__feel;
  if (!f) return;
  // The app's frames go through here; only the idle measurement logs them (`appFrames`).
  window.requestAnimationFrame = (cb) =>
    f.raf((t) => {
      // the frame's time: every callback of one frame gets the same one
      if (f.appFrames && f.appFrames.at(-1) !== t) f.appFrames.push(t);
      cb(t);
    });
  window.cancelAnimationFrame = f.caf;
  try {
    Object.defineProperty(window, 'performance', {
      value: f.perf,
      configurable: true,
      writable: true,
    });
  } catch {
    // keep the fake one
  }
}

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

type FirstMode = 'now' | 'resize' | 'input' | 'cold';
interface Arm {
  first: FirstMode;
  rects?: string;
  frames?: boolean;
  /** A page arrives: watch for `visible50` / `visible` from the trigger on. */
  visible?: boolean;
}

function arm({ first, rects, frames, extra, visible }: Arm & { extra?: string }) {
  const f = (window as unknown as { __feel: Feel }).__feel;
  f.t0 = f.now();
  f.vis = f.vis50 = 0;
  const run = ++f.visRun;
  // The page in view before the trigger: the arrival is a different page container.
  const old = document.querySelector('main [data-testid="page"]');
  const watchVisible = () => {
    if (f.visRun !== run) return;
    const main = document.querySelector('main');
    const pg = main?.querySelector('[data-testid="page"]');
    let ready = !!main && !!pg && pg !== old && !main.querySelector('[data-held]');
    if (ready && extra === 'grid') {
      const g = document.querySelector('[data-testid="home-grid"]');
      ready = !!g?.checkVisibility() && !g.hasAttribute('data-settling') && g.children.length > 0;
    } else if (ready) ready = !!main!.querySelector('h1');
    if (ready) {
      const opacity = parseFloat(getComputedStyle(pg!).opacity);
      if (opacity >= 0.5) f.vis50 ||= f.now();
      if (opacity >= 0.95) {
        f.vis = f.now();
        return;
      }
    }
    if (f.now() - f.t0 < 15_000) f.raf(watchVisible);
  };
  if (first !== 'cold') {
    f.gridAt = 0;
    // The first frame with the overview grid visible and built up (a hidden overview, `<Activity>`, does not count).
    const watch = () => {
      const g = document.querySelector('[data-testid="home-grid"]');
      if (g?.checkVisibility() && !g.hasAttribute('data-settling') && g.children.length > 0)
        f.gridAt = f.now();
      else if (f.now() - f.t0 < 15_000) f.raf(watch);
    };
    if (extra === 'grid') f.raf(watch);
  }
  f.lastMut = f.lastIdb = f.busyUntil = 0;
  f.first = f.resizeAt = 0;
  f.rectLast = f.rectFrames = 0;
  f.stop = false;
  f.commits = 0;
  f.rendered = {};
  f.countRenders = true;
  (f as unknown as { mut0: number; idb0: number }).mut0 = f.mutBatches;
  (f as unknown as { mut0: number; idb0: number }).idb0 = f.idbOps;
  f.rectSel = rects ?? '';
  // Baseline before the trigger (the trigger may land before the next frame).
  (window as unknown as { __feelRects?: string }).__feelRects = rects ? f.rectKey() : undefined;
  f.frames = frames ? [] : null;
  const dbl = () => f.raf(() => f.raf(() => (f.first ||= f.now())));
  if (visible && first !== 'input') f.raf(watchVisible);
  if (first === 'now') dbl();
  else if (first === 'resize')
    addEventListener(
      'resize',
      () => {
        f.resizeAt = f.now();
        dbl();
      },
      { once: true },
    );
  else if (first === 'input') {
    const on = () => {
      document.removeEventListener('pointerdown', on, true);
      document.removeEventListener('keydown', on, true);
      f.t0 = f.now();
      dbl();
      if (visible) f.raf(watchVisible);
    };
    document.addEventListener('pointerdown', on, true);
    document.addEventListener('keydown', on, true);
  }
}

function waitSettled([quiet, cap, extra]: readonly [number, number, string]) {
  const f = (window as unknown as { __feel: Feel }).__feel;
  return new Promise<Record<string, unknown>>((resolve) => {
    const tick = () => {
      const now = f.now();
      let busy = false;
      if (extra === 'grid') {
        const g = document.querySelector('[data-testid="home-grid"]');
        busy = !g?.checkVisibility() || g.hasAttribute('data-settling') || g.children.length === 0;
      } else if (extra === 'h1')
        // the hidden overview's greeting is no h1 (`home/shown.ts`)
        busy = !document.querySelector('main h1');
      if (busy) f.busyUntil = now;
      const last = Math.max(f.t0, f.lastMut, f.lastIdb, f.lastLt, f.busyUntil, f.first);
      const quietNow = !busy && f.first > 0 && f.pending <= 0 && now - last >= quiet;
      if (!quietNow && now - f.t0 <= cap) {
        f.st(tick, 25);
        return;
      }
      const end = quietNow ? last : now;
      // What held "settled" last (for a capped or long run: what kept the page busy).
      const by: Record<string, number> = {
        mutation: f.lastMut,
        idb: f.lastIdb,
        longtask: f.lastLt,
        busy: f.busyUntil,
        first: f.first,
      };
      const lastBy = Object.entries(by).sort((a, b) => b[1] - a[1])[0]![0];
      const lts = f.lts.filter((l) => l.start + l.dur > f.t0 && l.start < end);
      const cls = f.shifts.filter((e) => e.t >= f.t0 && e.t <= now).reduce((a, e) => a + e.v, 0);
      const visible = f.vis ? Math.round(f.vis - f.t0) : -1;
      const visible50 = f.vis50 ? Math.round(f.vis50 - f.t0) : -1;
      f.visRun++;
      const g = f as unknown as { mut0: number; idb0: number };
      f.rectSel = '';
      f.countRenders = false;
      const frames = f.frames;
      f.frames = null;
      resolve({
        settled: Math.round(end - f.t0),
        capped: !quietNow,
        lastBy: (quietNow ? '' : `capped, pending ${f.pending}, `) + lastBy,
        first: f.first ? Math.round(f.first - f.t0) : -1,
        visible,
        visible50,
        cls: Math.round(cls * 10_000) / 10_000,
        resizeAt: f.resizeAt ? Math.round(f.resizeAt - f.t0) : undefined,
        gridAt: f.gridAt ? Math.round(f.gridAt - f.t0) : undefined,
        ltMax: Math.round(Math.max(0, ...lts.map((l) => l.dur))),
        ltSum: Math.round(lts.reduce((a, l) => a + l.dur, 0)),
        ltCount: lts.length,
        mutBatches: f.mutBatches - (g.mut0 ?? 0),
        idbOps: f.idbOps - (g.idb0 ?? 0),
        rectLast: Math.round(f.rectLast),
        rectFrames: f.rectFrames,
        commits: f.commits,
        rendered: f.rendered,
        frames,
      });
      f.cold = false;
    };
    tick();
  });
}

// ---------------------------------------------------------------------------------------------------------------
// CDP helpers

async function metrics(cdp: CDPSession): Promise<Record<string, number>> {
  const { metrics: list } = (await cdp.send('Performance.getMetrics')) as {
    metrics: { name: string; value: number }[];
  };
  return Object.fromEntries(list.map((m) => [m.name, m.value]));
}

function cdpDeltas(before: Record<string, number>, after: Record<string, number>) {
  // A counter that went down was reset by a new document (cold start): then the value after counts alone.
  const d = (k: string) => {
    const a = after[k] ?? 0;
    const b = before[k] ?? 0;
    return a >= b ? a - b : a;
  };
  return {
    taskMs: Math.round(d('TaskDuration') * 1000),
    scriptMs: Math.round(d('ScriptDuration') * 1000),
    layoutMs: Math.round(d('LayoutDuration') * 1000),
    styleMs: Math.round(d('RecalcStyleDuration') * 1000),
    layouts: d('LayoutCount'),
    styles: d('RecalcStyleCount'),
  };
}

interface ProfileNode {
  id: number;
  callFrame: { url: string; functionName: string; lineNumber?: number };
}
interface CpuProfile {
  nodes: ProfileNode[];
  samples?: number[];
  timeDeltas?: number[];
}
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

interface TraceEvent {
  name: string;
  ph: string;
  dur?: number;
  pid: number;
  tid: number;
  args?: {
    name?: string;
    elementCount?: number;
    beginData?: { stackTrace?: { functionName: string; url: string; lineNumber: number }[] };
    data?: { stackTrace?: { functionName: string; url: string; lineNumber: number }[] };
  };
}
/**
 * Trace summary: ms per thread:event (complete events, inclusive), and forced (script-triggered) layouts/styles: ms and
 * count per top stack frame, counts per `steps` (a drag's steps; 1 otherwise), and the same counts from app code only
 * (top frame in `/assets/`, without the harness's own reads).
 */
async function readTrace(cdp: CDPSession, steps = 1): Promise<Record<string, unknown>> {
  const done = new Promise<string>((resolve) =>
    cdp.once('Tracing.tracingComplete', (e: { stream?: string }) => resolve(e.stream ?? '')),
  );
  await cdp.send('Tracing.end');
  const stream = await done;
  let text = '';
  for (;;) {
    const chunk = (await cdp.send('IO.read', { handle: stream })) as {
      data: string;
      eof: boolean;
      base64Encoded?: boolean;
    };
    text += chunk.base64Encoded ? Buffer.from(chunk.data, 'base64').toString() : chunk.data;
    if (chunk.eof) break;
  }
  await cdp.send('IO.close', { handle: stream });
  const parsed = JSON.parse(text) as { traceEvents?: TraceEvent[] } | TraceEvent[];
  const events = Array.isArray(parsed) ? parsed : (parsed.traceEvents ?? []);
  const threads = new Map<string, string>();
  for (const e of events)
    if (e.ph === 'M' && e.name === 'thread_name')
      threads.set(`${e.pid}:${e.tid}`, e.args?.name ?? '?');
  const byName: Record<string, number> = {};
  const counts: Record<string, number> = {};
  const forced: Record<string, number> = {};
  const forcedCount: Record<string, number> = {};
  const perStep: Record<string, number> = {};
  /** Elements whose style each recalc touched (`UpdateLayoutTree` elementCount), in order. */
  const styleElements: number[] = [];
  const short = (url: string) => url.replace(/^.*\/assets\//, '').replace(/-[\w-]{8}\.js$/, '');
  for (const e of events) {
    if (e.ph !== 'X' || !e.dur) continue;
    let thread = threads.get(`${e.pid}:${e.tid}`) ?? '?';
    if (thread.startsWith('CompositorTileWorker')) thread = 'TileWorker';
    if (
      !['CrRendererMain', 'Compositor', 'TileWorker', 'VizCompositorThread', 'CrGpuMain'].includes(
        thread,
      )
    )
      continue;
    const k = `${thread}:${e.name}`;
    byName[k] = (byName[k] ?? 0) + e.dur / 1000;
    counts[k] = (counts[k] ?? 0) + 1;
    if (thread === 'CrRendererMain' && e.name === 'UpdateLayoutTree')
      styleElements.push(Number(e.args?.elementCount ?? 0));
    if (thread === 'CrRendererMain' && (e.name === 'Layout' || e.name === 'UpdateLayoutTree')) {
      const st = e.args?.beginData?.stackTrace ?? e.args?.data?.stackTrace;
      if (st?.length) {
        const top = st[0]!;
        const fk = `${e.name} ← ${short(top.url)}:${top.functionName || '(anonymous)'}:${top.lineNumber}`;
        forced[fk] = (forced[fk] ?? 0) + e.dur / 1000;
        forced[`=${e.name} forced count`] = (forced[`=${e.name} forced count`] ?? 0) + 1;
        forcedCount[fk] = (forcedCount[fk] ?? 0) + 1;
        const app = top.url.includes('/assets/') ? ' app' : '';
        perStep[`${e.name}${app}`] = (perStep[`${e.name}${app}`] ?? 0) + 1;
      }
    }
  }
  const topOf = (o: Record<string, number>, n: number) =>
    Object.fromEntries(
      Object.entries(o)
        .sort((a, b) => b[1] - a[1])
        .slice(0, n)
        .map(([k, v]) => [k, Math.round(v * 10) / 10]),
    );
  const paintKeys = [
    'CrRendererMain:Paint',
    'CrRendererMain:PrePaint',
    'CrRendererMain:Layerize',
    'CrRendererMain:UpdateLayer',
    'CrRendererMain:UpdateLayerTree',
    'CrRendererMain:CompositeLayers',
    'TileWorker:RasterTask',
    'Compositor:RasterTask',
  ];
  return {
    paintMs: Math.round(paintKeys.reduce((a, k) => a + (byName[k] ?? 0), 0) * 10) / 10,
    events: topOf(byName, 28),
    counts: Object.fromEntries(Object.keys(topOf(byName, 28)).map((k) => [k, counts[k] ?? 0])),
    forced: topOf(forced, 15),
    forcedCount: topOf(forcedCount, 10),
    styleElements: steps === 1 ? styleElements : styleElements.reduce((a, b) => a + b, 0) / steps,
    forcedPerStep: {
      layout:
        Math.round((((perStep['Layout'] ?? 0) + (perStep['Layout app'] ?? 0)) / steps) * 10) / 10,
      layoutApp: Math.round(((perStep['Layout app'] ?? 0) / steps) * 10) / 10,
      style:
        Math.round(
          (((perStep['UpdateLayoutTree'] ?? 0) + (perStep['UpdateLayoutTree app'] ?? 0)) / steps) *
            10,
        ) / 10,
      styleApp: Math.round(((perStep['UpdateLayoutTree app'] ?? 0) / steps) * 10) / 10,
    },
  };
}

async function startTrace(cdp: CDPSession) {
  await cdp.send('Tracing.start', {
    transferMode: 'ReturnAsStream',
    traceConfig: {
      includedCategories: [
        'devtools.timeline',
        'disabled-by-default-devtools.timeline',
        'disabled-by-default-devtools.timeline.stack',
        'blink.user_timing',
        'cc',
      ],
    },
  });
}

// ---------------------------------------------------------------------------------------------------------------
// Scenarios

interface Ctx {
  page: Page;
  cdp: CDPSession;
  raw: Record<string, Sample[]>;
  profiles: Record<string, Record<string, number>[]>;
  traces: Record<string, Record<string, unknown>[]>;
  /** Scenarios that could not run (last reason). */
  failed: Record<string, string>;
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
  if (!o.visible) {
    delete sample.visible;
    delete sample.visible50;
    delete sample.cls;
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

/**
 * 60 wheel steps of 120 px, one per frame, frame log per frame. The scroller is `main` or the document; with
 * `largest` (the module pages) the element in `main` (or `main`, or the document) with the largest scroll range, the
 * wheel over its visible middle.
 */
async function scrollOverview(c: Ctx, name: string, largest = false) {
  const { page } = c;
  const box = await page.evaluate((largest) => {
    const main = document.querySelector('main')!;
    const doc = document.scrollingElement as HTMLElement;
    let scroller =
      main.scrollHeight > main.clientHeight + 4 && getComputedStyle(main).overflowY !== 'visible'
        ? main
        : doc;
    let target: Element = main;
    if (largest) {
      const range = (el: Element) => el.scrollHeight - el.clientHeight;
      for (const el of [main, ...main.querySelectorAll('*')]) {
        const oy = getComputedStyle(el).overflowY;
        if ((oy === 'auto' || oy === 'scroll') && range(el) > range(scroller) + 4) {
          scroller = el as HTMLElement;
          target = el;
        }
      }
    }
    for (const el of document.querySelectorAll('[data-feel-scroller]'))
      el.removeAttribute('data-feel-scroller');
    scroller.setAttribute('data-feel-scroller', '');
    scroller.scrollTop = 0;
    const r = target.getBoundingClientRect();
    const top = Math.max(0, r.y);
    const bottom = Math.min(innerHeight, r.y + r.height);
    return {
      x: r.x + r.width / 2,
      y: largest ? (top + bottom) / 2 : Math.min(innerHeight - 40, r.y + r.height / 2),
      range: scroller.scrollHeight - scroller.clientHeight,
      own: scroller === main,
    };
  }, largest);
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
    const own = document.querySelector('[data-feel-scroller]')?.scrollTop ?? 0;
    return Math.max(own, main.scrollTop, document.scrollingElement?.scrollTop ?? 0);
  });
  s.scrolledTo = top;
}

// ---------------------------------------------------------------------------------------------------------------
// Typing, idle, module scroll

const TYPED = 'abcdefghijklmnopqrst';

const q = (xs: number[], p: number) => {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * s.length))] ?? 0;
};
const r1 = (x: number) => Math.round(x * 10) / 10;

/** Opens a typing target and returns the focused field; `null` when the target is not on this page/window. */
type TypeTarget = (page: Page, phone: boolean) => Promise<Locator | null>;

const TYPE_TARGETS: Record<string, TypeTarget> = {
  palette: async (page, phone) => {
    if (phone) return null;
    await openOverview(page);
    await page.keyboard.press('Control+k');
    return page.getByRole('combobox', { name: /Suchen, springen/ });
  },
  'quick-add': async (page) => {
    await openOverview(page);
    await page.getByRole('button', { name: /Neu: etwas eintragen|Neu eintragen/ }).click();
    return page.getByRole('textbox', { name: 'Was möchtest du festhalten?' });
  },
  todos: async (page) => {
    await openRoute(page, '/todos');
    const action = await mainAction(page);
    if (!action) return null;
    await action.click();
    return page.getByRole('dialog').getByLabel('Titel');
  },
  notes: async (page) => {
    await openRoute(page, '/notes?new=1');
    return page.getByRole('textbox', { name: 'Text der Seite' });
  },
  settings: async (page) => {
    await openRoute(page, '/settings');
    return settingsSearch(page);
  },
  finance: async (page) => {
    await openRoute(page, '/finance?tab=transactions');
    const box = page.getByRole('searchbox', { name: 'Buchungen durchsuchen' });
    return (await box.count()) ? box : null;
  },
};

async function openRoute(page: Page, path: string) {
  await page.goto(path);
  await expect(page.locator('main h1').first()).toBeVisible({ timeout: 30_000 });
  await quiet(page, 'h1');
}

/**
 * `type-<target>`: TYPED with an 80 ms key delay into the field; per character keydown → second frame (median, p95,
 * max; from the keydown handler, so without the input queue – Event Timing has that), Event Timing (entries ≥ 16 ms: count, interactions, max), long tasks, IndexedDB requests and (FEEL_RENDERS)
 * React commits/rendered components per character. Long tasks, IndexedDB and renders run to settled (autosave etc.).
 */
async function typeRun(c: Ctx, prefix: string, phone: boolean) {
  const { page } = c;
  for (const [id, open] of Object.entries(TYPE_TARGETS)) {
    const name = `${prefix}type-${id}`;
    if (!wanted(name)) continue;
    try {
      const field = await open(page, phone);
      if (!field) {
        c.failed[name] = 'not on this page';
        continue;
      }
      await expect(field).toBeVisible();
      await field.click();
      await field.fill('').catch(() => undefined);
      await quiet(page);
      const s = await measure(c, name, { first: 'now' }, async () => {
        await page.evaluate(() => {
          const f = (window as unknown as { __feel: Feel }).__feel;
          f.keys = [];
          f.evts = [];
        });
        await page.keyboard.type(TYPED, { delay: 80 });
      });
      const { keys, evts } = await page.evaluate(() => {
        const f = (window as unknown as { __feel: Feel }).__feel;
        const out = { keys: f.keys ?? [], evts: f.evts ?? [] };
        f.keys = f.evts = null;
        return out;
      });
      const n = TYPED.length;
      const perInteraction = new Map<number, number>();
      for (const e of evts)
        if (e.id) perInteraction.set(e.id, Math.max(perInteraction.get(e.id) ?? 0, e.dur));
      Object.assign(s, {
        chars: keys.length,
        charMed: r1(q(keys, 0.5)),
        charP95: r1(q(keys, 0.95)),
        charMax: r1(Math.max(0, ...keys)),
        evtCount: evts.length,
        evtSlow: perInteraction.size,
        evtMax: Math.round(Math.max(0, ...evts.map((e) => e.dur))),
        idbPerChar: r1((s.idbOps as number) / n),
      });
      if (RENDERS) {
        s.commitsPerChar = r1((s.commits as number) / n);
        s.renderedPerChar = r1((s.renderedTotal as number) / n);
      }
      await field.fill('').catch(() => undefined);
    } catch (e) {
      c.failed[name] = String(e).split('\n')[0]!.slice(0, 200);
      console.log(`${name} failed: ${c.failed[name]}`);
    }
    // Leave dialogs and drafts behind: a fresh document for the next target.
    await page.keyboard.press('Escape').catch(() => undefined);
    await page.goto('/');
  }
}

/**
 * `idle-<page>`: IDLE_MS without any input after the page settled. The probe's own frame loop is off meanwhile, so
 * frames come only from the app: `appFrames` = app rAF callbacks, `frame…` = gaps between them; CDP deltas, long
 * tasks, IndexedDB requests, mutation batches and React commits over the window, `taskPerS` = task ms per second.
 */
const IDLE_MS = 10_000;
async function idle(c: Ctx, name: string) {
  const { page, cdp } = c;
  await quiet(page);
  const before = await metrics(cdp);
  await page.evaluate(arm, { first: 'now' } as Arm);
  await page.evaluate(() => {
    const f = (window as unknown as { __feel: Feel }).__feel;
    f.loopOff = true;
    f.appFrames = [];
  });
  await page.waitForTimeout(IDLE_MS);
  const r = await page.evaluate(() => {
    const f = (window as unknown as { __feel: Feel }).__feel;
    const end = f.now();
    const g = f as unknown as { mut0: number; idb0: number };
    const lts = f.lts.filter((l) => l.start + l.dur > f.t0 && l.start < end);
    const out = {
      windowMs: Math.round(end - f.t0),
      ltCount: lts.length,
      ltSum: Math.round(lts.reduce((a, l) => a + l.dur, 0)),
      ltMax: Math.round(Math.max(0, ...lts.map((l) => l.dur))),
      mutBatches: f.mutBatches - g.mut0,
      idbOps: f.idbOps - g.idb0,
      commits: f.commits,
      rendered: f.rendered,
      appFrames: f.appFrames ?? [],
    };
    f.countRenders = false;
    f.appFrames = null;
    f.loopOff = false;
    (window as unknown as { __feelLoop?: () => void }).__feelLoop?.();
    return out;
  });
  const after = await metrics(cdp);
  const { appFrames, rendered, ...rest } = r;
  const d = cdpDeltas(before, after);
  const sample: Sample = {
    ...rest,
    ...d,
    taskPerS: r1(d.taskMs / (r.windowMs / 1000)),
    appFrames: appFrames.length,
    ...(appFrames.length > 1 ? frameStats(appFrames) : {}),
  };
  delete sample.frameCount;
  if (RENDERS) sample.renderedTotal = Object.values(rendered).reduce((a, b) => a + b, 0);
  else delete sample.commits;
  (c.raw[name] ??= []).push(sample);
}

/** `idle-overview`, `idle-calendar`. */
async function idleRun(c: Ctx, prefix: string) {
  if (wanted(`${prefix}idle-overview`)) {
    await openOverview(c.page);
    await idle(c, `${prefix}idle-overview`);
  }
  if (wanted(`${prefix}idle-calendar`)) {
    await openRoute(c.page, '/calendar');
    await idle(c, `${prefix}idle-calendar`);
  }
}

/** `scroll-<module>`: the per-frame scroll measurement on the page's longest scrollable list. */
const SCROLL_PAGES: Record<string, string> = {
  finance: '/finance?tab=transactions',
  todos: '/todos',
  mail: '/mail',
  settings: '/settings',
};
async function moduleScroll(c: Ctx, prefix: string) {
  for (const [id, path] of Object.entries(SCROLL_PAGES)) {
    const name = `${prefix}scroll-${id}`;
    if (!wanted(name)) continue;
    try {
      await openRoute(c.page, path);
      await scrollOverview(c, name, true);
    } catch (e) {
      c.failed[name] = String(e).split('\n')[0]!.slice(0, 200);
      console.log(`${name} failed: ${c.failed[name]}`);
    }
  }
}

/** Mocks and connections of the arrival scenarios, once per page (a seeded start). */
const arrivalReady = new WeakSet<Page>();

async function prepareArrival(page: Page) {
  if (arrivalReady.has(page)) return;
  arrivalReady.add(page);
  await mockWeather(page);
  await mockSpotify(page);
  // Answers of a normal network: later than the mock alone (a delayed route falls back to the mock).
  const late = (route: Parameters<Parameters<Page['route']>[1]>[0]) =>
    new Promise<void>((done) =>
      setTimeout(() => void route.fallback().then(done, done), ARRIVAL_NET_MS),
    );
  for (const host of [
    '**://api.open-meteo.com/**',
    '**://air-quality-api.open-meteo.com/**',
    'https://api.spotify.com/**',
    'https://accounts.spotify.com/api/token',
  ])
    await page.route(host, late);
  expect(await pickWeatherPlace(page), 'a place was picked').toBe(true);
  await seedConnected(page, ['show', 'control', 'playlists', 'library', 'history']);
}

/**
 * `arrival-<weather|music>-<first|second>`: the entry page from the sidebar, first in a fresh document (the overview
 * opened, no forecast in the device cache), then again after a stop on the calendar.
 */
async function arrivalRun(c: Ctx) {
  const { page } = c;
  await prepareArrival(page);
  for (const [id, area] of [
    ['weather', 'Planen'],
    ['music', 'Wissen'],
  ] as const) {
    if (!wanted(`arrival-${id}`)) continue;
    await page.evaluate(() =>
      ['tm-weather', 'tm-weather-tried'].forEach((k) => localStorage.removeItem(k)),
    );
    await openOverview(page);
    // The overview's weather widget may have read the forecast already: the page's own read starts without it.
    await page.evaluate(() =>
      ['tm-weather', 'tm-weather-tried'].forEach((k) => localStorage.removeItem(k)),
    );
    for (const visit of ['first', 'second'] as const) {
      if (visit === 'second') {
        await openNavArea(page, 'Planen');
        await mainNav(page).locator('a[href="/calendar"]').first().click();
        await expect(page).toHaveURL(/\/calendar/);
        await quiet(page, 'h1');
      }
      await openNavArea(page, area);
      const link = mainNav(page).locator(`a[href="/${id}"]`).first();
      await measure(
        c,
        `arrival-${id}-${visit}`,
        { first: 'input', extra: 'h1', visible: true },
        () => link.click(),
      );
      await expect(page).toHaveURL(new RegExp(`/${id}`));
    }
  }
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
        {
          first: 'input',
          extra: id === 'overview' ? 'grid' : 'h1',
          profile: true,
          trace: true,
          visible: true,
        },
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
      { first: 'input', extra: 'grid', profile: true, visible: true },
      () => mainNav(page).locator('a[href="/"]').first().click(),
    );
    await expect(page).toHaveURL(/\/$/);
  }
  // 7b arrival of the entry pages with a first-read hold
  if (wanted('arrival')) await arrivalRun(c);
  // 5 modules
  for (const id of MODULES) {
    if (!wanted(`fullscreen-on-${id}`) && !wanted(`fullscreen-off-${id}`)) continue;
    await page.goto(`/${id}`);
    await quiet(page, 'h1');
    await fullscreen(c, id, DESKTOP, FULL, RECTS_PAGE);
  }
  // 10 typing, idle, module scroll
  await typeRun(c, '', false);
  await idleRun(c, '');
  await moduleScroll(c, '');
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
  await typeRun(c, 'phone-', true);
  await idleRun(c, 'phone-');
  await moduleScroll(c, 'phone-');
}

// ---------------------------------------------------------------------------------------------------------------
// Summary and output

const NUM_KEYS = [
  'settled',
  'first',
  'visible50',
  'visible',
  'cls',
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
  'chars',
  'charMed',
  'charP95',
  'charMax',
  'evtCount',
  'evtSlow',
  'evtMax',
  'idbPerChar',
  'commitsPerChar',
  'renderedPerChar',
  'windowMs',
  'taskPerS',
  'appFrames',
];

const med = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2;
};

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
    'vis50/vis': s.visible ? `${cell(s, 'visible50')}/${cell(s, 'visible')}` : '-',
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
      s.charMed ? `char ${cell(s, 'charMed')}/${cell(s, 'charP95')}/${cell(s, 'charMax')}` : '',
      s.taskPerS ? `task/s ${cell(s, 'taskPerS')} rAF ${cell(s, 'appFrames')}` : '',
      s.idbOps ? `idb ${cell(s, 'idbOps')}` : '',
      s.rootChanges ? `root ${cell(s, 'rootChanges')}` : '',
      s.cls ? `cls ${cell(s, 'cls')}` : '',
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
  if (process.env.FEEL_LATENCY) {
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency: Number(process.env.FEEL_LATENCY),
      downloadThroughput: -1,
      uploadThroughput: -1,
    });
  }
  const c: Ctx = { page, cdp, raw: {}, profiles: {}, traces: {}, failed: {} };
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
      arrival: process.env.FEEL_ARRIVAL ?? 'linear120,hold',
      quietMs: QUIET,
      capMs: CAP,
      at: new Date().toISOString(),
    },
    scenarios: summary,
    ...(Object.keys(c.failed).length ? { failed: c.failed } : {}),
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

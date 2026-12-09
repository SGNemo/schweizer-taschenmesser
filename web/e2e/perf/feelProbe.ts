import type { CDPSession } from '@playwright/test';

/**
 * In-page probe and CDP helpers shared by the feel measurements (`feel.spec.ts`, `layout-first.spec.ts`). The probe
 * functions run in the page (`addInitScript` / `page.evaluate`): they must not use anything from this module's scope.
 */
export interface Feel {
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
export function feelProbe(opts: { renders: boolean }) {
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
export function nativeFrames() {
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

export type FirstMode = 'now' | 'resize' | 'input' | 'cold';
export interface Arm {
  first: FirstMode;
  rects?: string;
  frames?: boolean;
  /** A page arrives: watch for `visible50` / `visible` from the trigger on. */
  visible?: boolean;
}

export function arm({ first, rects, frames, extra, visible }: Arm & { extra?: string }) {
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

export function waitSettled([quiet, cap, extra]: readonly [number, number, string]) {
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

export async function metrics(cdp: CDPSession): Promise<Record<string, number>> {
  const { metrics: list } = (await cdp.send('Performance.getMetrics')) as {
    metrics: { name: string; value: number }[];
  };
  return Object.fromEntries(list.map((m) => [m.name, m.value]));
}

export function cdpDeltas(before: Record<string, number>, after: Record<string, number>) {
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

export interface ProfileNode {
  id: number;
  callFrame: { url: string; functionName: string; lineNumber?: number };
}
export interface CpuProfile {
  nodes: ProfileNode[];
  samples?: number[];
  timeDeltas?: number[];
}

export interface TraceEvent {
  name: string;
  ph: string;
  /** µs, trace clock */
  ts?: number;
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
export async function readTrace(cdp: CDPSession, steps = 1): Promise<Record<string, unknown>> {
  return summarizeTrace(await readTraceEvents(cdp), steps);
}

/** `readTrace` on events already read (`readTraceEvents`). */
export function summarizeTrace(events: TraceEvent[], steps = 1): Record<string, unknown> {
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

/** Ends the trace started by `startTrace` and returns its raw events. */
export async function readTraceEvents(cdp: CDPSession): Promise<TraceEvent[]> {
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
  return Array.isArray(parsed) ? parsed : (parsed.traceEvents ?? []);
}

/** `extra`: more trace categories (e.g. `disabled-by-default-devtools.timeline.invalidationTracking`). */
export async function startTrace(cdp: CDPSession, extra: string[] = []) {
  await cdp.send('Tracing.start', {
    transferMode: 'ReturnAsStream',
    traceConfig: {
      includedCategories: [
        'devtools.timeline',
        'disabled-by-default-devtools.timeline',
        'disabled-by-default-devtools.timeline.stack',
        'blink.user_timing',
        'cc',
        ...extra,
      ],
    },
  });
}

export const med = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[(s.length - 1) / 2]! : (s[s.length / 2 - 1]! + s[s.length / 2]!) / 2;
};

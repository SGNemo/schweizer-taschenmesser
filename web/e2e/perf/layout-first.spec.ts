import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { expect, type CDPSession, type Page } from '@playwright/test';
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
 * "Layout first" on the overview (manual tooling, `npm run measure:layout`; not in CI or `npm run e2e`): after a
 * window resize, how long until every card stands at its final place and size, in how many visible steps, and what
 * causes each step. Same set-up as feel.spec.ts: seeded Dev-Preview build (`medium`), every module of the window on,
 * the overview in "Ausführlich", dark scheme, fixed date, CPU slowed through CDP.
 *
 * Scenarios (each from a settled page): `jump-max` 1100×760 → 2000×1080 and `jump-restore` back (crosses the 1200 px
 * sidebar swap), `jump-1920-on/off` 1280×800 ↔ 1920×1080, `jump-2560-on/off` 1600×900 ↔ 2560×1440, `drag-1280`
 * 1280 → 1580 px in 30 steps.
 *
 * Pass A (timeline, reads rects): every frame, after the frame (a task posted from rAF, so the read sees what that
 * frame painted, ResizeObserver work included), the rect of each grid child relative to the grid, mounts/unmounts,
 * `data-wait`; a MutationObserver on the grid sorts every mutation to its card (svg / text / child list / attribute,
 * placement writes on the card = `place`, `data-wait`, image loads, skeleton on/off). Ends 600 ms after the last change
 * (cap 10 s). Pass B (timing, no rect reads): CDP metrics, a trace (paint, forced layouts), React commits and rendered
 * components per card (devtools hook; its walk adds a little script time), IndexedDB requests per store, long
 * animation frames. Pass C (4× only): per card, an inline width 40 px smaller and a forced layout, 5 times (style +
 * layout only; observer script that would follow is not included).
 *
 * Env: LF_RATE (4), LF_RUNS (5), LF_ONLY (comma list of scenario names or prefixes), LF_OUT
 * (node_modules/.cache/layout-first), LF_LABEL (`baseline`), LF_BASE_URL (another preview; see the config).
 * Modes instead of the measurement: LF_PROFILE=1 (one CDP CPU profile per jump at the set rate; LF_MAPS = folder of a
 * `--minify false --sourcemap` build: self time per source directory and top functions), LF_FILM=<dir> (screencast of
 * `jump-max`, one png per frame named by ms after the trigger).
 */
const RATE = Number(process.env.LF_RATE ?? 4);
const RUNS = Number(process.env.LF_RUNS ?? 5);
const ONLY = process.env.LF_ONLY?.split(',').filter(Boolean);
const OUT = process.env.LF_OUT ?? 'node_modules/.cache/layout-first';
const LABEL = process.env.LF_LABEL ?? 'baseline';
const PROFILE = process.env.LF_PROFILE === '1';
const MAPS = process.env.LF_MAPS;
const FILM = process.env.LF_FILM;
const QUIET = 600;
const CAP = 10_000;
const GRID = '[data-testid="home-grid"]';

interface Size {
  width: number;
  height: number;
}
interface Scenario {
  name: string;
  from: Size;
  to: Size;
  /** A drag in this many steps instead of a jump. */
  steps?: number;
}
const SMALL = { width: 1100, height: 760 };
const MAX = { width: 2000, height: 1080 };
const D1280 = { width: 1280, height: 800 };
const FHD = { width: 1920, height: 1080 };
const J1600 = { width: 1600, height: 900 };
const J2560 = { width: 2560, height: 1440 };
const SCENARIOS: Scenario[] = [
  { name: 'jump-max', from: SMALL, to: MAX },
  { name: 'jump-restore', from: MAX, to: SMALL },
  { name: 'jump-1920-on', from: D1280, to: FHD },
  { name: 'jump-1920-off', from: FHD, to: D1280 },
  { name: 'jump-2560-on', from: J1600, to: J2560 },
  { name: 'jump-2560-off', from: J2560, to: J1600 },
  { name: 'drag-1280', from: D1280, to: { width: 1580, height: 800 }, steps: 30 },
];
const wanted = (name: string) => !ONLY || ONLY.some((o) => name === o || name.startsWith(o));

// ---------------------------------------------------------------------------------------------------------------
// In-page: timing-pass extras (IndexedDB per store, long animation frames, React renders per card)

interface Fiber {
  tag: number;
  flags: number;
  type: { displayName?: string; name?: string; render?: { name?: string } } | string | null;
  child: Fiber | null;
  sibling: Fiber | null;
  alternate: Fiber | null;
  return: Fiber | null;
  stateNode: unknown;
}
interface LfB {
  on: boolean;
  stores: Record<string, number>;
  loafs: { start: number; dur: number; block: number }[];
  commits: number;
  fibers: Fiber[];
}

/** Runs before app code: counts only while `__lfB.on`. Installs the devtools hook (feelProbe's is left off). */
function lfInit() {
  const b: LfB = { on: false, stores: {}, loafs: [], commits: 0, fibers: [] };
  (window as unknown as { __lfB: LfB }).__lfB = b;
  for (const proto of [IDBObjectStore.prototype, IDBIndex.prototype])
    for (const m of [
      'getAll',
      'getAllKeys',
      'get',
      'getKey',
      'count',
      'openCursor',
      'openKeyCursor',
    ]) {
      const original = (proto as unknown as Record<string, (...a: unknown[]) => unknown>)[m];
      if (!original) continue;
      (proto as unknown as Record<string, unknown>)[m] = function (this: unknown, ...a: unknown[]) {
        if (b.on) {
          const store =
            this instanceof IDBIndex ? this.objectStore.name : (this as IDBObjectStore).name;
          b.stores[store] = (b.stores[store] ?? 0) + 1;
        }
        return original.apply(this, a);
      };
    }
  try {
    new PerformanceObserver((list) => {
      if (!b.on) return;
      for (const e of list.getEntries())
        b.loafs.push({
          start: e.startTime,
          dur: e.duration,
          block: (e as unknown as { blockingDuration?: number }).blockingDuration ?? 0,
        });
    }).observe({ type: 'long-animation-frame' });
  } catch {
    // no LoAF in this engine
  }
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
      if (!b.on) return;
      b.commits++;
      // Same walk as feelProbe: components that rendered in this commit; the card is resolved after the scenario.
      const stack: Fiber[] = root.current.child ? [root.current.child] : [];
      while (stack.length) {
        const fb = stack.pop()!;
        if (fb.sibling) stack.push(fb.sibling);
        if ([0, 1, 11, 14, 15].includes(fb.tag) && (fb.alternate === null || (fb.flags & 1) === 1))
          b.fibers.push(fb);
        if (fb.child && (fb.alternate === null || fb.child !== fb.alternate.child))
          stack.push(fb.child);
      }
    },
  };
}

function lfBStart() {
  const b = (window as unknown as { __lfB: LfB }).__lfB;
  Object.assign(b, { on: true, stores: {}, loafs: [], commits: 0, fibers: [] });
}

function lfBCollect([t0, end]: readonly [number, number]) {
  const b = (window as unknown as { __lfB: LfB }).__lfB;
  b.on = false;
  const perCard: Record<string, { n: number; names: Record<string, number> }> = {};
  for (const fb of b.fibers) {
    let p = fb.return;
    while (p && p.tag !== 5) p = p.return;
    const el = p?.stateNode as Element | undefined;
    const card = el?.closest?.('[data-testid^="widget-"]');
    const key = card ? card.getAttribute('data-testid')! : 'outside cards';
    const t = fb.type;
    const name =
      !t || typeof t === 'string' ? '?' : t.displayName || t.name || t.render?.name || '(anon)';
    const c = (perCard[key] ??= { n: 0, names: {} });
    c.n++;
    c.names[name] = (c.names[name] ?? 0) + 1;
  }
  const loafs = b.loafs.filter((l) => l.start + l.dur > t0 && l.start < end);
  const result = {
    commits: b.commits,
    rendered: b.fibers.length,
    perCard,
    stores: b.stores,
    idb: Object.values(b.stores).reduce((a, x) => a + x, 0),
    loafCount: loafs.length,
    loafSum: Math.round(loafs.reduce((a, l) => a + l.dur, 0)),
    loafMax: Math.round(Math.max(0, ...loafs.map((l) => l.dur))),
    loafBlock: Math.round(loafs.reduce((a, l) => a + l.block, 0)),
  };
  b.fibers = [];
  return result;
}

// ---------------------------------------------------------------------------------------------------------------
// In-page: timeline pass

/** [x, y, w, h relative to the grid, data-wait 0/1] */
type Rect = [number, number, number, number, number];
/** [key, dx, dy, dw, dh] or [key, 'mount' | 'unmount'] */
type Change = [string, number, number, number, number] | [string, 'mount' | 'unmount'];
interface Frame {
  t: number;
  vw: number;
  ch: Change[];
  /** card key → mutation kinds since the last sample */
  mu: Record<string, string>;
  packs: number;
}
interface CardFinal {
  key: string;
  area: string | null;
  size: string | null;
  picture: string | null;
  inView: boolean;
  w: number;
  h: number;
}
interface TimelineResult {
  first: number;
  frameCount: number;
  lastRect: number;
  lastContent: number;
  capped: boolean;
  frames: Frame[];
  cardMut: Record<string, { n: number; svg: number; last: number }>;
  vwSeen: [number, number][];
  imgs: number;
  final: CardFinal[];
}
interface LfA {
  t0: number;
  target: number;
  prev: Map<string, Rect>;
  frames: Frame[];
  acc: Map<string, Set<string>>;
  packsAcc: number;
  lastRect: number;
  lastContent: number;
  first: number;
  frameCount: number;
  done: boolean;
  cardMut: Record<string, { n: number; svg: number; last: number }>;
  vwSeen: [number, number][];
  imgs: number;
  skel: Map<string, boolean>;
  stop: () => void;
  final: () => CardFinal[];
}

function lfAStart(target: number) {
  const w = window as unknown as { __feel: Feel; __lfA: LfA };
  const f = w.__feel;
  const grid = document.querySelector('[data-testid="home-grid"]') as HTMLElement;
  const keyOf = (el: Element) =>
    el.getAttribute('data-testid') ??
    `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0] ?? ''}`;
  const snap = () => {
    const g = grid.getBoundingClientRect();
    const m = new Map<string, Rect>();
    for (const el of Array.from(grid.children)) {
      const r = el.getBoundingClientRect();
      m.set(keyOf(el), [
        Math.round(r.x - g.x),
        Math.round(r.y - g.y),
        Math.round(r.width),
        Math.round(r.height),
        el.hasAttribute('data-wait') ? 1 : 0,
      ]);
    }
    return m;
  };
  const hasSkel = (el: Element | null) => !!el?.querySelector('[class*="skeleton"]');
  const s: LfA = {
    t0: f.now(),
    target,
    prev: snap(),
    frames: [],
    acc: new Map(),
    packsAcc: 0,
    lastRect: 0,
    lastContent: 0,
    first: 0,
    frameCount: 0,
    done: false,
    cardMut: {},
    vwSeen: [[innerWidth, 0]],
    imgs: 0,
    skel: new Map(Array.from(grid.children).map((el) => [keyOf(el), hasSkel(el)])),
    stop: () => {},
    final: () => [],
  };
  w.__lfA = s;
  const add = (key: string, kind: string) => {
    let set = s.acc.get(key);
    if (!set) s.acc.set(key, (set = new Set()));
    set.add(kind);
  };
  const cardOf = (n: Node): Element | null => {
    let el: Element | null = n.nodeType === 1 ? (n as Element) : n.parentElement;
    while (el && el.parentElement !== grid) el = el.parentElement;
    return el;
  };
  const mo = new MutationObserver((recs) => {
    const now = f.now() - s.t0;
    let packed = false;
    for (const r of recs) {
      if (r.target === grid) {
        if (r.type === 'attributes' && r.attributeName === 'data-pack-rounds') packed = true;
        continue;
      }
      const card = cardOf(r.target);
      if (!card) continue;
      const key = keyOf(card);
      if (r.target === card && r.type === 'attributes') {
        if (r.attributeName === 'style') {
          add(key, 'place');
          packed = true;
        } else if (r.attributeName === 'data-wait')
          add(key, card.hasAttribute('data-wait') ? 'wait+' : 'wait-');
        else add(key, `cardattr:${r.attributeName}`);
        continue;
      }
      const el = r.target.nodeType === 1 ? (r.target as Element) : r.target.parentElement;
      const kind = el?.closest('svg')
        ? 'svg'
        : r.type === 'characterData'
          ? 'text'
          : r.type === 'childList'
            ? 'child'
            : 'attr';
      add(key, kind);
      const c = (s.cardMut[key] ??= { n: 0, svg: 0, last: 0 });
      c.n++;
      if (kind === 'svg') c.svg++;
      c.last = now;
      s.lastContent = now;
    }
    if (packed) s.packsAcc++;
  });
  mo.observe(grid, { subtree: true, childList: true, attributes: true, characterData: true });
  const onLoad = (e: Event) => {
    const t = e.target as Element;
    if (t.tagName !== 'IMG') return;
    const card = cardOf(t);
    if (card) add(keyOf(card), e.type === 'load' ? 'img' : 'imgerr');
    s.imgs++;
  };
  grid.addEventListener('load', onLoad, true);
  grid.addEventListener('error', onLoad, true);
  // After-frame read: a task posted from rAF runs after that frame's style, layout, ResizeObserver and paint.
  const ch = new MessageChannel();
  const queue: number[] = [];
  const sample = (t: number) => {
    if (s.done) return;
    s.frameCount++;
    const vw = innerWidth;
    if (!s.first && vw === s.target) s.first = t;
    if (s.vwSeen.at(-1)![0] !== vw) s.vwSeen.push([vw, t]);
    const cur = snap();
    const changes: Change[] = [];
    for (const [k, v] of cur) {
      const p = s.prev.get(k);
      if (!p) changes.push([k, 'mount']);
      else if (p[0] !== v[0] || p[1] !== v[1] || p[2] !== v[2] || p[3] !== v[3])
        changes.push([k, v[0] - p[0], v[1] - p[1], v[2] - p[2], v[3] - p[3]]);
    }
    for (const k of s.prev.keys()) if (!cur.has(k)) changes.push([k, 'unmount']);
    for (const k of s.acc.keys()) {
      const el = Array.from(grid.children).find((c) => keyOf(c) === k) ?? null;
      const now = hasSkel(el);
      if (now !== (s.skel.get(k) ?? false)) s.acc.get(k)!.add(now ? 'skel+' : 'skel-');
      s.skel.set(k, now);
    }
    if (changes.length || s.acc.size || s.packsAcc)
      s.frames.push({
        t: Math.round(t),
        vw,
        ch: changes,
        mu: Object.fromEntries([...s.acc].map(([k, set]) => [k, [...set].join(',')])),
        packs: s.packsAcc,
      });
    if (changes.length) s.lastRect = t;
    s.acc = new Map();
    s.packsAcc = 0;
    s.prev = cur;
  };
  ch.port1.onmessage = () => sample(queue.shift()!);
  const frame = () => {
    if (s.done) return;
    queue.push(f.now() - s.t0);
    ch.port2.postMessage(0);
    f.raf(frame);
  };
  f.raf(frame);
  s.stop = () => {
    s.done = true;
    mo.disconnect();
    grid.removeEventListener('load', onLoad, true);
    grid.removeEventListener('error', onLoad, true);
    ch.port1.close();
  };
  s.final = () =>
    Array.from(grid.children).map((el) => {
      const r = el.getBoundingClientRect();
      return {
        key: keyOf(el),
        area: el.getAttribute('data-area'),
        size: el.getAttribute('data-size'),
        picture: el.getAttribute('data-picture'),
        inView: r.bottom > 0 && r.top < innerHeight,
        w: Math.round(r.width),
        h: Math.round(r.height),
      };
    });
}

function lfAWait([quiet, cap]: readonly [number, number]) {
  const w = window as unknown as { __feel: Feel; __lfA: LfA };
  const f = w.__feel;
  const s = w.__lfA;
  return new Promise<TimelineResult>((resolve) => {
    const tick = () => {
      const now = f.now() - s.t0;
      const last = Math.max(s.lastRect, s.lastContent, s.first);
      const quietNow = s.first > 0 && now - last >= quiet;
      if (!quietNow && now <= cap) {
        f.st(tick, 25);
        return;
      }
      s.stop();
      resolve({
        first: Math.round(s.first),
        frameCount: s.frameCount,
        lastRect: Math.round(s.lastRect),
        lastContent: Math.round(s.lastContent),
        capped: !quietNow,
        frames: s.frames,
        cardMut: s.cardMut,
        vwSeen: s.vwSeen.map(([v, t]) => [v, Math.round(t)]),
        imgs: s.imgs,
        final: s.final(),
      });
    };
    tick();
  });
}

/** Two frames after a resize step (as feel.spec.ts's drag). */
const twoFrames = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((r) => {
        const f = (window as unknown as { __feel: Feel }).__feel;
        f.raf(() => f.raf(() => r(f.now())));
      }),
  );

// ---------------------------------------------------------------------------------------------------------------
// Derived numbers of one timeline run

const isContent = (kinds: string) =>
  kinds.split(',').some((k) => ['svg', 'text', 'child', 'attr'].includes(k));

function derive(sc: Scenario, r: TimelineResult) {
  const f0 = r.first;
  const layoutFrames = r.frames.filter((fr) => fr.ch.length > 0);
  const contentFrames = r.frames.filter((fr) => Object.values(fr.mu).some(isContent));
  const cards: Record<
    string,
    {
      rectChanges: number;
      lastRect: number;
      ownHeightLate: number;
      widthLate: number;
      causeKinds: string[];
      lastContent: number;
      contentMuts: number;
      svgMuts: number;
      inView: boolean;
      size: string | null;
      picture: string | null;
    }
  > = {};
  for (const c of r.final)
    cards[c.key] = {
      rectChanges: 0,
      lastRect: 0,
      ownHeightLate: 0,
      widthLate: 0,
      causeKinds: [],
      lastContent: r.cardMut[c.key]?.last ?? 0,
      contentMuts: r.cardMut[c.key]?.n ?? 0,
      svgMuts: r.cardMut[c.key]?.svg ?? 0,
      inView: c.inView,
      size: c.size,
      picture: c.picture,
    };
  const causes: { t: number; card: string; dh: number; kinds: string }[] = [];
  r.frames.forEach((fr, i) => {
    for (const c of fr.ch) {
      const card = (cards[c[0]] ??= {
        rectChanges: 0,
        lastRect: 0,
        ownHeightLate: 0,
        widthLate: 0,
        causeKinds: [],
        lastContent: 0,
        contentMuts: 0,
        svgMuts: 0,
        inView: false,
        size: null,
        picture: null,
      });
      card.rectChanges++;
      card.lastRect = fr.t;
      if (fr.t <= f0) continue;
      const own = c[1] === 'mount' || (c[1] !== 'unmount' && c[4] !== 0);
      if (c[1] !== 'mount' && c[1] !== 'unmount' && c[3] !== 0) card.widthLate++;
      if (own) {
        card.ownHeightLate++;
        // What mutated in that card in this frame (and the sample before: a change can show one sample late).
        const kinds = [fr.mu[c[0]], r.frames[i - 1]?.mu[c[0]]].filter(Boolean).join(',');
        const set = [...new Set(kinds.split(',').filter(Boolean))].sort().join(',') || 'nothing';
        card.causeKinds.push(set);
        causes.push({
          t: fr.t,
          card: c[0],
          dh: c[1] === 'mount' ? NaN : (c[4] as number),
          kinds: c[1] === 'mount' ? 'mount' : set,
        });
      }
    }
  });
  const out: Record<string, unknown> = {
    tFirstFrame: f0,
    tLayoutFinal: r.lastRect,
    layoutSteps: layoutFrames.length,
    layoutStepsAfterFirst: layoutFrames.filter((fr) => fr.t > f0).length,
    tContentFinal: r.lastContent,
    contentSteps: contentFrames.length,
    packs: r.frames.reduce((a, fr) => a + fr.packs, 0),
    packFrames: r.frames.filter((fr) => fr.packs > 0).length,
    frames: r.frameCount,
    imgs: r.imgs,
    capped: r.capped,
    cards,
    causes,
    timeline: r.frames.map((fr) => ({
      t: fr.t,
      vw: fr.vw,
      rects: fr.ch.length,
      packs: fr.packs,
      own: fr.ch.filter((c) => c[1] === 'mount' || (c[1] !== 'unmount' && c[4] !== 0)).length,
    })),
  };
  if (sc.steps) {
    const widths = Array.from({ length: sc.steps }, (_, i) =>
      Math.round(sc.from.width + ((sc.to.width - sc.from.width) * (i + 1)) / sc.steps!),
    );
    const starts: number[] = [];
    let k = 0;
    for (const wd of widths) {
      while (k < r.vwSeen.length && r.vwSeen[k]![0] !== wd) k++;
      starts.push(k < r.vwSeen.length ? r.vwSeen[k]![1] : NaN);
    }
    out.dragSteps = widths.map((wd, i) => {
      const a = starts[i]!;
      const b = starts[i + 1] ?? Infinity;
      const late = layoutFrames.filter((fr) => fr.t > a && fr.t < b);
      const by = new Set<string>();
      for (const fr of late)
        for (const c of fr.ch)
          if (c[1] === 'mount' || (c[1] !== 'unmount' && c[4] !== 0)) by.add(c[0]);
      return { width: wd, lateFrames: late.length, causes: [...by] };
    });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Source maps (a small VLQ decoder: self time of a profile per source directory)

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
interface Decoded {
  sources: string[];
  /** per generated line: [generated column, source index, source line] sorted by column */
  lines: [number, number, number][][];
}
const mapCache = new Map<string, Decoded | null>();
function loadMap(url: string): Decoded | null {
  const file = basename(url.split('?')[0] ?? '');
  if (mapCache.has(file)) return mapCache.get(file)!;
  const path = `${MAPS}/assets/${file}.map`;
  let d: Decoded | null = null;
  if (MAPS && existsSync(path)) {
    const m = JSON.parse(readFileSync(path, 'utf8')) as { sources: string[]; mappings: string };
    const lines: [number, number, number][][] = [];
    let src = 0;
    let srcLine = 0;
    for (const line of m.mappings.split(';')) {
      let col = 0;
      const segs: [number, number, number][] = [];
      for (const seg of line.split(',')) {
        if (!seg) continue;
        const vals: number[] = [];
        let v = 0;
        let shift = 0;
        for (const ch of seg) {
          const x = B64.indexOf(ch);
          v += (x & 31) << shift;
          if (x & 32) shift += 5;
          else {
            vals.push(v & 1 ? -(v >> 1) : v >> 1);
            v = 0;
            shift = 0;
          }
        }
        col += vals[0]!;
        if (vals.length > 1) {
          src += vals[1]!;
          srcLine += vals[2] ?? 0;
          segs.push([col, src, srcLine]);
        }
      }
      lines.push(segs);
    }
    d = { sources: m.sources, lines };
  }
  mapCache.set(file, d);
  return d;
}
/** Source file (relative to `web/`) and 1-based source line of a generated position. */
function sourceOf(url: string, line: number, col: number): [string, number] {
  const d = loadMap(url);
  const segs = d?.lines[line];
  if (!d || !segs?.length) return [url.replace(/^.*\/assets\//, 'assets/'), line + 1];
  let lo = 0;
  let hi = segs.length - 1;
  let best = 0;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (segs[mid]![0] <= col) {
      best = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  const seg = segs[best]!;
  const src = (d.sources[seg[1]] ?? '?').replace(/^(\.\.\/)*(.*\/web\/)?/, '');
  return [src, seg[2] + 1];
}
function dirOf(src: string): string {
  const p = src.replace(/\\/g, '/');
  if (/node_modules\/(react-dom|scheduler)\//.test(p)) return 'react-dom';
  const mod = /src\/modules\/([^/]+)\//.exec(p);
  if (mod) return `src/modules/${mod[1]}`;
  if (p.includes('src/home/')) return 'src/home';
  if (p.includes('src/ui/scene/')) return 'src/ui/scene';
  if (p.includes('src/ui/')) return 'src/ui (rest)';
  if (p.includes('src/core/')) return 'src/core';
  const other = /src\/([^/]+)\//.exec(p);
  if (other && !p.includes('node_modules')) return `other (src/${other[1]})`;
  const nm = /node_modules\/((?:@[^/]+\/)?[^/]+)/.exec(p);
  return nm ? `other (${nm[1]})` : 'other';
}
function profileByDir(profile: CpuProfile & { nodes: { callFrame: { columnNumber?: number } }[] }) {
  const byNode = new Map(profile.nodes.map((n) => [n.id, n]));
  const dirs: Record<string, number> = {};
  const fns: Record<string, number> = {};
  (profile.samples ?? []).forEach((id, i) => {
    const node = byNode.get(id);
    const dt = (profile.timeDeltas?.[i] ?? 0) / 1000;
    const { url = '', functionName = '', lineNumber = -1 } = node?.callFrame ?? {};
    const col = (node?.callFrame as { columnNumber?: number } | undefined)?.columnNumber ?? 0;
    if (!url) {
      // V8's own buckets; everything else without a URL is a native DOM/API call or the harness's evaluate code.
      const own = ['(program)', '(idle)', '(garbage collector)', '(root)'].includes(functionName);
      const k = own ? `=${functionName.replace(/[()]/g, '')}` : '=native calls + harness';
      dirs[k] = (dirs[k] ?? 0) + dt;
      return;
    }
    const [src, srcLine] = sourceOf(url, lineNumber, col);
    const dir = dirOf(src);
    dirs[dir] = (dirs[dir] ?? 0) + dt;
    const fk = `${functionName || '(anonymous)'} (${src}:${srcLine})`;
    fns[fk] = (fns[fk] ?? 0) + dt;
  });
  const round = (o: Record<string, number>, n: number) =>
    Object.fromEntries(
      Object.entries(o)
        .sort((a, b) => b[1] - a[1])
        .slice(0, n)
        .map(([k, v]) => [k, Math.round(v * 10) / 10]),
    );
  return { dirs: round(dirs, 40), fns: round(fns, 15) };
}

// ---------------------------------------------------------------------------------------------------------------
// Runner

interface Ctx {
  page: Page;
  cdp: CDPSession;
  a: Record<string, Record<string, unknown>[]>;
  b: Record<string, Record<string, unknown>[]>;
  c: Record<string, { shrink: number[]; back: number[] }>;
  profiles: Record<string, unknown>;
}

async function quiet(page: Page) {
  await page.evaluate(arm, { first: 'now' } as Arm);
  await page.evaluate(waitSettled, [QUIET, CAP, 'grid'] as const);
}

async function startAt(page: Page, size: Size) {
  await page.setViewportSize(size);
  await quiet(page);
}

/** The resize itself: one jump, or the drag's steps (two frames each, as feel.spec.ts). */
async function trigger(page: Page, sc: Scenario) {
  if (!sc.steps) return page.setViewportSize(sc.to);
  const times: number[] = [];
  for (let i = 1; i <= sc.steps; i++) {
    const t = await page.evaluate(() => (window as unknown as { __feel: Feel }).__feel.now());
    await page.setViewportSize({
      width: Math.round(sc.from.width + ((sc.to.width - sc.from.width) * i) / sc.steps),
      height: sc.to.height,
    });
    times.push((await twoFrames(page)) - t);
  }
  return times;
}

async function passA(c: Ctx, sc: Scenario) {
  await startAt(c.page, sc.from);
  await c.page.evaluate(lfAStart, sc.to.width);
  await trigger(c.page, sc);
  const r = await c.page.evaluate(lfAWait, [QUIET, CAP] as const);
  (c.a[sc.name] ??= []).push(derive(sc, r));
}

async function passB(c: Ctx, sc: Scenario, profile = false) {
  const { page, cdp } = c;
  await startAt(page, sc.from);
  if (profile) {
    await cdp.send('Profiler.enable');
    await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
    await cdp.send('Profiler.start');
  } else await startTrace(cdp);
  const before = await metrics(cdp);
  await page.evaluate(lfBStart);
  await page.evaluate(arm, { first: sc.steps ? 'now' : 'resize' } as Arm);
  const t0 = await page.evaluate(() => (window as unknown as { __feel: Feel }).__feel.t0);
  const steps = await trigger(page, sc);
  const r = (await page.evaluate(waitSettled, [QUIET, CAP, 'grid'] as const)) as Record<
    string,
    unknown
  >;
  const after = await metrics(cdp);
  const extra = await page.evaluate(lfBCollect, [t0, t0 + (r.settled as number) + 1] as const);
  if (profile) {
    const { profile: p } = (await cdp.send('Profiler.stop')) as { profile: CpuProfile };
    c.profiles[sc.name] = profileByDir(p as Parameters<typeof profileByDir>[0]);
    return;
  }
  const trace = await readTrace(cdp, sc.steps ?? 1);
  const { rendered: _r, commits: _c, frames: _f, rectLast: _l, rectFrames: _rf, ...rest } = r;
  const sample: Record<string, unknown> = {
    ...rest,
    ...cdpDeltas(before, after),
    paintMs: trace.paintMs,
    forced: trace.forced,
    forcedCount: trace.forcedCount,
    ...extra,
  };
  if (steps) {
    const s = [...steps].sort((a, b) => a - b);
    sample.stepMed = Math.round(s[Math.floor(s.length / 2)]!);
    sample.stepMax = Math.round(s.at(-1)!);
  }
  (c.b[sc.name] ??= []).push(sample);
}

/** Pass C: per card, inline width 40 px smaller + forced layout, restore + forced layout; `reps` times. */
function cardCost(reps: number) {
  const f = (window as unknown as { __feel: Feel }).__feel;
  const grid = document.querySelector('[data-testid="home-grid"]')!;
  const out: Record<string, { shrink: number[]; back: number[] }> = {};
  const cards = Array.from(grid.children).filter((e) =>
    e.matches('[data-testid^="widget-"]'),
  ) as HTMLElement[];
  return (async () => {
    for (const el of cards) {
      const k = el.getAttribute('data-testid')!;
      const inline = el.style.width;
      const shrink: number[] = [];
      const back: number[] = [];
      for (let r = 0; r < reps; r++) {
        const w = el.getBoundingClientRect().width;
        let t = f.now();
        el.style.width = `${w - 40}px`;
        el.getBoundingClientRect();
        shrink.push(f.now() - t);
        t = f.now();
        el.style.width = inline;
        el.getBoundingClientRect();
        back.push(f.now() - t);
      }
      out[k] = { shrink, back };
      await new Promise<void>((r) => f.raf(() => f.raf(() => r())));
    }
    return out;
  })();
}

async function film(c: Ctx, dir: string) {
  const { page, cdp } = c;
  const sc = SCENARIOS[0]!;
  await startAt(page, sc.from);
  mkdirSync(dir, { recursive: true });
  const shots: { ts: number; data: string }[] = [];
  cdp.on(
    'Page.screencastFrame',
    (e: { data: string; sessionId: number; metadata: { timestamp?: number } }) => {
      shots.push({ ts: e.metadata.timestamp ?? 0, data: e.data });
      void cdp.send('Page.screencastFrameAck', { sessionId: e.sessionId });
    },
  );
  await cdp.send('Page.startScreencast', {
    format: 'png',
    everyNthFrame: 1,
    maxWidth: sc.to.width,
    maxHeight: sc.to.height,
  });
  await page.waitForTimeout(500);
  await page.evaluate(arm, { first: 'resize' } as Arm);
  const at = Date.now() / 1000;
  await page.setViewportSize(sc.to);
  await page.evaluate(waitSettled, [QUIET, CAP, 'grid'] as const);
  await page.waitForTimeout(300);
  await cdp.send('Page.stopScreencast');
  // The last frame before the trigger, then every frame after it.
  const before = shots.filter((s) => s.ts < at).at(-1);
  const afterShots = shots.filter((s) => s.ts >= at);
  if (before) writeFileSync(`${dir}/before.png`, Buffer.from(before.data, 'base64'));
  for (const s of afterShots) {
    const ms = String(Math.round((s.ts - at) * 1000)).padStart(5, '0');
    writeFileSync(`${dir}/${ms}ms.png`, Buffer.from(s.data, 'base64'));
  }
  console.log(`film: ${afterShots.length} frames after the trigger in ${dir}`);
}

async function openOverview(page: Page) {
  await page.goto('/');
  await expect(page.locator(GRID)).toBeVisible({ timeout: 30_000 });
  const more = page.getByTestId('home-calm-more').getByRole('button').first();
  if (await more.isVisible()) await more.click();
  await quiet(page);
}

const summary = (xs: number[]) =>
  xs.length
    ? { med: Math.round(med(xs) * 10) / 10, min: Math.min(...xs), max: Math.max(...xs) }
    : undefined;

async function run(page: Page) {
  test.setTimeout(6 * 3_600_000);
  await page.addInitScript(feelProbe, { renders: false });
  await page.addInitScript(lfInit);
  await page.addInitScript(() => localStorage.setItem('tm-home-view', 'all'));
  await startSeeded(page);
  await page.addInitScript(nativeFrames);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Performance.enable');
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
  const c: Ctx = { page, cdp, a: {}, b: {}, c: {}, profiles: {} };
  await openOverview(page);
  const list = SCENARIOS.filter((s) => wanted(s.name));
  mkdirSync(OUT, { recursive: true });
  if (FILM) return film(c, FILM);
  if (PROFILE) {
    for (const sc of list.filter((s) => !s.steps)) await passB(c, sc, true);
    const file = `${OUT}/${LABEL}-profile-${RATE}x.json`;
    writeFileSync(file, JSON.stringify(c.profiles, null, 2));
    console.log(`written ${file}`);
    return;
  }
  for (let r = 0; r < RUNS; r++) {
    const began = Date.now();
    for (const sc of list) {
      await passA(c, sc);
      await passB(c, sc);
    }
    if (RATE === 4 && wanted('cards')) {
      await startAt(page, FHD);
      const cost = await page.evaluate(cardCost, 5);
      for (const [k, v] of Object.entries(cost)) {
        const e = (c.c[k] ??= { shrink: [], back: [] });
        e.shrink.push(...v.shrink);
        e.back.push(...v.back);
      }
    }
    console.log(
      `${LABEL} ${RATE}x run ${r + 1}/${RUNS} (${Math.round((Date.now() - began) / 1000)} s)`,
    );
  }
  let commit = '';
  try {
    commit = execSync('git rev-parse --short HEAD').toString().trim();
  } catch {
    // not a checkout
  }
  const num = (rows: Record<string, unknown>[], k: string) =>
    summary(rows.map((x) => x[k]).filter((x): x is number => typeof x === 'number'));
  const table = Object.fromEntries(
    list.map((sc) => {
      const a = c.a[sc.name] ?? [];
      const b = c.b[sc.name] ?? [];
      return [
        sc.name,
        {
          tFirstFrame: num(a, 'tFirstFrame'),
          tLayoutFinal: num(a, 'tLayoutFinal'),
          layoutSteps: num(a, 'layoutSteps'),
          tContentFinal: num(a, 'tContentFinal'),
          contentSteps: num(a, 'contentSteps'),
          packs: num(a, 'packs'),
          first: num(b, 'first'),
          settled: num(b, 'settled'),
          taskMs: num(b, 'taskMs'),
          scriptMs: num(b, 'scriptMs'),
          styleMs: num(b, 'styleMs'),
          layoutMs: num(b, 'layoutMs'),
          paintMs: num(b, 'paintMs'),
          layouts: num(b, 'layouts'),
          commits: num(b, 'commits'),
          rendered: num(b, 'rendered'),
          idb: num(b, 'idb'),
          loafCount: num(b, 'loafCount'),
          loafMax: num(b, 'loafMax'),
        },
      ];
    }),
  );
  const result = {
    meta: {
      label: LABEL,
      rate: RATE,
      runs: RUNS,
      commit,
      quietMs: QUIET,
      capMs: CAP,
      at: new Date().toISOString(),
    },
    table,
    timeline: c.a,
    timing: c.b,
    cardCost: Object.fromEntries(
      Object.entries(c.c).map(([k, v]) => [
        k,
        { shrink: summary(v.shrink), back: summary(v.back) },
      ]),
    ),
  };
  const file = `${OUT}/${LABEL}-${RATE}x.json`;
  writeFileSync(file, JSON.stringify(result, null, 2));
  console.table(
    Object.fromEntries(
      Object.entries(table).map(([k, v]) => [
        k,
        Object.fromEntries(Object.entries(v).map(([kk, vv]) => [kk, vv?.med])),
      ]),
    ),
  );
  console.log(`written ${file}`);
}

test.describe('overview layout first', () => {
  test.use({
    viewport: D1280,
    seeded: { scale: 'medium', desktop: true, preview: true },
  });
  test('layout-first', async ({ page }) => run(page));
});

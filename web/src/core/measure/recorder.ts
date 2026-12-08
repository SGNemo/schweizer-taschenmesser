/**
 * Measuring mode of the Dev-Preview: records frames, long tasks, long animation frames, slow interactions,
 * resources, resize bursts and per-route timings of the real window. Nothing runs outside a recording (no
 * observer, listener or rAF loop); everything stays in memory until `formatReport` turns it into text.
 *
 * Privacy: events are kept as timestamps (and the window size for resize), Event Timing entries as event type
 * and durations only, scripts and resources as file names only. Never a key, a target, text or coordinates.
 */
import { assetKind, pageStart, readEnv, type MeasureEnv } from './env';
import { fileBase, scriptName } from './stats';

export type MeasureMode = 'manual' | 'reload';
export type StopReason = 'user' | 'cap' | 'quiet';

export interface StartOptions {
  mode?: MeasureMode;
  /** Hard stop (default 5 minutes). */
  capMs?: number;
  /** Stop after this much quiet (no DOM change in `#main`, no long frame); off by default. */
  quietStopMs?: number;
}

export interface ResizeSample {
  t: number;
  w: number;
  h: number;
  dpr: number;
}

export interface LoafSample {
  start: number;
  duration: number;
  blocking: number;
  renderMs: number;
  styleLayoutMs: number;
  /** Summed over all scripts of the frame. */
  scriptMs: number;
  forcedMs: number;
  top?: { name: string; file: string; duration: number; forcedMs: number };
}

export interface InteractionSample {
  type: string;
  duration: number;
  inputDelay: number;
  processing: number;
}

export interface ResourceSample {
  start: number;
  duration: number;
  file: string;
}

export interface Visit {
  moduleId: string;
  mark: number;
  t0: number;
  first?: number;
  done: number;
  firstVisit: boolean;
  /** The visit ran into the 10 s cap or the recording ended before it was quiet. */
  capped: boolean;
}

export interface MeasureResult {
  mode: MeasureMode;
  stopReason: StopReason;
  startedAt: number;
  stoppedAt: number;
  env: MeasureEnv;
  unsupported: string[];
  frames: { times: Float64Array; deltas: Float64Array; modules: Int16Array };
  moduleIds: string[];
  resize: ResizeSample[];
  scroll: number[];
  typing: number[];
  click: number[];
  longTasks: Array<{ start: number; duration: number }>;
  loafs: LoafSample[];
  interactions: InteractionSample[];
  resources: ResourceSample[];
  visits: Visit[];
  /** Entries that did not fit any more, per list. */
  overflow: Record<string, number>;
}

export interface MeasureSnapshot {
  recording: boolean;
  mode?: MeasureMode;
  /** `performance.now()` at the start of the running recording. */
  startedAt?: number;
  /** The last finished recording and a counter that changes with each one. */
  result?: MeasureResult;
  seq: number;
}

export const MAX_RECORDING_MS = 5 * 60_000;
export const MAX_FRAMES = 60_000;
export const MAX_ENTRIES = 2_000;
/** Timestamps of input events (coalesced to one per 20 ms) and route visits. */
const MAX_EVENTS = 20_000;
const VISIT_QUIET_MS = 500;
const VISIT_CAP_MS = 10_000;
const INPUT_BEFORE_MARK_MS = 1_000;
/** Event Timing types kept: the ones a person triggers on purpose (no hover or focus noise). */
const DELIBERATE = new Set([
  'click',
  'dblclick',
  'contextmenu',
  'pointerdown',
  'pointerup',
  'mousedown',
  'mouseup',
  'keydown',
  'keypress',
  'keyup',
  'beforeinput',
  'input',
  'compositionend',
]);

/** Selector of a page that is laid out but not painted yet (`PageContainer` `held`, `useFirstReadHold`). */
const HELD = '[data-held]';

// ---- external store --------------------------------------------------------------------------

let snapshot: MeasureSnapshot = { recording: false, seq: 0 };
const listeners = new Set<() => void>();

function publish(next: MeasureSnapshot): void {
  snapshot = next;
  for (const l of listeners) l();
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const getSnapshot = (): MeasureSnapshot => snapshot;
export const isRecording = (): boolean => snapshot.recording;

// ---- storage helpers ---------------------------------------------------------------------------

class FrameStore {
  times = new Float64Array(4096);
  deltas = new Float64Array(4096);
  modules = new Int16Array(4096);
  length = 0;
  overflow = 0;

  push(t: number, d: number, m: number): void {
    if (this.length >= MAX_FRAMES) {
      this.overflow++;
      return;
    }
    if (this.length === this.times.length) {
      const size = Math.min(MAX_FRAMES, this.times.length * 2);
      this.times = grow(this.times, new Float64Array(size));
      this.deltas = grow(this.deltas, new Float64Array(size));
      this.modules = grow(this.modules, new Int16Array(size));
    }
    this.times[this.length] = t;
    this.deltas[this.length] = d;
    this.modules[this.length] = m;
    this.length++;
  }
}

function grow<T extends Float64Array | Int16Array>(from: T, to: T): T {
  to.set(from);
  return to;
}

function capped<T>(
  list: T[],
  item: T,
  name: string,
  overflow: Record<string, number>,
  cap = MAX_ENTRIES,
) {
  if (list.length < cap) list.push(item);
  else overflow[name] = (overflow[name] ?? 0) + 1;
}

// ---- recording state ------------------------------------------------------------------------------

interface OpenVisit {
  moduleId: string;
  mark: number;
  t0: number;
  first?: number;
  /** The condition for "first" held in the last frame; the next frame is the painted one. */
  firstSeen: boolean;
  lastActivity: number;
  firstVisit: boolean;
}

interface Session {
  mode: MeasureMode;
  startedAt: number;
  quietStopMs?: number;
  capMs: number;
  env: MeasureEnv;
  unsupported: string[];
  frames: FrameStore;
  moduleIds: string[];
  resize: ResizeSample[];
  scroll: number[];
  typing: number[];
  click: number[];
  longTasks: Array<{ start: number; duration: number }>;
  loafs: LoafSample[];
  interactions: InteractionSample[];
  resources: ResourceSample[];
  visits: Visit[];
  open?: OpenVisit;
  seen: Set<string>;
  overflow: Record<string, number>;
  /** Last DOM change in `#main` or end of a long frame/task: for the quiet stop. */
  lastActivity: number;
  lastFrame?: number;
  skipNextDelta: boolean;
  raf: number;
  timer: ReturnType<typeof setTimeout>;
  cleanup: Array<() => void>;
}

let session: Session | undefined;
/** The module shown now; kept also outside a recording (one string, no work). */
let currentModule: string | null = null;
/** Before the first `markRoute` of a reload recording: the first visit counts from the navigation start. */
let reloadVisitPending = false;

function moduleIndex(s: Session, id: string | null): number {
  if (id === null) return -1;
  let i = s.moduleIds.indexOf(id);
  if (i < 0) {
    i = s.moduleIds.length;
    s.moduleIds.push(id);
  }
  return i;
}

function supportedTypes(): readonly string[] {
  return typeof PerformanceObserver !== 'undefined' &&
    Array.isArray(PerformanceObserver.supportedEntryTypes)
    ? PerformanceObserver.supportedEntryTypes
    : [];
}

// ---- performance entries --------------------------------------------------------------------------

interface ScriptTiming {
  duration: number;
  invoker?: string;
  sourceFunctionName?: string;
  sourceURL?: string;
  forcedStyleAndLayoutDuration?: number;
}

interface LoafTiming extends PerformanceEntry {
  blockingDuration?: number;
  renderStart?: number;
  styleAndLayoutStart?: number;
  scripts?: readonly ScriptTiming[];
}

interface EventTiming extends PerformanceEntry {
  processingStart: number;
  processingEnd: number;
}

function loafSample(e: LoafTiming): LoafSample {
  const end = e.startTime + e.duration;
  let scriptMs = 0;
  let forcedMs = 0;
  let top: ScriptTiming | undefined;
  for (const sc of e.scripts ?? []) {
    scriptMs += sc.duration;
    forcedMs += sc.forcedStyleAndLayoutDuration ?? 0;
    if (!top || sc.duration > top.duration) top = sc;
  }
  return {
    start: e.startTime,
    duration: e.duration,
    blocking: e.blockingDuration ?? 0,
    renderMs: e.renderStart ? Math.max(0, end - e.renderStart) : 0,
    styleLayoutMs: e.styleAndLayoutStart ? Math.max(0, end - e.styleAndLayoutStart) : 0,
    scriptMs,
    forcedMs,
    top: top
      ? {
          name: scriptName(top.sourceFunctionName, top.invoker),
          file: fileBase(top.sourceURL),
          duration: top.duration,
          forcedMs: top.forcedStyleAndLayoutDuration ?? 0,
        }
      : undefined,
  };
}

function observe(
  s: Session,
  type: string,
  init: PerformanceObserverInit,
  onEntry: (e: PerformanceEntry) => void,
) {
  if (!supportedTypes().includes(type)) {
    s.unsupported.push(type);
    return;
  }
  try {
    const po = new PerformanceObserver((list) => {
      if (session !== s) return;
      for (const e of list.getEntries()) onEntry(e);
    });
    po.observe(init);
    s.cleanup.push(() => po.disconnect());
  } catch {
    s.unsupported.push(type);
  }
}

function touch(s: Session, at: number): void {
  if (at > s.lastActivity) s.lastActivity = at;
  if (s.open && at >= s.open.t0 && at > s.open.lastActivity) s.open.lastActivity = at;
}

// ---- route visits -----------------------------------------------------------------------------------

function closeVisit(s: Session, cappedVisit: boolean): void {
  const v = s.open;
  if (!v) return;
  s.open = undefined;
  const done = Math.min(Math.max(v.lastActivity, v.first ?? v.t0), v.t0 + VISIT_CAP_MS);
  s.visits.push({
    moduleId: v.moduleId,
    mark: v.mark,
    t0: v.t0,
    first: v.first,
    done,
    firstVisit: v.firstVisit,
    capped: cappedVisit,
  });
}

/** Called by the route tracker on every route change (module id, `overview`, `settings`, `other`). */
export function markRoute(moduleId: string | null): void {
  if (moduleId === currentModule && !reloadVisitPending) return;
  currentModule = moduleId;
  const s = session;
  if (!s || moduleId === null) return;
  const mark = performance.now();
  closeVisit(s, false);
  // The click or key that led here, if it was at most a second before the mark.
  const input = Math.max(s.click.at(-1) ?? -Infinity, s.typing.at(-1) ?? -Infinity);
  // A reload recording: the first page counts from the navigation start (performance time 0).
  const t0 = reloadVisitPending ? 0 : mark - input <= INPUT_BEFORE_MARK_MS ? input : mark;
  reloadVisitPending = false;
  const firstVisit = !s.seen.has(moduleId);
  s.seen.add(moduleId);
  s.open = { moduleId, mark, t0, firstSeen: false, lastActivity: mark, firstVisit };
}

function pageShown(): boolean {
  const main = document.getElementById('main');
  return !!main && !!main.querySelector('h1') && !main.querySelector(HELD);
}

// ---- frame loop -------------------------------------------------------------------------------------

function frame(s: Session, t: number): void {
  if (session !== s) return;
  if (s.lastFrame !== undefined && !s.skipNextDelta) {
    s.frames.push(t, t - s.lastFrame, moduleIndex(s, currentModule));
  }
  s.skipNextDelta = false;
  s.lastFrame = t;

  const v = s.open;
  if (v) {
    if (v.first === undefined) {
      // double rAF: the frame after the one in which the page was there is the one that painted it
      if (v.firstSeen) {
        v.first = t;
        touch(s, t);
      } else if (pageShown()) v.firstSeen = true;
    }
    const now = performance.now();
    if (v.first !== undefined && now - v.lastActivity >= VISIT_QUIET_MS) closeVisit(s, false);
    else if (now - v.t0 >= VISIT_CAP_MS) closeVisit(s, true);
  }

  if (s.quietStopMs !== undefined && !s.open && !reloadVisitPending) {
    const now = performance.now();
    if (now - Math.max(s.lastActivity, s.startedAt) >= s.quietStopMs) {
      finish('quiet');
      return;
    }
  }
  s.raf = requestAnimationFrame((next) => frame(s, next));
}

// ---- start / stop -----------------------------------------------------------------------------------

/** Starts a recording; a running one keeps running. */
export function startRecording(opts: StartOptions = {}): void {
  if (session) return;
  const startedAt = performance.now();
  const mode = opts.mode ?? 'manual';
  const s: Session = {
    mode,
    startedAt,
    quietStopMs: opts.quietStopMs,
    capMs: opts.capMs ?? MAX_RECORDING_MS,
    env: readEnv(startedAt),
    unsupported: [],
    frames: new FrameStore(),
    moduleIds: [],
    resize: [],
    scroll: [],
    typing: [],
    click: [],
    longTasks: [],
    loafs: [],
    interactions: [],
    resources: [],
    visits: [],
    seen: new Set(),
    overflow: {},
    lastActivity: startedAt,
    skipNextDelta: false,
    raf: 0,
    timer: setTimeout(() => finish('cap'), opts.capMs ?? MAX_RECORDING_MS),
    cleanup: [],
  };
  session = s;
  reloadVisitPending = mode === 'reload';

  observe(s, 'longtask', { type: 'longtask' }, (e) => {
    capped(s.longTasks, { start: e.startTime, duration: e.duration }, 'longtask', s.overflow);
    touch(s, e.startTime + e.duration);
  });
  observe(s, 'long-animation-frame', { type: 'long-animation-frame' }, (e) => {
    capped(s.loafs, loafSample(e as LoafTiming), 'long-animation-frame', s.overflow);
    touch(s, e.startTime + e.duration);
  });
  observe(s, 'event', { type: 'event', durationThreshold: 16 } as PerformanceObserverInit, (e) => {
    // only what a person does on purpose: hover events would eat the entry cap
    if (!DELIBERATE.has(e.name)) return;
    const ev = e as EventTiming;
    capped(
      s.interactions,
      {
        type: ev.name,
        duration: ev.duration,
        inputDelay: Math.max(0, ev.processingStart - ev.startTime),
        processing: Math.max(0, ev.processingEnd - ev.processingStart),
      },
      'event',
      s.overflow,
    );
  });
  observe(s, 'resource', { type: 'resource' }, (e) => {
    if (!assetKind(e.name)) return;
    capped(
      s.resources,
      { start: e.startTime, duration: e.duration, file: fileBase(e.name) },
      'resource',
      s.overflow,
    );
  });

  // Input events: timestamps only (scroll and wheel coalesced to one per 20 ms), the window size for resize.
  const stamp =
    (list: number[], name: string, gap = 0) =>
    (e: Event) => {
      const now = performance.now();
      // The event's own time: a busy main thread delays the listener, not the click.
      const t = e.timeStamp > 0 && e.timeStamp <= now ? e.timeStamp : now;
      const last = list.at(-1);
      if (last === undefined || t - last >= gap) capped(list, t, name, s.overflow, MAX_EVENTS);
    };
  const listen = (target: EventTarget, type: string, fn: (e: Event) => void) => {
    const opts = { capture: true, passive: true } as const;
    target.addEventListener(type, fn, opts);
    s.cleanup.push(() => target.removeEventListener(type, fn, opts));
  };
  listen(window, 'resize', () =>
    capped(
      s.resize,
      {
        t: performance.now(),
        w: window.innerWidth,
        h: window.innerHeight,
        dpr: window.devicePixelRatio,
      },
      'resize',
      s.overflow,
    ),
  );
  listen(document, 'scroll', stamp(s.scroll, 'scroll', 20));
  listen(document, 'wheel', stamp(s.scroll, 'scroll', 20));
  // `click`, not `pointerdown`: the time a press is held is the user's, not the app's.
  listen(document, 'click', stamp(s.click, 'click'));
  listen(document, 'keydown', stamp(s.typing, 'keydown'));
  // A hidden window has no frames: the gap is not a long frame.
  listen(document, 'visibilitychange', () => {
    s.skipNextDelta = true;
  });

  // DOM changes inside `#main` (route "done", the quiet stop); observed on the body because `#main` is
  // replaced on a reload and does not exist yet at boot.
  if (typeof MutationObserver !== 'undefined' && document.body) {
    const mo = new MutationObserver((records) => {
      if (session !== s) return;
      const main = document.getElementById('main');
      if (main && records.some((r) => main.contains(r.target))) touch(s, performance.now());
    });
    mo.observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    });
    s.cleanup.push(() => mo.disconnect());
  }

  s.raf = requestAnimationFrame((t) => frame(s, t));
  publish({ ...snapshot, recording: true, mode, startedAt });
  // A reload recording that starts after the route tracker already marked the page: that page is the visit.
  if (reloadVisitPending && currentModule !== null) markRoute(currentModule);
}

function finish(reason: StopReason): MeasureResult | undefined {
  const s = session;
  if (!s) return undefined;
  session = undefined;
  reloadVisitPending = false;
  cancelAnimationFrame(s.raf);
  clearTimeout(s.timer);
  for (const c of s.cleanup) c();
  closeVisit(s, true);
  const f = s.frames;
  if (f.overflow) s.overflow.frames = f.overflow;
  const result: MeasureResult = {
    mode: s.mode,
    stopReason: reason,
    startedAt: s.startedAt,
    stoppedAt: performance.now(),
    env: { ...s.env, page: pageStart(s.startedAt) },
    unsupported: s.unsupported,
    frames: {
      times: f.times.slice(0, f.length),
      deltas: f.deltas.slice(0, f.length),
      modules: f.modules.slice(0, f.length),
    },
    moduleIds: s.moduleIds,
    resize: s.resize,
    scroll: s.scroll,
    typing: s.typing,
    click: s.click,
    longTasks: s.longTasks,
    loafs: s.loafs,
    interactions: s.interactions,
    resources: s.resources,
    visits: s.visits,
    overflow: s.overflow,
  };
  publish({ recording: false, result, seq: snapshot.seq + 1 });
  return result;
}

/** Stops the running recording and returns its data (`undefined` when none was running). */
export function stopRecording(): MeasureResult | undefined {
  return finish('user');
}

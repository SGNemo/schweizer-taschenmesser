import { useLayoutEffect, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';

export interface Box {
  /** The element's size, px (0 before the first measurement). */
  w: number;
  h: number;
}

type Size = { w: number; h: number };

/** The border box of a ResizeObserver entry (what `getBoundingClientRect` gives without transforms). */
function entrySize(entry: ResizeObserverEntry | undefined): Size | undefined {
  if (!entry) return undefined;
  const b = entry.borderBoxSize?.[0];
  if (b) return { w: b.inlineSize, h: b.blockSize };
  return { w: entry.contentRect.width, h: entry.contentRect.height };
}

/** One `useBox` user: its element, its last rounded size and how it takes a new one. */
interface Watcher {
  el: Element;
  ro: ResizeObserver;
  last: Size | null;
  set: (size: Size) => void;
  measure: () => void;
}

// One observer for every picture on the page (below): all boxes a notification changes are drawn in one commit.
let shared: { ro: ResizeObserver; ctor: typeof ResizeObserver } | null = null;
const watchers = new Map<Element, Set<Watcher>>();

/**
 * A layout read that belongs to a picture (the clock tile's text box): run in the shared observer's notification
 * before any picture is drawn, so it finds the layout the notification reports instead of forcing a new one after the
 * drawings; what it returns is applied in the same commit as the boxes.
 */
interface Reader {
  read: () => (() => void) | undefined;
}
const readers = new Map<Element, Set<Reader>>();
/** The element whose `observe()` is running: a callback inside it (test stubs) is already inside a layout effect. */
let observing: Element | null = null;

function rounded(size: Size): Size {
  return { w: Math.round(size.w), h: Math.round(size.h) };
}

function notify(entries: readonly ResizeObserverEntry[] | undefined) {
  const updates: (() => void)[] = [];
  const take = (w: Watcher, size: Size | undefined) => {
    if (!size) {
      updates.push(w.measure);
      return;
    }
    const r = rounded(size);
    if (w.last && w.last.w === r.w && w.last.h === r.h) return;
    w.last = r;
    updates.push(() => w.set(r));
  };
  let matched = false;
  // the read phase: every reader whose element changed reads now, before the first write of this notification
  const reading = new Set<Reader>();
  for (const entry of entries ?? []) {
    const rs = readers.get(entry.target);
    if (rs) for (const r of rs) reading.add(r);
  }
  for (const r of reading) {
    const u = r.read();
    if (u) updates.push(u);
  }
  for (const entry of entries ?? []) {
    const set = watchers.get(entry.target);
    if (!set) continue;
    matched = true;
    for (const w of set) take(w, entrySize(entry));
  }
  // A callback without (matching) entries – test stubs: the element being observed, else everyone, takes the first
  // entry's size or measures itself (as each hook's own observer did).
  if (!matched && reading.size === 0) {
    const targets = observing
      ? [watchers.get(observing) ?? new Set<Watcher>()]
      : [...watchers.values()];
    for (const set of targets) for (const w of set) take(w, entrySize(entries?.[0]));
  }
  if (updates.length === 0) return;
  const apply = () => {
    for (const u of updates) u();
  };
  if (observing) apply();
  else if (windowJumped()) later(() => flushSync(apply));
  else flushSync(apply);
}

/** A window size change at least this large (px, either side) is a jump: fullscreen, maximise, a snap. */
const JUMP = 200;
let lastWindow: Size | null = null;
/**
 * Whether the window jumped in size since the last notification. A jump draws the pictures after the first paint of
 * the new layout (the old drawing is stretched for that frame): page, sidebar and cards come first, the most
 * expensive part last (a fullscreen jump: ~0.2 s at 4× CPU less before the first frame, fix "fullscreen in three
 * steps", 2026-12). Drag steps and a folding sidebar stay small and draw in the frame their box changes.
 */
function windowJumped(): boolean {
  const now = { w: window.innerWidth, h: window.innerHeight };
  const before = lastWindow;
  lastWindow = now;
  return !!before && (Math.abs(now.w - before.w) >= JUMP || Math.abs(now.h - before.h) >= JUMP);
}

let pending: (() => void)[] | null = null;
/** Runs `fn` in a task after the current frame (its paint); several in one frame run together, in order. */
function later(fn: () => void) {
  if (pending) {
    pending.push(fn);
    return;
  }
  pending = [fn];
  setTimeout(() => {
    const run = pending ?? [];
    pending = null;
    for (const f of run) f();
  }, 0);
}

function observer(): ResizeObserver {
  const ctor = ResizeObserver;
  if (!shared || shared.ctor !== ctor)
    shared = { ro: new ctor((entries) => notify(entries)), ctor };
  return shared.ro;
}

function watch(w: Watcher) {
  let set = watchers.get(w.el);
  if (!set) watchers.set(w.el, (set = new Set()));
  set.add(w);
  observing = w.el;
  try {
    w.ro.observe(w.el);
  } finally {
    observing = null;
  }
}

function unwatch(w: Watcher) {
  const set = watchers.get(w.el);
  set?.delete(w);
  if (set && set.size === 0) {
    watchers.delete(w.el);
    if (!readers.has(w.el)) w.ro.unobserve?.(w.el);
  }
  release();
}

function release() {
  if (watchers.size === 0 && readers.size === 0 && shared) {
    shared.ro.disconnect();
    shared = null;
  }
}

/**
 * Runs `read` whenever one of `els` changes its size, in the read phase of the observer every picture is drawn by
 * (see `Reader`); its result (a state update) is applied in the same commit as the pictures' boxes. Returns the stop.
 * Without a ResizeObserver it does nothing (the caller measures once itself).
 */
export function watchRead(
  els: readonly Element[],
  read: () => (() => void) | undefined,
): () => void {
  if (typeof ResizeObserver !== 'function') return () => undefined;
  const ro = observer();
  const r: Reader = { read };
  for (const el of els) {
    let set = readers.get(el);
    if (!set) readers.set(el, (set = new Set()));
    set.add(r);
    if (watchers.has(el)) continue;
    observing = el;
    try {
      ro.observe(el);
    } finally {
      observing = null;
    }
  }
  return () => {
    for (const el of els) {
      const set = readers.get(el);
      set?.delete(r);
      if (set && set.size === 0) {
        readers.delete(el);
        if (!watchers.has(el)) shared?.ro.unobserve?.(el);
      }
    }
    release();
  };
}

/**
 * The size of an element from `ResizeObserver` entries: a notification arrives after the layout and before the
 * paint, and every box it changes is rendered at once, in one `flushSync` for all pictures on the page. So a picture
 * is drawn for its box from the start and in the very frame its box changes (a folding sidebar, a window resize
 * step): never one frame of the old drawing stretched into the new box. The one exception is a jump of the window
 * (fullscreen, maximise, see `windowJumped`): there the pictures come after the first paint. No measurement forces a layout of the page
 * while it is being built (a `getBoundingClientRect` here cost the ToDos page ~0.1 s at 4× CPU). Without the observer
 * (old WebViews) the element is measured once. The same value keeps the same object: a resize by less than a pixel
 * draws nothing again (and costs no render).
 */
export function useBox(ref: RefObject<Element | null>, enabled = true): Box {
  const [box, setBox] = useState<Box>({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!enabled || !el) return;
    const set = (size: Size) => {
      const { w, h } = rounded(size);
      setBox((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    const measure = () => {
      const r = el.getBoundingClientRect();
      set({ w: r.width, h: r.height });
    };
    if (typeof ResizeObserver !== 'function') {
      measure();
      return;
    }
    const w: Watcher = { el, ro: observer(), last: null, set, measure };
    watch(w);
    return () => unwatch(w);
  }, [ref, enabled]);
  return box;
}

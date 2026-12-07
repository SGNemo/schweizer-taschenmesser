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
  for (const entry of entries ?? []) {
    const set = watchers.get(entry.target);
    if (!set) continue;
    matched = true;
    for (const w of set) take(w, entrySize(entry));
  }
  // A callback without (matching) entries – test stubs: the element being observed, else everyone, takes the first
  // entry's size or measures itself (as each hook's own observer did).
  if (!matched) {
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
  else flushSync(apply);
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
    w.ro.unobserve?.(w.el);
  }
  if (watchers.size === 0 && shared) {
    shared.ro.disconnect();
    shared = null;
  }
}

/**
 * The size of an element from `ResizeObserver` entries: a notification arrives after the layout and before the
 * paint, and every box it changes is rendered at once, in one `flushSync` for all pictures on the page. So a picture
 * is drawn for its box from the start and in the very frame its box changes (a folding sidebar, a window resize
 * step): never one frame of the old drawing stretched into the new box. No measurement forces a layout of the page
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

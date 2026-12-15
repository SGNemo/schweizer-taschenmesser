import { useSyncExternalStore } from 'react';

/** One `MediaQueryList` per query string, shared by every component that asks for it (new when `matchMedia` is). */
const lists = new Map<string, MediaQueryList>();
let listsOf: typeof window.matchMedia | null = null;
function list(query: string): MediaQueryList {
  if (listsOf !== window.matchMedia) {
    lists.clear();
    listsOf = window.matchMedia;
  }
  let mql = lists.get(query);
  if (!mql) {
    mql = window.matchMedia(query);
    lists.set(query, mql);
  }
  return mql;
}

/**
 * Callbacks run when the root element changes size: one shared `ResizeObserver`. Its callbacks run
 * in the same frame as the layout of the new size, before paint, and a render they cause is laid
 * out again before that paint.
 */
const rootListeners = new Set<() => void>();
let rootObserver: ResizeObserver | null = null;
export function onRootResize(cb: () => void): () => void {
  if (typeof ResizeObserver !== 'function') return () => undefined;
  rootListeners.add(cb);
  if (!rootObserver) {
    // The first callback comes with the first layout; harmless, the store compares the result.
    rootObserver = new ResizeObserver(() => {
      for (const l of [...rootListeners]) l();
    });
    rootObserver.observe(document.documentElement);
  }
  return () => {
    rootListeners.delete(cb);
    if (rootListeners.size === 0 && rootObserver) {
      rootObserver.disconnect();
      rootObserver = null;
    }
  };
}

/**
 * Subscribes to a media query. Re-renders only when the query starts or stops matching (not on
 * every resize tick), so it is cheap enough for structural decisions such as "panel or dialog".
 * Pure styling belongs in CSS / container queries instead.
 *
 * It also checks when the root element changes size: Chromium (and WebView2) delivers the query's
 * `change` event, and the window's `resize`, only after it has painted one or two frames at the new
 * size, so a jump to fullscreen showed the old structure (the icon rail at full width) before the
 * new one. The root's `ResizeObserver` runs before that first paint; the store compares the result,
 * so an unchanged query costs no render (fix "fullscreen in three steps", 2026-12).
 */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      if (typeof window.matchMedia !== 'function') return () => undefined;
      const mql = list(query);
      mql.addEventListener('change', onChange);
      const offRoot = onRootResize(onChange);
      return () => {
        mql.removeEventListener('change', onChange);
        offRoot();
      };
    },
    () => typeof window.matchMedia === 'function' && list(query).matches,
    () => false,
  );
}

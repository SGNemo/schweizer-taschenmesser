/**
 * "Back" closes what is open first (Android back gesture, browser back button): every open
 * dialog, row menu or sheet registers here and gets one history entry with a marker. A `popstate`
 * closes the topmost one instead of leaving the page. Pure logic over `window.history`; the React
 * side is `useBackClose`.
 *
 * - One entry per element (by id): registering twice adds nothing.
 * - Closing with a button releases the entry; `history.back()` only runs when our entry is on
 *   top (marker, or replaced in place by the router), and the resulting `popstate` is swallowed (it is ours).
 * - A close handler may answer `'keep'` ("discard the draft?" is shown): the entry is put back.
 * - A marker entry left behind (the router moved on while a menu was open) is skipped on the way
 *   back, so one press never lands on a page that looks unchanged.
 */
export type BackResult = void | 'keep';

interface Entry {
  id: string;
  close: () => BackResult;
  /** The router's position (`history.state.idx`) when our entry was pushed. */
  idx?: unknown;
}

const MARK = 'tmBack';

let stack: Entry[] = [];
/** `history.back()` calls of ours whose `popstate` has not arrived yet. */
let swallow = 0;
/** Pushes that wait until our own `history.back()` has settled (a push in between would be undone). */
let waiting: Array<() => void> = [];
let listening = false;
/** The router replaced our entry in place (`?new=1` dropped on close): put that state back after our `back()`. */
let restore: { state: unknown; url: string } | null = null;
/** Told about a user's history step (Back or Forward) that closed nothing, not about our own pops. */
const pageBack = new Set<() => void>();

function markerOnTop(): string | undefined {
  const state = history.state as Record<string, unknown> | null;
  const id = state?.[MARK];
  return typeof id === 'string' ? id : undefined;
}

function stateIdx(): unknown {
  return (history.state as Record<string, unknown> | null)?.idx;
}

/**
 * Our entry is still the top one: the marker is there, or the router replaced the entry in place
 * (a `replace` keeps its `idx`; a push moves on to the next one).
 */
function ownsTop(entry: Entry): boolean {
  const marker = markerOnTop();
  return marker === entry.id || (marker === undefined && stateIdx() === entry.idx);
}

function pushEntry(entry: Entry): void {
  const run = () => {
    history.pushState({ ...(history.state ?? {}), [MARK]: entry.id }, '');
    entry.idx = stateIdx();
  };
  if (swallow > 0) waiting.push(run);
  else run();
}

/** e2e hook: a `history.back()` of ours is in flight (a navigation started now would race it). */
function announcePending(): void {
  if (typeof window === 'undefined') return;
  (window as unknown as { __tmBackPending?: boolean }).__tmBackPending = swallow > 0;
}

function back(): void {
  swallow += 1;
  announcePending();
  history.back();
}

/**
 * Our `back()` landed on the entry below ours, which still shows `?new=1`: it takes over what the router had made of
 * ours before the router reads the address. React draws between two listeners, and a page that saw `?new=1` once more
 * opened its sheet again.
 */
function restoreFirst(e: Event): void {
  if (!e.isTrusted || swallow !== 1 || !restore) return;
  history.replaceState(restore.state, '', restore.url);
  restore = null;
}

function onPop(e: Event): void {
  // Only a real traversal is a Back: the vault module re-announces a URL it pushed with a
  // synthetic `popstate` for the router.
  if (!e.isTrusted) return;
  if (swallow > 0) {
    swallow -= 1;
    announcePending();
    if (swallow === 0) {
      const queued = waiting;
      waiting = [];
      for (const run of queued) run();
    }
    return;
  }
  const top = stack[stack.length - 1];
  if (!top) {
    const notify = () => {
      for (const listener of pageBack) listener();
    };
    // Landed on a marker nobody owns any more (see above): step over it, then tell the page.
    if (markerOnTop()) {
      back();
      waiting.push(notify);
    } else notify();
    return;
  }
  const result = top.close();
  if (result === 'keep') {
    pushEntry(top);
    return;
  }
  // Still ours (a handler that does not unmount): its entry is gone with this pop.
  stack = stack.filter((e) => e !== top);
}

/**
 * Called once before the router starts: a window calls its `popstate` listeners in the order they were added (also the
 * capturing ones), so only then `restoreFirst` comes before the router's own.
 */
export function watchBackFirst(): void {
  window.addEventListener('popstate', restoreFirst);
}

function listen(): void {
  if (!listening && typeof window !== 'undefined') {
    window.addEventListener('popstate', restoreFirst);
    window.addEventListener('popstate', onPop);
    listening = true;
  }
}

/**
 * Calls `listener` when the user's Back (or Forward) leads to another page and closed nothing open;
 * after a stale marker was stepped over, once that has settled. Not on our own `history.back()`
 * after a sheet closed by button, nor on a re-announced URL. Returns the unsubscribe function.
 */
export function onPageBack(listener: () => void): () => void {
  listen();
  pageBack.add(listener);
  return () => void pageBack.delete(listener);
}

/** Registers an open element. A second call with the same id only replaces its close handler. */
export function pushBack(id: string, close: () => BackResult): void {
  listen();
  const known = stack.find((e) => e.id === id);
  if (known) {
    known.close = close;
    return;
  }
  const entry: Entry = { id, close };
  stack.push(entry);
  pushEntry(entry);
}

/** The element closed by other means (button, route change): drop its entry. */
export function releaseBack(id: string): void {
  const index = stack.findIndex((e) => e.id === id);
  if (index < 0) return;
  const [entry] = stack.splice(index, 1);
  if (!entry || !ownsTop(entry)) return;
  if (markerOnTop() === undefined) restore = { state: history.state, url: location.href };
  back();
}

/** Open elements that hold an entry (tests, diagnostics). */
export function backDepth(): number {
  return stack.length;
}

/** Test helper: forget everything and detach the listener. */
export function resetBackStack(): void {
  stack = [];
  pageBack.clear();
  swallow = 0;
  waiting = [];
  restore = null;
  if (listening) {
    window.removeEventListener('popstate', restoreFirst);
    window.removeEventListener('popstate', onPop);
  }
  listening = false;
}

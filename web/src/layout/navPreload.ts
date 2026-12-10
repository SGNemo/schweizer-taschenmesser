import { preloadComponent } from '@/core/modules/lazy';
import { preloadOverview } from '@/home/preload';
import { availableManifests } from '@/core/modules/available';
import { areaTarget, type NavTree } from '@/core/modules/areas';
import type { ModuleRoute } from '@/core/modules/types';

/**
 * Page code behind the side bar, loaded before the click (QA round 8, Z4): a first visit whose code is not there yet
 * shows the loading card for at least React's reveal delay (≈ 300 ms), however fast the files arrive; code that is
 * already loaded renders at once (`core/modules/lazy.ts`). The router's idle preload (`router.tsx`) loads every route,
 * one per idle slot (≈ 50 ms each), so the last modules of the list were still missing seconds after the start.
 */

/**
 * How many side-bar targets load together (each is one wave of a few parallel files). The next wave waits until this
 * one has arrived and the next idle slot comes: on a slow device the waves slow down by themselves and leave room for
 * the start's own loads (the settings code, the overview's widgets).
 */
const PER_WAVE = 3;

/**
 * While a region of the page says it is still loading (`aria-busy`, e.g. the overview building its grid), the waves
 * wait, so they do not compete with what the user is looking at: measured, starting at once made the start's grid
 * 6 % later (13 % with 5 ms per request). After this long they go anyway (a region that stays busy).
 */
export const BUSY_WAIT_MS = 5000;
export const pageBusy = (): boolean => document.querySelector('[aria-busy="true"]') !== null;

/** The route component behind an app path (`/budgets`), if an available module owns exactly that route. */
export function loaderFor(path: string): ModuleRoute['component'] | undefined {
  for (const m of availableManifests())
    for (const r of m.routes) if (r.path.replace(/\/\*$/, '') === path) return r.component;
  return undefined;
}

/** The module path a side-bar link leads to: a module's own path, or the module an area icon of the rail opens. */
export function navTarget(tree: NavTree, href: string): string {
  const area = tree.areas.find((a) => a.to === href);
  return area ? areaTarget(area) : href;
}

/** The overview's path: its link preloads the cards' code (QA 8, Z2: the first way there from a module). */
export const OVERVIEW = '/';

const noPreload = (): boolean =>
  // e2e hook: tests of the loading card need page code that is not there yet (as in router.tsx).
  Boolean((window as unknown as { __tmNoPreload?: boolean }).__tmNoPreload);

interface Preloadable {
  preload?: () => Promise<unknown>;
}

/**
 * Loads the page code behind `path`; a no-op once loaded. With `inner`, also the part a thin route entry loads on its
 * own (`lazyOnline`'s `preload`: the chat view, which stays out of the precache, so only for a link the user is about
 * to open – pointer, focus, finger – never in the idle batch).
 */
export function preloadPath(path: string, inner = false): Promise<unknown> {
  // the overview: the code of its first page's cards (`home/preload.ts`)
  if (path === OVERVIEW) return noPreload() ? Promise.resolve() : preloadOverview();
  const loader = noPreload() ? undefined : loaderFor(path);
  if (!loader) return Promise.resolve();
  // Never offline: Chromium remembers a failed `import()` for the life of the page, so a hover would break the later
  // click once back online (`core/net/OnlineChunk.tsx`).
  const withInner = inner && navigator.onLine;
  return preloadComponent(loader).then((m) =>
    withInner ? (m as { default?: Preloadable } | undefined)?.default?.preload?.() : undefined,
  );
}

/** Every module path the side bar offers: favourites first, then the areas in their order (each path once). */
export function navTargets(tree: NavTree): string[] {
  return [...new Set([...tree.favourites, ...tree.areas.flatMap((a) => a.items)].map((i) => i.to))];
}

/**
 * Loads the code of `paths` in idle time, `PER_WAVE` at a time (an idle slot with a 2 s timeout before each wave, so a
 * busy page still gets them), once no region of the page is busy loading. Returns a cancel function.
 */
export function preloadPathsWhenIdle(paths: readonly string[]): () => void {
  if (noPreload() || paths.length === 0) return () => undefined;
  let next = 0;
  let stopped = false;
  let cancel: (() => void) | undefined;
  const began = performance.now();
  const step = () => {
    if (pageBusy() && performance.now() - began < BUSY_WAIT_MS) {
      schedule();
      return;
    }
    const wave = paths.slice(next, next + PER_WAVE).map((p) => preloadPath(p));
    next += PER_WAVE;
    if (next < paths.length)
      void Promise.all(wave).then(() => {
        if (!stopped) schedule();
      });
  };
  const schedule = () => {
    const idle = window.requestIdleCallback?.bind(window);
    if (idle) {
      const id = idle(step, { timeout: 2000 });
      cancel = () => window.cancelIdleCallback(id);
    } else {
      const id = window.setTimeout(step, 300);
      cancel = () => window.clearTimeout(id);
    }
  };
  schedule();
  return () => {
    stopped = true;
    cancel?.();
  };
}

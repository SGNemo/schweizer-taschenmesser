import { preloadComponent } from '@/core/modules/lazy';
import { availableManifests } from '@/core/modules/available';
import { areaTarget, type NavTree } from '@/core/modules/areas';
import type { ModuleRoute } from '@/core/modules/types';

/**
 * Page code behind the side bar, loaded before the click (QA round 8, Z4): a first visit whose code is not there yet
 * shows the loading card for at least React's reveal delay (≈ 300 ms), however fast the files arrive; code that is
 * already loaded renders at once (`core/modules/lazy.ts`). The router's idle preload (`router.tsx`) loads every route,
 * one per idle slot (≈ 50 ms each), so the last modules of the list were still missing seconds after the start.
 */

/** How many side-bar targets start loading per idle slot (each is one wave of a few parallel files). */
const PER_SLOT = 6;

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

const noPreload = (): boolean =>
  // e2e hook: tests of the loading card need page code that is not there yet (as in router.tsx).
  Boolean((window as unknown as { __tmNoPreload?: boolean }).__tmNoPreload);

/** Starts loading the page code behind `path` (pointer over a link, keyboard focus, press); a no-op once loaded. */
export function preloadPath(path: string): void {
  if (noPreload()) return;
  const loader = loaderFor(path);
  if (loader) void preloadComponent(loader);
}

/** Every module path the side bar offers: favourites first, then the areas in their order (each path once). */
export function navTargets(tree: NavTree): string[] {
  return [...new Set([...tree.favourites, ...tree.areas.flatMap((a) => a.items)].map((i) => i.to))];
}

/**
 * Loads the code of `paths` in idle time, `PER_SLOT` per slot (a 2 s timeout each, so a busy page still gets them),
 * from the first idle slot on, so the start's own work goes first. Returns a cancel function.
 */
export function preloadPathsWhenIdle(paths: readonly string[]): () => void {
  if (noPreload() || paths.length === 0) return () => undefined;
  let next = 0;
  let cancel: (() => void) | undefined;
  const step = () => {
    for (const p of paths.slice(next, next + PER_SLOT)) preloadPath(p);
    next += PER_SLOT;
    if (next < paths.length) schedule();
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
  return () => cancel?.();
}

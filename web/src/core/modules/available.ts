import { useMemo } from 'react';
import { getPlatform } from '@/core/platform';
import { useUiStore } from '@/stores/ui';
import { availableManifestsFor, isAvailableOn, visibleManifests } from './registry';
import type { ModuleManifest } from './types';

/**
 * Modules that exist on the running platform. A function, not a constant: the platform is only
 * known after `initPlatform()`, and module states are synced, so a desktop-only module must also
 * vanish from router, navigation, dashboard and services on the other platforms.
 *
 * This is the runtime universe: routes, services, sync, seed, data API and AI scope use it, so a
 * `preview` module the user switched on keeps working. Catalogues (library, palette, setup) go
 * through `isVisible` / `catalogManifests` instead.
 */
export const availableManifests = (): readonly ModuleManifest[] =>
  availableManifestsFor(getPlatform().kind);

/** What the maturity filter looks at. */
export interface MaturityContext {
  /** "In Arbeit anzeigen" (`stores/ui.ts`). */
  showPreview: boolean;
  /** Is the module switched on? Undefined while the states are still loading (= not on). */
  isEnabled?: (moduleId: string) => boolean;
}

/**
 * The one maturity rule for modules: a `preview` module is listed only while "In Arbeit anzeigen"
 * is on or the user has already switched it on (preview hides in catalogues and default lists,
 * never active data or routes). Platform (`manifest.platforms`), `retired` and `devOnly` are
 * applied before, in the registry.
 */
export function isVisible(m: ModuleManifest, ctx: MaturityContext): boolean {
  return m.maturity !== 'preview' || ctx.showPreview || ctx.isEnabled?.(m.id) === true;
}

/** `availableManifests()` for catalogues: without the preview modules the context hides. */
export const catalogManifests = (ctx: MaturityContext): readonly ModuleManifest[] =>
  availableManifests().filter((m) => isVisible(m, ctx));

/** Live `catalogManifests` for components: follows the "In Arbeit anzeigen" switch and the module states. */
export function useCatalogManifests(
  states: Readonly<Record<string, boolean>> | undefined,
): readonly ModuleManifest[] {
  const showPreview = useUiStore((s) => s.showPreview);
  return useMemo(
    () => catalogManifests({ showPreview, isEnabled: (id) => Boolean(states?.[id]) }),
    [showPreview, states],
  );
}

/**
 * Modules only the desktop app has, on the web or Android: the library lists them as „Nur am PC“
 * (QA round 7, M13), without a switch. Never part of routes, states or counts.
 */
export function pcOnlyManifests(ctx: MaturityContext): readonly ModuleManifest[] {
  const kind = getPlatform().kind;
  if (kind === 'desktop') return [];
  return visibleManifests.filter(
    (m) =>
      m.platforms?.length === 1 &&
      m.platforms[0] === 'desktop' &&
      !isAvailableOn(m, kind) &&
      isVisible(m, ctx),
  );
}

/**
 * Modules that exist, but not on this platform (`manifest.platforms`): their address shows a page that says so
 * instead of "Seite nicht gefunden" (QA round 8, W6). Unlike `pcOnlyManifests` this is for routes: it ignores the
 * maturity filter (the address is the same whether or not "In Arbeit anzeigen" is on) and also covers modules the
 * Android app has too. Never part of states or counts.
 */
export function appOnlyManifests(): readonly ModuleManifest[] {
  const kind = getPlatform().kind;
  return visibleManifests.filter((m) => m.platforms && !isAvailableOn(m, kind));
}

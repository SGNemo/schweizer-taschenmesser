import { lazy } from 'react';
import { lazyComponent, preloadComponent } from '@/core/modules/lazy';
import { applyStoredArrival } from './arrival/devArrival';

/**
 * Dev-Preview-only UI. The literal comparisons are replaced at build time, so stable builds get
 * `undefined` here and bundle none of the dev code (see `core/seed/devFlag.test.ts`).
 */
export const DeveloperSection =
  import.meta.env.VITE_RELEASE_CHANNEL === 'dev'
    ? lazy(() => import('@/pages/settings/DeveloperSection'))
    : undefined;

/** The component sheet (`/dev/components`): Dev-Preview, dev server and the E2E build only. */
export const ComponentSheet =
  import.meta.env.DEV ||
  import.meta.env.VITE_RELEASE_CHANNEL === 'dev' ||
  import.meta.env.VITE_INCLUDE_EXAMPLE === 'true'
    ? lazy(() => import('@/pages/ComponentSheet'))
    : undefined;

export const SeedBanner =
  import.meta.env.VITE_RELEASE_CHANNEL === 'dev' ? lazy(() => import('./SeedBanner')) : undefined;

const loadTestDataOffer =
  import.meta.env.VITE_RELEASE_CHANNEL === 'dev'
    ? () => import('./setup/TestDataOffer')
    : undefined;

/**
 * "Mit Testdaten ansehen" on the welcome card of an empty Dev-Preview app. Renders at once once its code is loaded
 * (`preloadTestDataOffer`, `core/modules/lazy.ts`): the card then stands complete in its first frame instead of
 * growing by the offer a moment later and pushing the overview down (QA 8, Z3).
 */
export const TestDataOffer = loadTestDataOffer ? lazyComponent(loadTestDataOffer) : undefined;
export const preloadTestDataOffer = loadTestDataOffer
  ? () => preloadComponent(loadTestDataOffer)
  : undefined;

export const loadDevCommands =
  import.meta.env.VITE_RELEASE_CHANNEL === 'dev' ? () => import('./devCommands') : undefined;

/** Measuring mode of the real window: route tracker, "Messung läuft" pill, result dialog. */
export const MeasureHost =
  import.meta.env.VITE_RELEASE_CHANNEL === 'dev'
    ? lazy(() => import('./measure/MeasureHost'))
    : undefined;

/** Its actions (start, stop and copy, reload and measure), for the shortcut and the palette. */
export const loadMeasure =
  import.meta.env.VITE_RELEASE_CHANNEL === 'dev'
    ? () => import('./measure/measureActions')
    : undefined;

/** Session flag of "Neu laden und Start messen": the next boot starts a recording. */
export const MEASURE_RELOAD_KEY = 'nemo-measure-reload';

// "Neu laden und Start messen": start as early as this gate is evaluated at boot (when the shell's code loads),
// stop after 2 s of quiet (at most 20 s). The host offers the result once it is mounted.
if (import.meta.env.VITE_RELEASE_CHANNEL === 'dev') {
  // "Seitenwechsel" (Entwicklerbereich): the stored crossfade variant before the first page arrives.
  applyStoredArrival();
  try {
    if (sessionStorage.getItem(MEASURE_RELOAD_KEY)) {
      sessionStorage.removeItem(MEASURE_RELOAD_KEY);
      void import('@/core/measure/recorder').then((m) =>
        m.startRecording({ mode: 'reload', quietStopMs: 2_000, capMs: 20_000 }),
      );
    }
  } catch {
    // no session storage: nothing to start
  }
}

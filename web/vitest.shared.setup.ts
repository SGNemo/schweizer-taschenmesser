import { afterAll, vi } from 'vitest';
import { allManifests } from '@/core/modules/registry';
import type { ModuleContributions } from '@/core/modules/types';
import { setPlatform } from '@/core/platform';
import { setNow } from '@/core/time/now';
import { resetUndoJournal } from '@/core/undo';
import { resetDb } from '@/test-utils';

// Only for the `node` project (vitest.config.ts): its files share one worker and one module cache
// (isolate: false), so each file starts with an empty app database, an empty undo journal, the web
// platform and the real clock, and leaves no fake timers, stubbed globals or spies behind for the next file.

// Vitest drops the module loads still pending when a file ends, and in a shared module cache the
// half-loaded module then fails every later file that imports it. App code loads these sources
// lazily, often in the background (live queries, services), so each worker loads them all once
// before its first file. A new lazy key in ModuleContributions belongs in this list.
const LAZY: readonly (keyof ModuleContributions)[] = [
  'calendarItems',
  'notifications',
  'attention',
  'plannable',
  'linkTarget',
  'chatContext',
  'pile',
  'planToday',
  'reserves',
  'moneyRows',
  'actuals',
  'headline',
  'externalCalendar',
  'arrivals',
  'services',
  'servicesOff',
  'aiCreateDefaults',
  'aiActionHandlers',
  'aiComputed',
];
const preloaded = globalThis as { __nemoLazyPreloaded?: boolean };
if (!preloaded.__nemoLazyPreloaded) {
  await Promise.all(
    allManifests.flatMap((m) => [
      m.automation?.(),
      ...LAZY.map((key) => {
        const load = m.contributions?.[key];
        return typeof load === 'function' ? (load as () => Promise<unknown>)() : undefined;
      }),
    ]),
  );
  preloaded.__nemoLazyPreloaded = true;
}

setNow();
setPlatform(undefined);
resetUndoJournal();
await resetDb();

afterAll(() => {
  setNow();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

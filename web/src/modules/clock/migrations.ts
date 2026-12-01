import type { ModuleManifest } from '@/core/modules/types';

/** Data migrations, keyed by target version. */
export const migrations: ModuleManifest['migrations'] = {
  // Meeting planner (package 3): places gained `workFrom`/`workTo`. Nothing is written: a stamp here would win LWW over
  // hours another device set before this one synced. The schema's defaults fill every write; reads use `workOf`.
  2: () => Promise.resolve(),
};

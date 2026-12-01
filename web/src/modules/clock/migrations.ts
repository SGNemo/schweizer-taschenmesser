import type { ModuleManifest } from '@/core/modules/types';

/** Data migrations, keyed by target version. */
export const migrations: ModuleManifest['migrations'] = {
  // Meeting planner (package 3): every place gets working hours, 9–17 on its own wall clock.
  2: (ctx) =>
    ctx.forEachRecord('place', (r) => ({
      workFrom: typeof r.workFrom === 'number' ? r.workFrom : 9,
      workTo: typeof r.workTo === 'number' ? r.workTo : 17,
    })),
};

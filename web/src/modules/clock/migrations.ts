import type { ModuleManifest } from '@/core/modules/types';
import { coordsOf } from '@/core/time/cityCoords';

/** Data migrations, keyed by target version. */
export const migrations: ModuleManifest['migrations'] = {
  // 2: "Wetter bei Orten" – places of the city table get their offline position (a renamed place or a zone: none).
  2: (ctx) =>
    ctx.forEachRecord('place', (r) => {
      if (typeof r.lat === 'number' || typeof r.zone !== 'string' || typeof r.label !== 'string')
        return;
      const at = coordsOf(r.zone, r.label);
      return at ? { lat: at[0], lon: at[1] } : undefined;
    }),
};

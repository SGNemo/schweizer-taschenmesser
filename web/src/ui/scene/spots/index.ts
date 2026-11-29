import { camp } from './camp';
import { garden } from './garden';
import { lake } from './lake';
import { party } from './party';
import type { Spot, SpotId, SpotVars } from './types';
import { way } from './way';
import { wire } from './wire';

export type { Spot, SpotColours, SpotCtx, SpotId, SpotRecord, SpotValue, SpotVars } from './types';

/** Every spot of the round (package 1 creates all of them as stubs; each module package fills its own file only). */
export const SPOTS: { readonly [K in SpotId]: Spot<never> } = {
  way,
  lake,
  garden,
  camp,
  party,
  wire,
};

/** The panorama's order, back to front (mockup `panorama`). */
export const SPOT_ORDER: readonly SpotId[] = ['wire', 'way', 'lake', 'camp', 'party', 'garden'];

export const isSpotId = (id: string): id is SpotId => Object.hasOwn(SPOTS, id);

/** The spot for an id, or undefined (an id unknown to the kit: no picture, a warning in development). */
export function spotOf(id: string | undefined): Spot<SpotVars> | undefined {
  if (id === undefined) return undefined;
  if (isSpotId(id)) return SPOTS[id] as unknown as Spot<SpotVars>;
  if (import.meta.env.DEV) console.warn(`[scene] unknown spot "${id}"`);
  return undefined;
}

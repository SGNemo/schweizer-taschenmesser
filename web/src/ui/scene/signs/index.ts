import { arrowBand } from './arrowBand';
import { ring } from './ring';
import { shelf } from './shelf';
import { ticks } from './ticks';
import type { Sign, SignId } from './types';
import { weekBars } from './weekBars';

export type { Sign, SignId, SignValue } from './types';

/** Every sign of the round (package 1 creates all of them as stubs; each package fills its own file only). */
export const SIGNS: { readonly [K in SignId]: Sign } = { weekBars, arrowBand, shelf, ring, ticks };

export const isSignId = (id: string): id is SignId => Object.hasOwn(SIGNS, id);

/** The sign for an id, or undefined (unknown to the kit: the card keeps its mark, a warning in development). */
export function signOf(id: string | undefined): Sign | undefined {
  if (id === undefined) return undefined;
  if (isSignId(id)) return SIGNS[id];
  if (import.meta.env.DEV) console.warn(`[scene] unknown sign "${id}"`);
  return undefined;
}

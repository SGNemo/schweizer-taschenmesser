import { countElements } from './svg';

/** The ceilings of a picture (A11Y §4): elements and bytes of markup for what it shows. */
export interface Ceiling {
  elements: number;
  bytes: number;
}

const KB = 1024;
/** A scene (a spot's crop on a card or a page). */
export const SCENE_CEILING: Ceiling = { elements: 220, bytes: 64 * KB };
/** The panorama "Mein Tag" (the whole landscape, one `<svg>`). */
export const PANORAMA_CEILING: Ceiling = { elements: 300, bytes: 80 * KB };
/** A sign in a card head. */
export const SIGN_CEILING: Ceiling = { elements: 24, bytes: 4 * KB };
/** A sky tile; with aurora. */
export const TILE_CEILING: Ceiling = { elements: 30, bytes: 8 * KB };
export const TILE_AURORA_CEILING: Ceiling = { elements: 44, bytes: 12 * KB };
/** First paint of the overview with pictures against without (4× CPU, both windows). */
export const FIRST_PAINT_FACTOR = 1.25;

/** What a picture costs: its elements and the bytes of its markup (UTF-8). Tests hold it under a `Ceiling`. */
export function pictureCost(svg: string | { inner: string }): Ceiling {
  const markup = typeof svg === 'string' ? svg : svg.inner;
  return { elements: countElements(markup), bytes: new TextEncoder().encode(markup).length };
}

/** True when the cost stays under the ceiling. */
export const withinCeiling = (cost: Ceiling, ceiling: Ceiling): boolean =>
  cost.elements <= ceiling.elements && cost.bytes <= ceiling.bytes;

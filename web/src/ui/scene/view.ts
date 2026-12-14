import type { ViewBox } from './cull';

/** The landscape's size in scene units (the weather's `G.W × G.H`). */
export const LAND = { W: 1600, H: 320 } as const;

/** A picture is at most this high to 1 wide, so the things stay large (00-common "Crop"). */
export const MAX_R = 0.8;

/**
 * The crop of a spot for a picture box `[w, h]` px (mockup `viewFor`): the width is the spot's span, the height
 * follows the box up to 0.8 × the width, the foot is the landscape's foot. A strip lower than the spot's minimum
 * height widens to the left rather than cut the things. Without a box: the 0.8 shape.
 */
export function viewFor(
  spot: { span: readonly [number, number]; minHeight: number },
  box?: readonly [number, number],
): ViewBox {
  let w = spot.span[1] - spot.span[0];
  const r = Math.min(MAX_R, box && box[0] > 0 && box[1] > 0 ? box[1] / box[0] : MAX_R);
  let h = Math.min(LAND.H, w * r);
  if (h < spot.minHeight) {
    h = spot.minHeight;
    w = h / r;
  }
  return [Math.round(spot.span[1] - w), Math.round(LAND.H - h), Math.round(w), Math.round(h)];
}

/** From this shape on (high to 1 wide) a box takes a spot's upright form (pictures round 2, 0-common "Measures"). */
export const UP_R = 1.6;

/** The upright place of a spot (pictures round 2): its right edge in scene units and the fewest units it shows across. */
export interface SpotUp {
  readonly x1: number;
  readonly w: number;
}

/** Whether a box `[w, h]` px takes the upright form of a spot that has one. */
export const isUpright = (up: SpotUp | undefined, box?: readonly [number, number]): boolean =>
  !!up && !!box && box[0] > 0 && box[1] >= UP_R * box[0];

/**
 * The upright crop for a box `[w, h]` px (mockup `upright.js` `viewUp`): the landscape's whole height (scale
 * h / 320), anchored at the spot's right edge `up.x1`, never narrower than `up.w` units – a box taller than that
 * shows more sky above the landscape (the view's top is then above y 0; the sky fills it).
 */
export function viewUp(up: SpotUp, box: readonly [number, number]): ViewBox {
  const k = Math.min(box[1] / LAND.H, box[0] / up.w);
  const vw = box[0] / k;
  const vh = box[1] / k;
  return [Math.round(up.x1 - vw), Math.round(LAND.H - vh), Math.round(vw), Math.round(vh)];
}

/** Where the body (sun, moon) stands on the upright form: across the middle, min(58, 0.17 × height) from the top. */
export const upBodyAt = (view: ViewBox): readonly [number, number] => [
  Math.round(view[0] + view[2] * 0.5),
  view[1] + Math.round(Math.min(58, view[3] * 0.17)),
];

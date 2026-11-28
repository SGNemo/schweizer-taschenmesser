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

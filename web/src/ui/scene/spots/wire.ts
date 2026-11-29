import type { Spot } from './types';

/**
 * Spot `wire` – two poles over the meadow west of the lake (appointments): birds on the wire. A stub of package 1 (no picture yet); package 7 fills it, shape by shape from
 * `docs/design/living-scenes/mockups/world.js`. Span and minimum height are the mockup's `SPOTS.wire`.
 */
export type WireVars = Readonly<Record<never, never>>;

export const wire: Spot<WireVars> = {
  span: [856, 1004],
  minHeight: 88,
  layer: () => '',
};

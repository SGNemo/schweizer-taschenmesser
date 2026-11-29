import type { Spot } from './types';

/**
 * Spot `garden` – the bed in front of the fence (habits): one plant per goal. A stub of package 1 (no picture yet); package 4 fills it, shape by shape from
 * `docs/design/living-scenes/mockups/world.js`. Span and minimum height are the mockup's `SPOTS.garden`.
 */
export type GardenVars = Readonly<Record<never, never>>;

export const garden: Spot<GardenVars> = {
  span: [1470, 1596],
  minHeight: 46,
  layer: () => '',
};

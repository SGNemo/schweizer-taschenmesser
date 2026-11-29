import type { Spot } from './types';

/**
 * Spot `way` – the meadow west of the lake (planner): the day as a way from morning to evening. A stub of package 1 (no picture yet); package 3 fills it, shape by shape from
 * `docs/design/living-scenes/mockups/world.js`. Span and minimum height are the mockup's `SPOTS.way`.
 */
export type WayVars = Readonly<Record<never, never>>;

export const way: Spot<WayVars> = {
  span: [846, 1010],
  minHeight: 40,
  layer: () => '',
};

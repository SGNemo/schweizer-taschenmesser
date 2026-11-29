import type { Spot } from './types';

/**
 * Spot `camp` – the near shore in front of the lake (packing lists): the camp. A stub of package 1 (no picture yet); package 7 fills it, shape by shape from
 * `docs/design/living-scenes/mockups/world.js`. Span and minimum height are the mockup's `SPOTS.camp`.
 */
export type CampVars = Readonly<Record<never, never>>;

export const camp: Spot<CampVars> = {
  span: [1088, 1214],
  minHeight: 44,
  layer: () => '',
};

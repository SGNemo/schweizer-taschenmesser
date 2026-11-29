import type { Spot } from './types';

/**
 * Spot `lake` – the lake below the massif (ToDos): boats on the water, stars over it. A stub of package 1 (no picture yet); package 6 fills it, shape by shape from
 * `docs/design/living-scenes/mockups/world.js`. Span and minimum height are the mockup's `SPOTS.lake`.
 */
export type LakeVars = Readonly<Record<never, never>>;

export const lake: Spot<LakeVars> = {
  span: [1036, 1300],
  minHeight: 44,
  layer: () => '',
};

import type { Spot } from './types';

/**
 * Spot `party` – the fence in front of the cabin (birthdays): lampions on a line. A stub of package 1 (no picture yet); package 7 fills it, shape by shape from
 * `docs/design/living-scenes/mockups/world.js`. Span and minimum height are the mockup's `SPOTS.party`.
 */
export type PartyVars = Readonly<Record<never, never>>;

export const party: Spot<PartyVars> = {
  span: [1436, 1596],
  minHeight: 60,
  layer: () => '',
};

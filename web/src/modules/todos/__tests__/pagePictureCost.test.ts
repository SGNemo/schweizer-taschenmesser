import { describe, expect, it } from 'vitest';
import { isUpright, pictureCost, SCENE_CEILING, spotScene, withinCeiling } from '@/ui/scene';
import { lake } from '@/ui/scene/spots/lake';
import { skyGrid } from '@/ui/scene/testing';

/**
 * Pictures round 2, package 2 (handoff 0 "Every package proves" 5, A11Y §5): the lake on the ToDos page in its three
 * places – above the open detail (the column × 250), the panel beside the list (340 × 250), the strip (120 px, from
 * the phone to a wide page) – is the built wide form, and under the scene ceiling in every sky × state.
 */
const BOXES: (readonly [number, number])[] = [
  [476, 250],
  [340, 250],
  [380, 120],
  [1100, 120],
];

describe('the lake on the ToDos page: form and cost', () => {
  it('every page place is lower than 1.6 : 1, so the box picks the wide form', () => {
    expect(lake.up).toBeDefined();
    for (const box of BOXES) expect(isUpright(lake.up, box), box.join('×')).toBe(false);
    // the card's tall band is upright: the same test would see it
    expect(isUpright(lake.up, [184, 400])).toBe(true);
  });

  it(
    'stays under the scene ceiling in every sky with 0, 1 and 7 boats',
    { timeout: 120_000 },
    () => {
      for (const sky of skyGrid())
        for (const box of BOXES)
          for (const done of [0, 1, 7]) {
            const d = spotScene(sky, 'lake', lake, { done }, box);
            expect(
              withinCeiling(pictureCost(d), SCENE_CEILING),
              `${sky.phase} ${sky.cond} ${sky.theme} ${box.join('×')} ${done}`,
            ).toBe(true);
          }
    },
  );
});

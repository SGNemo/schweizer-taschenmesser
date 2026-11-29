/** Package 8 (living scenes): the sign "Vorräte" – the table row of modules/signs.md as cases. */
import { describe, expect, it } from 'vitest';
import { shelfJars } from '../logic';

const names = {
  fridge: 'Kühlschrank',
  freezer: 'Tiefkühler',
  pantry: 'Vorratsschrank',
  other: 'Sonstiges',
};
const item = (place: string, count: number, minCount?: number) =>
  ({ place, count, ...(minCount === undefined ? {} : { minCount }) }) as never;

describe('shelfJars: the three places with the most items, stocked share in thirds', () => {
  it('orders the boards by item count and fills each in thirds', () => {
    const items = [
      ...[5, 4, 0].map((c) => item('pantry', c)), // 2 of 3 stocked → 2
      item('fridge', 2),
      item('fridge', 1), // 2 of 2 → 3
      item('freezer', 0), // 0 of 1 → 0
      item('other', 0),
    ];
    expect(shelfJars(items, names)).toEqual([2, 3, 0]);
  });
  it('stocked = count ≥ minCount (when set), else at least one', () => {
    expect(
      shelfJars([item('fridge', 2, 2), item('fridge', 1, 2), item('fridge', 0)], names),
    ).toEqual([1, 0, 0]);
  });
  it('ties are ordered by name', () => {
    // Kühlschrank < Sonstiges < Tiefkühler < Vorratsschrank
    const items = ['pantry', 'freezer', 'other', 'fridge'].map((p) => item(p, 1));
    expect(shelfJars([...items, item('freezer', 0)], names)).toEqual([2, 3, 3]);
  });
  it('fewer than three places: the rest are empty boards; nothing at all: an empty shelf', () => {
    expect(shelfJars([item('fridge', 1)], names)).toEqual([3, 0, 0]);
    expect(shelfJars([], names)).toEqual([0, 0, 0]);
  });
  it('rounds to the nearest third', () => {
    const four = (ok: number) => [0, 1, 2, 3].map((i) => item('pantry', i < ok ? 1 : 0));
    expect([0, 1, 2, 3, 4].map((ok) => shelfJars(four(ok), names)[0])).toEqual([0, 1, 2, 2, 3]);
  });
});

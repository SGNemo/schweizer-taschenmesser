import { describe, expect, it } from 'vitest';
import { mergeOps, type SyncRow } from '@/core/sync/ops';
import { itemSchema } from '../schema';

// Planner day room 2a: `planner_item.asThing` is a synced date, field LWW like every other item field.
const KEY = 'routines:r1:2026-11-30';
const op = (field: string, value: unknown, hlc: string) => ({
  collection: 'planner_item',
  id: KEY,
  field,
  hlc,
  value,
});
const A1 = '1764000000000-0000-deviceaa';
const B1 = '1764000000500-0000-devicebb';

describe('asThing converges on two devices', () => {
  it('both chose it on the same day: the same value on both, in any order', () => {
    const ops = [op('asThing', '2026-11-30', A1), op('asThing', '2026-11-30', B1)];
    const ab = mergeOps(undefined, KEY, ops).row as SyncRow;
    const ba = mergeOps(undefined, KEY, [...ops].reverse()).row as SyncRow;
    expect(ab.asThing).toBe('2026-11-30');
    expect(ba.asThing).toBe('2026-11-30');
  });

  it('chosen on different days: the later tap wins on both', () => {
    const ops = [op('asThing', '2026-11-30', A1), op('asThing', '2026-12-01', B1)];
    for (const o of [ops, [...ops].reverse()])
      expect((mergeOps(undefined, KEY, o).row as SyncRow).asThing).toBe('2026-12-01');
  });

  it('another field of the item never takes it along', () => {
    const ops = [op('asThing', '2026-11-30', A1), op('part', 'evening', B1)];
    const row = mergeOps(undefined, KEY, [...ops].reverse()).row as SyncRow;
    expect(row).toMatchObject({ asThing: '2026-11-30', part: 'evening' });
  });

  it('is a date or nothing', () => {
    expect(itemSchema.shape.asThing.safeParse('2026-11-30').success).toBe(true);
    expect(itemSchema.shape.asThing.safeParse(true).success).toBe(false);
  });
});

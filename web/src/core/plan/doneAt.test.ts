import { describe, expect, it } from 'vitest';
import { doneAtOn } from './doneAt';

describe('doneAtOn (the way’s cairn, living scenes package 3)', () => {
  it('keeps a moment of the local day, drops another day’s and nonsense', () => {
    const late = new Date(2026, 10, 9, 23, 59).getTime();
    expect(doneAtOn(late, '2026-11-09')).toBe(late);
    expect(doneAtOn(late, '2026-11-10')).toBeUndefined();
    expect(doneAtOn(undefined, '2026-11-09')).toBeUndefined();
    expect(doneAtOn(Number.NaN, '2026-11-09')).toBeUndefined();
  });
});

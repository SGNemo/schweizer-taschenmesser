/** Package 8 (living scenes): the sign "Wochenlast" – the table row of modules/signs.md as cases. */
import { describe, expect, it } from 'vitest';
import type { BoardDay } from '../board';
import { bandStart } from '../room';
import { weekLoads } from '../weekLoad';

const day = (planned: number, usable: number, extra: Partial<BoardDay> = {}): BoardDay =>
  ({
    date: '2026-11-30',
    isToday: false,
    planned,
    usable,
    off: usable === 0,
    ...extra,
  }) as BoardDay;

describe('weekLoads: load per day = planned / usable, capped at 1', () => {
  it('reads seven days and the index of today', () => {
    const days = [
      day(240, 480), // passed: a stub
      day(480, 480, { isToday: true }),
      day(600, 480), // overrun: a full bar, never more
      day(0, 480), // nothing planned: the stub
      day(0, 0), // a day off: the stub
      day(30, 0, { off: true }), // off with something on it: still the stub
      day(60, 240),
    ];
    expect(weekLoads(days)).toEqual([0, 1, 1, 0, 0, 0, 0.25, 1]);
  });
  it('without today in the week there is no dot (seven loads only)', () => {
    expect(weekLoads(Array.from({ length: 7 }, () => day(60, 480)))).toHaveLength(7);
  });
  it('a passed day is a stub, even when it still holds an open row (never a backlog)', () => {
    // Wednesday: Monday and Tuesday have passed, Monday still holds 4 h left open
    const days = [
      day(240, 480), // passed: a stub
      day(0, 480),
      day(120, 480, { isToday: true }),
      ...Array.from({ length: 4 }, () => day(0, 480)),
    ];
    expect(weekLoads(days)).toEqual([0, 0, 0.25, 0, 0, 0, 0, 2]);
  });
  it('anything but seven days gives null (the card keeps its mark)', () => {
    expect(weekLoads([day(1, 2)])).toBeNull();
  });
  it('the week is the band of the planner page: Monday to Sunday, at the weekend from today', () => {
    expect(bandStart('2026-12-02')).toBe('2026-11-30'); // Wednesday → its Monday
    expect(bandStart('2026-12-05')).toBe('2026-12-05'); // Saturday → today
  });
  it('rule 3: as the week passes, today and the days ahead keep their load and seven slots stay', () => {
    const days = Array.from({ length: 7 }, (_, i) => day(i * 60, 480));
    for (let t = 0; t < 7; t++) {
      const v = weekLoads(days.map((d, i) => ({ ...d, isToday: i === t })))!;
      expect(v).toHaveLength(8);
      for (let i = t; i < 7; i++) expect(v[i]).toBe(Math.min(1, (i * 60) / 480));
    }
  });
});

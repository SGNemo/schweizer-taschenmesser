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
      day(240, 480),
      day(480, 480, { isToday: true }),
      day(600, 480), // overrun: a full bar, never more
      day(0, 480), // nothing planned: the stub
      day(0, 0), // a day off: the stub
      day(30, 0, { off: true }), // off with something on it: still the stub
      day(60, 240),
    ];
    expect(weekLoads(days)).toEqual([0.5, 1, 1, 0, 0, 0, 0.25, 1]);
  });
  it('without today in the week the dot stands at the first day', () => {
    expect(weekLoads(Array.from({ length: 7 }, () => day(0, 480)))!.at(-1)).toBe(0);
  });
  it('anything but seven days gives null (the card keeps its mark)', () => {
    expect(weekLoads([day(1, 2)])).toBeNull();
  });
  it('the week is the band of the planner page: Monday to Sunday, at the weekend from today', () => {
    expect(bandStart('2026-12-02')).toBe('2026-11-30'); // Wednesday → its Monday
    expect(bandStart('2026-12-05')).toBe('2026-12-05'); // Saturday → today
  });
  it('rule 3: only time passing never lowers a load – the same days read the same', () => {
    const days = Array.from({ length: 7 }, (_, i) => day(i * 60, 480, { isToday: i === 3 }));
    const a = weekLoads(days)!;
    const b = weekLoads(days.map((d, i) => ({ ...d, isToday: i === 4 })))!;
    expect(b.slice(0, 7)).toEqual(a.slice(0, 7));
  });
});

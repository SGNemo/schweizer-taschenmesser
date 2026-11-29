// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { addDaysStr } from '@/core/time/dates';
import { BUD, HALF, OPEN } from '@/ui/scene/spots/garden';
import { holdsText } from '@/ui/scene/usePictureVars';
import {
  gardenVars,
  GROWTH_KEY,
  keepGrowth,
  loadGarden,
  readGrowth,
  resetGardenCache,
} from '../picture';
import { entryId, entryRepo, goalRepo, setEntry } from '../repo';
import type { Entry, Goal } from '../schema';

/** Living scenes, package 4: the garden's vars (modules/habits.md "Variables"). */

const DAY = '2026-11-03'; // a Tuesday
type G = Parameters<typeof gardenVars>[0][number];
const goal = (id: string, o: Partial<Goal> = {}): G =>
  ({
    id,
    kind: 'yesno',
    target: 1,
    period: 'day',
    weeklyTimes: 3,
    ...o,
  }) as G;
const entry = (goalId: string, count: number, o: Partial<Entry> = {}) => ({
  goalId,
  date: DAY,
  count,
  ...o,
});
const none = new Map<string, 0 | 1 | 2 | 3>();

describe('gardenVars: datum → vars', () => {
  it("one plant per goal scheduled today, in the list order, with today's state", () => {
    const goals = [
      goal('a'),
      goal('b', { kind: 'count', target: 8 }),
      goal('c'),
      goal('d', { weekdays: [1] }), // Mondays only: not today
      goal('e', { archived: true } as Partial<Goal>),
    ];
    const v = gardenVars(goals, [entry('a', 1), entry('b', 3)], DAY, new Map([['c', 2]]));
    expect(v.plants).toEqual([
      { state: OPEN, growth: 0 },
      { state: HALF, growth: 0 },
      { state: BUD, growth: 2 },
    ]);
    expect(v.allDone).toBe(false);
    expect(v.sign).toEqual([1, 3]);
  });

  it('a rest day is a closed bud; a count over its target an open bloom, never more', () => {
    const v = gardenVars(
      [goal('a'), goal('b', { kind: 'count', target: 2 })],
      [entry('a', 0, { skipped: true }), entry('b', 9)],
      DAY,
      none,
    );
    expect(v.plants.map((p) => p.state)).toEqual([BUD, OPEN]);
    expect(Object.keys(v.plants[1]!).sort()).toEqual(['growth', 'state']);
  });

  it('lights the lantern when every scheduled goal is done', () => {
    const v = gardenVars([goal('a'), goal('b')], [entry('a', 1), entry('b', 1)], DAY, none);
    expect(v.allDone).toBe(true);
    expect(v.sign).toEqual([2, 2]);
  });

  it('a free day is a quiet garden: every active goal as a closed bud', () => {
    const v = gardenVars(
      [goal('a', { weekdays: [1] }), goal('b', { weekdays: [5] })],
      [],
      DAY,
      new Map([['a', 3]]),
    );
    expect(v.plants).toEqual([
      { state: BUD, growth: 3 },
      { state: BUD, growth: 0 },
    ]);
    expect(v.allDone).toBe(false);
  });

  it('no goal: the empty bed', () => {
    expect(gardenVars([], [], DAY, none)).toEqual({ plants: [], allDone: false, sign: [0, 0] });
  });

  it('13+ goals: all go into the vars (the spot draws twelve, the summary names all)', () => {
    const goals = Array.from({ length: 14 }, (_, i) => goal(`g${i}`));
    expect(gardenVars(goals, [], DAY, none).plants).toHaveLength(14);
    expect(gardenVars(goals, [], DAY, none).sign).toEqual([0, 14]);
  });

  it('holds no string (00-common 6)', () => {
    const v = gardenVars([goal('a'), goal('b')], [entry('a', 1)], DAY, none);
    expect(holdsText(v)).toBe(false);
  });
});

describe('growth: the highest step ever seen (rule 3)', () => {
  it('rises with the days touched and never falls', () => {
    const r1 = keepGrowth({}, new Map([['a', 12]]));
    expect(r1.steps.get('a')).toBe(2);
    expect(r1.changed).toBe(true);
    // fewer days later (a day un-ticked or deleted): the stored step holds
    const r2 = keepGrowth({ a: 2 }, new Map([['a', 4]]));
    expect(r2.steps.get('a')).toBe(2);
    expect(r2.changed).toBe(false);
    // a broken store is read as nothing, never as a bigger plant
    expect(
      keepGrowth(
        { a: 99, b: Number.NaN } as never,
        new Map([
          ['a', 0],
          ['b', 0],
        ]),
      ).steps,
    ).toEqual(
      new Map([
        ['a', 3],
        ['b', 0],
      ]),
    );
  });

  it('walks the state space: no plant and no step gets smaller by time, pause or a higher target', () => {
    let stored: Record<string, number> = {};
    let last = 0;
    // a year of ticks with long pauses, a raised target and deleted days
    const touched = [1, 2, 3, 3, 3, 9, 10, 10, 4, 0, 11, 30, 31, 2, 0, 0, 45];
    for (const n of touched) {
      const { steps } = keepGrowth(stored, new Map([['a', n]]));
      const s = steps.get('a')!;
      expect(s).toBeGreaterThanOrEqual(last);
      last = s;
      stored = { a: s };
    }
    expect(last).toBe(3);
  });
});

describe('loadGarden: from the database', () => {
  beforeEach(async () => {
    await db.table('habits_goal').clear();
    await db.table('habits_entry').clear();
    localStorage.removeItem(GROWTH_KEY);
    resetGardenCache();
  });

  const create = (name: string, order: number, o: Partial<Goal> = {}) =>
    goalRepo.create({ name, kind: 'yesno', target: 1, period: 'day', weeklyTimes: 3, order, ...o });

  it('counts the days touched per goal, keeps the step on the device, and a deleted day keeps it', async () => {
    const a = await create('Lesen', 0);
    const b = await create('Dehnen', 1);
    for (let i = 1; i <= 10; i++) await setEntry(a.id, addDaysStr(DAY, -i), { count: 1 });
    await setEntry(b.id, addDaysStr(DAY, -1), { count: 0, skipped: true });
    const v = await loadGarden(DAY);
    expect(v.plants).toEqual([
      { state: BUD, growth: 2 },
      { state: BUD, growth: 0 },
    ]);
    expect(readGrowth()[a.id]).toBe(2);
    // delete nine days and come back the next day: the plant keeps its step
    for (let i = 1; i <= 9; i++) await entryRepo.remove(entryId(a.id, addDaysStr(DAY, -i)));
    expect((await loadGarden(addDaysStr(DAY, 1))).plants[0]!.growth).toBe(2);
  });

  it("today's tick opens the bloom at once and counts as a day", async () => {
    const a = await create('Lesen', 0);
    for (let i = 1; i <= 2; i++) await setEntry(a.id, addDaysStr(DAY, -i), { count: 1 });
    expect((await loadGarden(DAY)).plants[0]).toEqual({ state: BUD, growth: 0 });
    await setEntry(a.id, DAY, { count: 1 });
    const v = await loadGarden(DAY);
    expect(v.plants[0]).toEqual({ state: OPEN, growth: 1 });
    expect(v.allDone).toBe(true);
  });

  it('an archived goal that returns brings its history', async () => {
    const a = await create('Lesen', 0, { archived: true } as Partial<Goal>);
    for (let i = 1; i <= 31; i++) await setEntry(a.id, addDaysStr(DAY, -i), { count: 1 });
    expect((await loadGarden(DAY)).plants).toEqual([]);
    await goalRepo.update(a.id, { archived: undefined });
    expect((await loadGarden(DAY)).plants[0]!.growth).toBe(3);
  });
});

/**
 * Planner day room 5 („Tag abschließen“): the pure parts – what is „das Offene“ the sheet may spread or take off, what
 * stays and is named, when the room offers the sheet, the stored closed day and „Geschafft“ on today only.
 */
import { describe, expect, it } from 'vitest';
import type { PlanDoneEntry, PlannableEntry } from '@/core/modules/contributions';
import { withDone, type BoardDay, type BoardRow } from '../board';
import { closedToday, closeLoose, closeOffered, closeStays } from '../close';

const TODAY = '2026-11-09';
const TOMORROW = '2026-11-10';

const entry = (id: string, over: Partial<PlannableEntry> = {}): PlannableEntry =>
  ({ id, moduleId: 'todos', title: id, kind: 'task', ...over }) as PlannableEntry;

const row = (id: string, over: Partial<BoardRow> = {}): BoardRow => ({
  unitId: `todos:${id}#0`,
  itemKey: `todos:${id}`,
  title: id,
  minutes: 30,
  k: 0,
  of: 1,
  reason: 'new' as BoardRow['reason'],
  approx: false,
  pinned: false,
  entry: entry(id),
  ...over,
});

const ROWS: BoardRow[] = [
  row('loose'),
  row('fixed', { fixed: { from: '18:00', to: '19:00' } }),
  row('locked', { pinned: true }),
  row('split', { unitId: 'todos:split#0', of: 2, k: 0 }),
  row('split', { unitId: 'todos:split#1', of: 2, k: 1 }),
  row('derived', { derived: true }),
  row('habit', { entry: entry('habit', { kind: 'habit', moduleId: 'habits' }) }),
  row('loose2'),
];

const done = (key: string): PlanDoneEntry => ({
  moduleId: 'todos',
  itemKey: `todos:${key}`,
  title: key,
  reopen: true,
});

describe('closeLoose', () => {
  it('only whole, unlocked, not fixed, not derived rows of things not bound to the day', () => {
    expect(closeLoose({ rows: ROWS }).map((r) => r.itemKey)).toEqual([
      'todos:loose',
      'todos:loose2',
    ]);
  });

  it('a row without its source entry is not loose (nothing to hand over)', () => {
    expect(closeLoose({ rows: [row('gone', { entry: undefined })] })).toEqual([]);
  });

  it('an empty day has nothing loose', () => {
    expect(closeLoose({ rows: [] })).toEqual([]);
  });
});

describe('closeStays', () => {
  it('names locked, split (once) and derived rows and the habit, never a fixed block or a loose row', () => {
    expect(closeStays({ rows: ROWS }).map((r) => r.itemKey)).toEqual([
      'todos:locked',
      'todos:split',
      'todos:derived',
      'todos:habit',
    ]);
  });

  it('a split thing in three parts is named once', () => {
    const parts = [0, 1, 2].map((k) => row('big', { unitId: `todos:big#${k}`, k, of: 3 }));
    expect(closeStays({ rows: parts })).toHaveLength(1);
  });

  it('only fixed blocks: nothing stays to be named', () => {
    expect(closeStays({ rows: [ROWS[1]!] })).toEqual([]);
  });
});

describe('closeOffered', () => {
  const day = (over: Partial<Pick<BoardDay, 'rows' | 'routines' | 'done' | 'routinesDone'>>) => ({
    rows: [],
    routines: [],
    ...over,
  });
  const base = {
    isToday: true,
    closed: false,
    setting: undefined as boolean | undefined,
    dayEndNear: false,
    day: day({ rows: [row('a')] }),
  };

  it('the day end near on today: offered (setting unset or on)', () => {
    expect(closeOffered({ ...base, dayEndNear: true })).toBe(true);
    expect(closeOffered({ ...base, dayEndNear: true, setting: true })).toBe(true);
  });

  it('never on another day than today', () => {
    expect(closeOffered({ ...base, isToday: false, dayEndNear: true })).toBe(false);
    expect(
      closeOffered({ ...base, isToday: false, day: day({ done: [done('x')] }), dayEndNear: true }),
    ).toBe(false);
  });

  it('never once closed', () => {
    expect(closeOffered({ ...base, closed: true, dayEndNear: true })).toBe(false);
  });

  it('setting false: never, not even at the day end or with all done', () => {
    expect(closeOffered({ ...base, setting: false, dayEndNear: true })).toBe(false);
    expect(closeOffered({ ...base, setting: false, day: day({ done: [done('x')] }) })).toBe(false);
  });

  it('nothing open any more and something done: offered before the day end', () => {
    expect(closeOffered({ ...base, day: day({ done: [done('x')] }) })).toBe(true);
    // A routine turn ticked counts as done too.
    expect(closeOffered({ ...base, day: day({ routinesDone: 1 }) })).toBe(true);
  });

  it('something still open (a row or an open routine) and the day end far: not offered', () => {
    expect(closeOffered({ ...base, day: day({ rows: [row('a')], done: [done('x')] }) })).toBe(
      false,
    );
    expect(closeOffered({ ...base, day: day({ routines: [row('r')], done: [done('x')] }) })).toBe(
      false,
    );
  });

  it('an empty day with nothing done: not offered', () => {
    expect(closeOffered({ ...base, day: day({}) })).toBe(false);
    expect(closeOffered({ ...base, day: day({ done: [], routinesDone: 0 }) })).toBe(false);
  });
});

describe('closedToday', () => {
  it('true only for today’s date; stale, foreign or missing values are not closed', () => {
    expect(closedToday(TODAY, TODAY)).toBe(true);
    expect(closedToday('2026-11-08', TODAY)).toBe(false);
    expect(closedToday(TOMORROW, TODAY)).toBe(false);
    expect(closedToday(undefined, TODAY)).toBe(false);
    expect(closedToday(null, TODAY)).toBe(false);
    expect(closedToday(true, TODAY)).toBe(false);
    expect(closedToday({ day: TODAY }, TODAY)).toBe(false);
  });
});

describe('withDone', () => {
  const days = [
    { date: TODAY, done: undefined as PlanDoneEntry[] | undefined },
    { date: TOMORROW, done: undefined as PlanDoneEntry[] | undefined },
  ];

  it('puts the list on today only, as a copy; other days keep their object', () => {
    const list = [done('a'), done('b')];
    const out = withDone(days, TODAY, list);
    expect(out[0]!.done).toEqual(list);
    expect(out[0]!.done).not.toBe(list);
    expect(out[1]).toBe(days[1]);
    expect(out[1]!.done).toBeUndefined();
    // The input is untouched.
    expect(days[0]!.done).toBeUndefined();
  });

  it('nothing done (empty or missing): the days unchanged, no done list anywhere', () => {
    for (const none of [[], undefined]) {
      const out = withDone(days, TODAY, none);
      expect(out).toEqual(days);
      expect(out.every((d) => d.done === undefined)).toBe(true);
    }
  });

  it('a board that does not hold today gets no done list', () => {
    const out = withDone(days, '2026-11-05', [done('a')]);
    expect(out.every((d) => d.done === undefined)).toBe(true);
  });
});

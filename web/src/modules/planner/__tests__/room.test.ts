import { describe, expect, it } from 'vitest';
import type { BoardRow } from '../board';
import {
  bandStart,
  HINT_RANK,
  lastRoom,
  levelOf,
  modeOf,
  overviewSearch,
  pickHint,
  popsToDay,
  popsToWeek,
  rememberRoom,
  roomParts,
  weekOf,
} from '../room';

const MON = '2026-12-07'; // Monday
const WED = '2026-12-09';
const SAT = '2026-12-12';

const mode = (search: string, today = WED, openWith?: 'day' | 'week', returnTo?: string) =>
  modeOf(new URLSearchParams(search), today, openWith, returnTo);

describe('modeOf – the table of hand-off 01a „URL“', () => {
  it.each([
    // URL, today, setting → mode
    ['', WED, undefined, { kind: 'redirect', search: `?day=${WED}` }],
    // Package 5: `close` belongs to today's room, also for an address of yesterday or of another day.
    ['?close=1', WED, 'week', { kind: 'redirect', search: `?day=${WED}&close=1` }],
    [
      '?day=2026-12-15&close=1',
      WED,
      undefined,
      { kind: 'redirect', search: `?day=${WED}&close=1` },
    ],
    [`?day=${WED}&close=1`, WED, undefined, { kind: 'room', date: WED }],
    ['', WED, 'day', { kind: 'redirect', search: `?day=${WED}` }],
    ['', WED, 'week', { kind: 'redirect', search: `?week=${MON}` }],
    ['', SAT, 'week', { kind: 'redirect', search: `?week=${SAT}` }],
    [`?day=${WED}`, WED, undefined, { kind: 'room', date: WED }],
    ['?day=2026-12-15', WED, 'week', { kind: 'room', date: '2026-12-15' }],
    // A passed day of the band's week: the overview with that day below the band.
    ['?day=2026-12-08', WED, undefined, { kind: 'redirect', search: `?week=${MON}&at=2026-12-08` }],
    // Before the band's week: „Noch offen“.
    ['?day=2026-12-04', WED, undefined, { kind: 'redirect', search: `?week=${MON}&tab=open` }],
    // On the weekend the band starts today: Friday is before it.
    ['?day=2026-12-11', SAT, undefined, { kind: 'redirect', search: `?week=${SAT}&tab=open` }],
    // An invalid date is today.
    ['?day=morgen', WED, undefined, { kind: 'redirect', search: `?day=${WED}` }],
    ['?day=2026-02-30', WED, undefined, { kind: 'redirect', search: `?day=${WED}` }],
    [`?week=${MON}`, WED, undefined, { kind: 'overview', week: MON, span4: false }],
    [
      `?week=${MON}&span=4&at=2026-12-20`,
      WED,
      undefined,
      { kind: 'overview', week: MON, span4: true, at: '2026-12-20' },
    ],
    // A later week is lined up from the band's start; a passed one is this week.
    ['?week=2026-12-16', WED, undefined, { kind: 'overview', week: '2026-12-14', span4: false }],
    ['?week=2026-11-30', WED, undefined, { kind: 'overview', week: MON, span4: false }],
    // `item` with day or week stays for the mode to reveal; alone it is this week's overview.
    [`?day=${WED}&item=todos:a`, WED, undefined, { kind: 'room', date: WED }],
    ['?item=todos:a', WED, undefined, { kind: 'redirect', search: `?week=${MON}&item=todos%3Aa` }],
    ['?item=todos:a', WED, 'day', { kind: 'redirect', search: `?week=${MON}&item=todos%3Aa` }],
    // Quick add: today's room with the field open.
    ['?new=1', WED, undefined, { kind: 'redirect', search: `?day=${WED}&new=1` }],
    ['?new=1', WED, 'week', { kind: 'redirect', search: `?day=${WED}&new=1` }],
    // The overview's words: without a day this week; with a day that day's week.
    ['?tab=open', WED, undefined, { kind: 'redirect', search: `?week=${MON}&tab=open` }],
    ['?check=1', WED, undefined, { kind: 'redirect', search: `?week=${MON}&check=1` }],
    ['?rest=1', WED, undefined, { kind: 'redirect', search: `?week=${MON}&rest=1` }],
    ['?start=1', WED, undefined, { kind: 'redirect', search: `?week=${MON}&start=1` }],
    ['?topic=t1', WED, undefined, { kind: 'redirect', search: `?week=${MON}&topic=t1` }],
    [
      '?day=2026-12-16&tab=open&item=todos:a',
      WED,
      undefined,
      { kind: 'redirect', search: '?week=2026-12-14&at=2026-12-16&tab=open&item=todos%3Aa' },
    ],
  ] as const)('%s (today %s, setting %s)', (search, today, openWith, want) => {
    expect(mode(search, today, openWith)).toEqual(want);
  });

  it('no redirect lands on a redirect again', () => {
    for (const search of [
      '',
      '?day=2026-12-08',
      '?day=2026-12-01',
      '?item=x',
      '?new=1',
      '?tab=open',
      '?day=2026-12-20&check=1',
      '?day=x',
    ]) {
      const first = mode(search);
      expect(first.kind).toBe('redirect');
      if (first.kind === 'redirect') expect(mode(first.search).kind).not.toBe('redirect');
    }
  });

  it('bare /planner returns to the room shown last today in this run; a new day or a past date is today', () => {
    expect(mode('', WED, undefined, '2026-12-11')).toEqual({
      kind: 'redirect',
      search: '?day=2026-12-11',
    });
    expect(mode('', WED, undefined, '2026-12-08')).toEqual({
      kind: 'redirect',
      search: `?day=${WED}`,
    });
    // Quick add and the setting „Woche“ keep their own place.
    expect(mode('?new=1', WED, undefined, '2026-12-11')).toEqual({
      kind: 'redirect',
      search: `?day=${WED}&new=1`,
    });
    expect(mode('', WED, 'week', '2026-12-11')).toEqual({
      kind: 'redirect',
      search: `?week=${MON}`,
    });
    rememberRoom('2026-12-11', WED);
    expect(lastRoom(WED)).toBe('2026-12-11');
    expect(lastRoom('2026-12-10')).toBeUndefined();
    rememberRoom(WED, '');
  });

  it('„4 Wochen“ from a room: the overview of that day with span=4 (order week, span, at)', () => {
    expect(overviewSearch('2026-12-16', WED, true)).toBe('?week=2026-12-14&span=4&at=2026-12-16');
    expect(mode(overviewSearch('2026-12-16', WED, true))).toEqual({
      kind: 'overview',
      week: '2026-12-14',
      span4: true,
      at: '2026-12-16',
    });
  });

  it('„Woche“ keeps the week of the day', () => {
    expect(overviewSearch('2026-12-16', WED)).toBe('?week=2026-12-14&at=2026-12-16');
    expect(mode(overviewSearch('2026-12-16', WED))).toEqual({
      kind: 'overview',
      week: '2026-12-14',
      span4: false,
      at: '2026-12-16',
    });
    expect(bandStart(SAT)).toBe(SAT);
    expect(weekOf('2026-12-19', SAT)).toBe('2026-12-19');
  });
});

const row = (n: number, fixed?: { from: string; to: string }): BoardRow =>
  ({
    unitId: `todos:${n}#0`,
    itemKey: `todos:${n}`,
    title: `T${n}`,
    ...(fixed ? { fixed } : {}),
  }) as unknown as BoardRow;

describe('roomParts', () => {
  it('the next step is the first open row that is no fixed block; fixed blocks in time order', () => {
    const p = roomParts({
      isToday: true,
      blockers: [],
      rows: [
        row(1, { from: '18:00', to: '19:00' }),
        row(2),
        row(3),
        row(4, { from: '08:00', to: '09:00' }),
      ],
    });
    expect(p.next?.itemKey).toBe('todos:2');
    expect(p.later.map((r) => r.itemKey)).toEqual(['todos:3']);
    expect(p.fixed.map((r) => r.itemKey)).toEqual(['todos:4', 'todos:1']);
    expect(p.empty).toBeUndefined();
  });

  it('empty states R10, R10b, R10c', () => {
    expect(roomParts({ isToday: true, blockers: [], rows: [] }).empty).toBe('today');
    expect(
      roomParts({ isToday: true, blockers: [], rows: [row(1, { from: '8:00', to: '9:00' })] })
        .empty,
    ).toBe('onlyFixed');
    expect(roomParts({ isToday: false, blockers: [], rows: [] }).empty).toBe('later');
  });
});

describe('pickHint', () => {
  it('one hint at most, by rank', () => {
    expect(
      pickHint([
        { rank: HINT_RANK.trainings, id: 'trainings', value: 1 },
        undefined,
        { rank: HINT_RANK.overload, id: 'overload', value: 2 },
        false,
      ])?.id,
    ).toBe('overload');
    expect(pickHint([undefined, false])).toBeUndefined();
  });
});

describe('level state of the two planner levels', () => {
  const up = { plannerUp: 'overview', day: '2026-12-07' };
  const down = { plannerUp: 'room', day: '2026-12-07' };

  it('levelOf reads only a complete level state', () => {
    expect(levelOf(up)).toEqual(up);
    expect(levelOf({ ...down, extra: 1 })).toEqual(down);
    for (const bad of [
      undefined,
      null,
      'x',
      3,
      {},
      { stepsFresh: true },
      { passFrom: 'a' },
      { plannerUp: 'room' },
      { plannerUp: 'x', day: '2026-12-07' },
      { plannerUp: 'room', day: 5 },
    ])
      expect(levelOf(bad)).toBeUndefined();
  });

  it('levelOf keeps span4 and drops anything else', () => {
    const grid = { ...up, span4: true };
    expect(levelOf(grid)).toEqual(grid);
    expect(levelOf({ ...up, span4: false })).toEqual(up);
    expect(levelOf({ ...up, span4: 'yes' })).toEqual(up);
  });

  it('popsToWeek with span4: only when the form (week / 4 weeks) matches', () => {
    const grid = { ...up, span4: true };
    expect(popsToWeek(grid, '2026-12-07', true)).toBe(true);
    expect(popsToWeek(grid, '2026-12-07')).toBe(false);
    expect(popsToWeek(up, '2026-12-07', true)).toBe(false);
    expect(popsToWeek(up, '2026-12-07', false)).toBe(true);
    expect(popsToWeek(grid, '2026-12-08', true)).toBe(false);
  });

  it('popsToWeek: only for a room opened from the overview for exactly this date', () => {
    expect(popsToWeek(up, '2026-12-07')).toBe(true);
    expect(popsToWeek(up, '2026-12-08')).toBe(false);
    expect(popsToWeek(down, '2026-12-07')).toBe(false);
    expect(popsToWeek({ stepsFresh: true }, '2026-12-07')).toBe(false);
    expect(popsToWeek(undefined, '2026-12-07')).toBe(false);
  });

  it('popsToDay: only for an overview opened from that day, and no row asked for', () => {
    expect(popsToDay(down, '2026-12-07')).toBe(true);
    expect(popsToDay(down, '2026-12-08')).toBe(false);
    expect(popsToDay(down, '2026-12-07', 'todos:1')).toBe(false);
    expect(popsToDay(up, '2026-12-07')).toBe(false);
    expect(popsToDay({ passFrom: 'a' }, '2026-12-07')).toBe(false);
    expect(popsToDay(null, '2026-12-07')).toBe(false);
  });
});

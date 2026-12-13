import { describe, expect, it } from 'vitest';
import type { CalendarItem } from '@/core/modules/types';
import { calendarBlockers, capacity } from './capacity';
import { plan } from './engine';
import s1 from './__fixtures__/s1.json';
import s2 from './__fixtures__/s2.json';
import s3 from './__fixtures__/s3.json';
import s4 from './__fixtures__/s4.json';
import s5 from './__fixtures__/s5.json';
import s6 from './__fixtures__/s6.json';
import type { PlanDay, PlanInput, PlanItem, PlanResult } from './types';
import { toUnits } from './units';

/** One scenario as the prototype wrote it (`__fixtures__/*.json`). */
interface Fixture {
  title: string;
  input: unknown;
  expected: {
    assignments: (string | number)[][];
    reasons: Record<string, string>;
    unplaced: { id: string; reason: string }[];
    diff: {
      added: number;
      moved: number;
      removed: number;
      unchanged: number;
      movedReasons: { id: string; from: string; to: string; reason: string; by: string[] }[];
      removedReasons: { id: string; from: string; reason: string; by: string[] }[];
    };
    free: Record<string, number>;
    overflowMin: number;
    demandMin: number;
    usableMin: number;
    /** Package 5 (`windows.ts`): unit → [from, to]; every other unit keeps no time. */
    times?: Record<string, string[]>;
  };
}
const FIXTURES: [string, Fixture][] = [
  ['s1', s1 as Fixture],
  ['s2', s2 as Fixture],
  ['s3', s3 as Fixture],
  ['s4', s4 as Fixture],
  ['s5', s5 as Fixture],
  ['s6', s6 as Fixture],
];
const input = (f: Fixture): PlanInput => f.input as PlanInput;
/** The shape the fixpoint and the fixtures compare: (unit, date, minutes, order), sorted. */
const shape = (r: PlanResult) =>
  r.assignments.map((a) => [a.id, a.date, a.minutes, a.order] as const).sort();

const MON = '2026-11-09';
const week = (avail = [240, 240, 240, 240, 240, 120, 0]): PlanDay[] =>
  avail.map((availableMin, i) => ({
    date: `2026-11-${String(9 + i).padStart(2, '0')}`,
    availableMin,
    blockers: [],
  }));
const item = (key: string, over: Partial<PlanItem> = {}): PlanItem => ({
  key: `todos:${key}`,
  priority: 1,
  createdAt: 1,
  ...over,
});
const H = { horizonDays: 7 };

describe('fixtures from the prototype (engine-proto.mjs, horizon 7 days)', () => {
  it.each(FIXTURES)('%s places the same (unit, day, minutes, order)', (_name, f) => {
    const r = plan(input(f));
    expect(shape(r)).toEqual(f.expected.assignments);
    expect(Object.fromEntries(r.assignments.map((a) => [a.id, a.reason]))).toEqual(
      f.expected.reasons,
    );
    expect(r.unplaced.map((u) => ({ id: u.id, reason: u.reason }))).toEqual(f.expected.unplaced);
    expect(r.diff.added).toHaveLength(f.expected.diff.added);
    expect(r.diff.unchanged).toBe(f.expected.diff.unchanged);
    expect(r.diff.moved.map((m) => ({ ...m, by: m.by ?? [] }))).toEqual(
      f.expected.diff.movedReasons,
    );
    expect(r.diff.removed.map((m) => ({ ...m, by: m.by ?? [] }))).toEqual(
      f.expected.diff.removedReasons,
    );
    expect(Object.fromEntries(Object.entries(r.load).map(([d, l]) => [d, l.free]))).toEqual(
      f.expected.free,
    );
    expect(r.overflowMin).toBe(f.expected.overflowMin);
    expect(r.demandMin).toBe(f.expected.demandMin);
    expect(r.usableMin).toBe(f.expected.usableMin);
    const times = Object.fromEntries(
      r.assignments.filter((a) => a.from).map((a) => [a.id, [a.from, a.to]]),
    );
    expect(times).toEqual(f.expected.times ?? {});
  });

  it('S6: windows give times only – minutes, days and order stay those of S1', () => {
    const strip = (r: PlanResult) => ({ ...r, assignments: shape(r) });
    expect(strip(plan(input(s6)))).toEqual(strip(plan(input(s1))));
    const mon = plan(input(s6)).assignments.find((a) => a.id === 'todos:b#0');
    // The last session of Monday does not fit before 12:00: it stays on Monday, without a time.
    expect(mon).toMatchObject({ date: MON, minutes: 10 });
    expect(mon?.from).toBeUndefined();
  });

  it('S1: Monday has 47 minutes free, Friday stays free, the bike waits for Saturday', () => {
    const r = plan(input(s1));
    expect(r.load[MON]!.free).toBe(47);
    expect(r.load['2026-11-13']!.planned).toBe(0);
    expect(r.assignments.find((a) => a.itemKey === 'todos:h')?.date).toBe('2026-11-14');
    expect(r.overflowMin).toBe(0);
  });

  it('S3: the free Thursday pulls the deadline work onto Wednesday and the overload is a number', () => {
    const r = plan(input(s3));
    expect(r.assignments.filter((a) => a.itemKey === 'todos:a').map((a) => a.date)).toEqual([
      '2026-11-11',
      '2026-11-11',
    ]);
    expect(r.overflowMin).toBe(160);
    expect(r.unplaced.map((u) => u.id).sort()).toEqual(['todos:d#0', 'todos:d#1', 'todos:f#0']);
  });

  it('S4: a hard due beyond the horizon is not pressure inside it', () => {
    const r = plan(input(s4));
    const k = r.assignments.find((a) => a.itemKey === 'todos:k');
    expect(k?.reason).toBe('new');
    expect(k?.date).toBe('2026-11-10');
  });

  it('S5: a done item frees room and nothing is pulled forward', () => {
    const r = plan(input(s5));
    expect(r.diff.moved).toHaveLength(0);
    expect(r.diff.removed).toEqual([{ id: 'todos:c#0', from: MON, reason: 'done' }]);
    expect(r.load[MON]!.free).toBe(92);
  });
});

describe('determinism and fixpoint', () => {
  it.each(FIXTURES)('%s: the same input gives the same output twice', (_name, f) => {
    expect(plan(input(f))).toEqual(plan(input(f)));
  });

  it.each(FIXTURES)(
    '%s: plan(x, prev = plan(x)) has the same (unit, day, minutes, order)',
    (_name, f) => {
      const x = input(f);
      const first = plan(x);
      const again = plan({ ...x, prev: first.assignments });
      expect(shape(again)).toEqual(shape(first));
      expect(again.diff.moved).toHaveLength(0);
      expect(again.diff.added).toHaveLength(0);
      // A unit that keeps its day keeps its reason („Warum hier?“ does not flicker).
      expect(again.assignments.map((a) => [a.id, a.reason]).sort()).toEqual(
        first.assignments.map((a) => [a.id, a.reason]).sort(),
      );
    },
  );

  it('the Monday story: Steuer arrives on a planned Monday, then the plan is a fixpoint', () => {
    const x = input(s1);
    const monday0 = plan({ ...x, items: x.items.filter((i) => i.key !== 'todos:a') });
    const withSteuer = plan({ ...x, prev: monday0.assignments });
    const again = plan({ ...x, prev: withSteuer.assignments });
    expect(shape(again)).toEqual(shape(withSteuer));
    expect(again.diff.moved).toHaveLength(0);
  });
});

describe('stability (rule 6)', () => {
  it('a kept unit never loses its day to a carried one of the same priority', () => {
    const days = week([60, 60, 60, 60, 60, 0, 0]);
    const items = [
      item('kept', { durationMin: 40, priority: 2, createdAt: 2 }),
      item('carried', { durationMin: 40, priority: 2, createdAt: 1 }),
    ];
    // Yesterday: "carried" was planned for Monday, "kept" for Tuesday. Today is Tuesday.
    const prev = [
      { id: 'todos:carried#0', date: MON, reason: 'new' as const },
      { id: 'todos:kept#0', date: '2026-11-10', reason: 'new' as const },
    ];
    const r = plan({ today: '2026-11-10', days, items, prev, settings: H });
    expect(r.assignments.find((a) => a.itemKey === 'todos:kept')?.date).toBe('2026-11-10');
    expect(r.assignments.find((a) => a.itemKey === 'todos:kept')?.reason).toBe('new');
    expect(r.assignments.find((a) => a.itemKey === 'todos:carried')?.date).toBe('2026-11-11');
    expect(r.diff.moved).toEqual([
      { id: 'todos:carried#0', from: MON, to: '2026-11-11', reason: 'carried' },
    ]);
  });

  it('a new item of the same priority never displaces a planned one', () => {
    const days = week([60, 60, 60, 60, 60, 0, 0]);
    const old = item('old', { durationMin: 40, priority: 2, createdAt: 5 });
    const first = plan({ today: MON, days, items: [old], settings: H });
    const r = plan({
      today: MON,
      days,
      items: [old, item('new', { durationMin: 40, priority: 2, createdAt: 1 })],
      prev: first.assignments,
      settings: H,
    });
    expect(r.assignments.find((a) => a.itemKey === 'todos:old')?.date).toBe(MON);
    expect(r.assignments.find((a) => a.itemKey === 'todos:new')?.date).toBe('2026-11-10');
    expect(r.diff.moved).toHaveLength(0);
  });

  it('a higher priority takes the room and the diff names it, never a session of the same item', () => {
    const days = week([60, 60, 0, 0, 0, 0, 0]);
    const low = item('low', { durationMin: 40, priority: 1, createdAt: 5 });
    const first = plan({ today: MON, days, items: [low], settings: H });
    const r = plan({
      today: MON,
      days,
      items: [low, item('high', { durationMin: 40, priority: 3, createdAt: 9 })],
      prev: first.assignments,
      settings: H,
    });
    expect(r.diff.moved).toEqual([
      { id: 'todos:low#0', from: MON, to: '2026-11-10', reason: 'bumped', by: ['todos:high#0'] },
    ]);
    for (const m of r.diff.moved) expect(m.by).not.toContain(m.id);
  });

  it('a drop-out names its cause too; a later session names its part', () => {
    const r = plan(input(s2));
    const keller2 = r.diff.removed.find((x) => x.id === 'todos:d#1');
    expect(keller2).toMatchObject({ reason: 'after-part', by: ['todos:d#0'] });
    const steuer2 = r.diff.moved.find((x) => x.id === 'todos:a#1');
    expect(steuer2).toMatchObject({ reason: 'after-part', by: ['todos:a#0'] });
    // „Platz nahmen …“ never names a session of the same item; only „folgt auf Teil 1“ points at one.
    for (const m of [...r.diff.moved, ...r.diff.removed].filter((x) => x.reason === 'bumped'))
      for (const by of m.by ?? []) expect(by.split('#')[0]).not.toBe(m.id.split('#')[0]);
  });
});

describe('deadline (rule 4)', () => {
  it('a hard due inside the horizon is met when the capacity allows, even against priority', () => {
    const days = week([60, 60, 60, 60, 60, 0, 0]);
    const items = [
      item('big', { durationMin: 45, priority: 3, createdAt: 1 }),
      item('due', { durationMin: 45, priority: 0, due: { date: MON, hard: true }, createdAt: 2 }),
    ];
    const r = plan({ today: MON, days, items, settings: H });
    expect(r.assignments.find((a) => a.itemKey === 'todos:due')).toMatchObject({
      date: MON,
      reason: 'deadline',
    });
    expect(r.assignments.find((a) => a.itemKey === 'todos:big')?.date).toBe('2026-11-10');
  });

  // QA 8 H2: a ToDo's date is soft – it used to be a tie-break only, so a thing due Monday could slip to Tuesday.
  it('a soft due presses like a hard one: the thing lands on or before its date', () => {
    const days = week([60, 60, 60, 60, 60, 0, 0]);
    const items = [
      item('big', { durationMin: 45, priority: 3, createdAt: 1 }),
      item('soft', { durationMin: 45, priority: 0, due: { date: MON, hard: false }, createdAt: 2 }),
    ];
    const r = plan({ today: MON, days, items, settings: H });
    expect(r.assignments.find((a) => a.itemKey === 'todos:soft')).toMatchObject({
      date: MON,
      reason: 'deadline',
    });
    expect(r.assignments.find((a) => a.itemKey === 'todos:big')?.date).toBe('2026-11-10');
  });

  it('a deadline is never passed silently: every unit after its due is late and listed', () => {
    // Many things with deadlines this week and little time: whatever lands, nothing lands after its due unmarked.
    const days = week([60, 30, 0, 90, 60, 120, 0]);
    const items = Array.from({ length: 9 }, (_, i) =>
      item(`t${i}`, {
        durationMin: 20 + 10 * (i % 4),
        priority: (i % 4) as 0 | 1 | 2 | 3,
        due: { date: `2026-11-${String(9 + (i % 6)).padStart(2, '0')}`, hard: i % 2 === 0 },
        createdAt: i,
      }),
    );
    const r = plan({ today: MON, days, items, settings: H });
    const dueOf = new Map(items.map((i) => [i.key, i.due!.date]));
    for (const a of r.assignments) {
      const due = dueOf.get(a.itemKey)!;
      if (a.date <= due) continue;
      expect(a.late).toBe(true);
      expect(r.unplaced).toContainEqual(
        expect.objectContaining({ id: a.id, reason: 'after-hard-due', date: a.date, due }),
      );
    }
    // And one that fits before its due is never laid after it.
    const roomy = plan({
      today: MON,
      days: week([240, 240, 240, 240, 240, 0, 0]),
      items: [
        ...Array.from({ length: 6 }, (_, i) =>
          item(`p${i}`, { durationMin: 60, priority: 3, createdAt: i }),
        ),
        item('soft', {
          durationMin: 30,
          priority: 0,
          due: { date: '2026-11-10', hard: false },
          createdAt: 9,
        }),
      ],
      settings: H,
    });
    expect(roomy.assignments.find((a) => a.itemKey === 'todos:soft')!.date <= '2026-11-10').toBe(
      true,
    );
  });

  it('only a hard due may eat the buffer: a soft one that fits only there lands after, marked', () => {
    const days = week([60, 240, 240, 240, 240, 0, 0]);
    const of = (hard: boolean) =>
      plan({
        today: MON,
        days,
        items: [item('x', { durationMin: 58, due: { date: MON, hard } })],
        settings: H,
      });
    expect(of(true).assignments[0]).toMatchObject({ date: MON, reason: 'deadline-buffer' });
    expect(of(false).assignments[0]).toMatchObject({ date: '2026-11-10', late: true });
  });

  it("a soft due that has passed is today's matter: laid on today, marked late", () => {
    const days = week();
    const items = [item('over', { durationMin: 30, due: { date: '2026-11-06', hard: false } })];
    const r = plan({ today: MON, days, items, settings: H });
    expect(r.assignments[0]).toMatchObject({ date: MON, reason: 'deadline', late: true });
    expect(r.unplaced).toEqual([
      expect.objectContaining({ id: 'todos:over#0', reason: 'after-hard-due', due: '2026-11-06' }),
    ]);
  });

  it('a due that cannot be met is placed anyway and flagged late', () => {
    const days = week([0, 0, 60, 0, 0, 0, 0]);
    const items = [item('late', { durationMin: 40, due: { date: MON, hard: true } })];
    const r = plan({ today: MON, days, items, settings: H });
    const a = r.assignments[0]!;
    expect(a).toMatchObject({ date: '2026-11-11', late: true });
    expect(r.unplaced).toEqual([
      expect.objectContaining({ id: 'todos:late#0', reason: 'after-hard-due', due: MON }),
    ]);
  });

  it('the deadline is the only rule that pulls a unit forward', () => {
    const days = week([120, 120, 120, 120, 120, 0, 0]);
    const x = item('x', { durationMin: 60, priority: 1 });
    const prev = [{ id: 'todos:x#0', date: '2026-11-12', reason: 'new' as const }];
    const calm = plan({ today: MON, days, items: [x], prev, settings: H });
    expect(calm.assignments[0]?.date).toBe('2026-11-12');
    const pressed = plan({
      today: MON,
      days,
      items: [{ ...x, due: { date: '2026-11-10', hard: true } }],
      prev,
      settings: H,
    });
    expect(pressed.assignments[0]).toMatchObject({ date: '2026-11-10', reason: 'deadline' });
    expect(pressed.diff.moved[0]).toMatchObject({ reason: 'pulled' });
  });
});

describe('buffer, split, limit (rules 1, 2, 5)', () => {
  it('the usable minutes are never exceeded except by a deadline or a pin', () => {
    const r1 = plan(input(s1));
    for (const l of Object.values(r1.load)) expect(l.planned).toBeLessThanOrEqual(l.usable);
    expect(capacity({ date: MON, availableMin: 240, blockers: [] }, { bufferShare: 0.2 })).toEqual({
      raw: 240,
      usable: 192,
      blocked: 0,
    });
    const r = plan({
      today: MON,
      days: week([60, 0, 0, 0, 0, 0, 0]),
      items: [item('d', { durationMin: 55, due: { date: MON, hard: true } })],
      settings: H,
    });
    expect(r.assignments[0]?.reason).toBe('deadline-buffer');
    expect(r.load[MON]).toMatchObject({ usable: 48, planned: 55, over: 7, free: 0 });
  });

  it('a pin is placed whatever the capacity and the overload is counted', () => {
    const r = plan({
      today: MON,
      days: week([30, 240, 240, 240, 240, 0, 0]),
      items: [item('p', { durationMin: 90, pinned: MON })],
      settings: H,
    });
    expect(r.assignments[0]).toMatchObject({ date: MON, reason: 'pinned' });
    expect(r.load[MON]!.over).toBe(66);
  });

  it('long items split into sessions ≤ max on different days; an item without estimate counts 30', () => {
    const units = toUnits(item('big', { durationMin: 200, splittable: true }), {
      maxSessionMin: 90,
      minSessionMin: 25,
    });
    expect(units.map((u) => [u.id, u.minutes, u.of])).toEqual([
      ['todos:big#0', 67, 3],
      ['todos:big#1', 67, 3],
      ['todos:big#2', 66, 3],
    ]);
    expect(toUnits(item('n'), { maxSessionMin: 90, minSessionMin: 25 })[0]?.minutes).toBe(30);
    const r = plan({
      today: MON,
      days: week(),
      items: [item('big', { durationMin: 200, splittable: true })],
      settings: H,
    });
    expect(new Set(r.assignments.map((a) => a.date)).size).toBe(3);
  });

  it('at most planLimit main items per day; small things fill the rest', () => {
    const items = Array.from({ length: 5 }, (_, i) =>
      item(`m${i}`, { durationMin: 30, priority: 2, createdAt: i }),
    ).concat(item('tiny', { durationMin: 10, priority: 0, createdAt: 9 }));
    const r = plan({ today: MON, days: week(), items, settings: { ...H, mainPerDay: 3 } });
    const monday = r.assignments.filter((a) => a.date === MON);
    expect(monday.filter((a) => a.minutes >= 30)).toHaveLength(3);
    expect(monday.find((a) => a.itemKey === 'todos:tiny')).toBeDefined();
    expect(r.load[MON]!.mains).toBe(3);
  });

  it('items without room wait with an honest reason', () => {
    const r = plan({
      today: MON,
      days: week([60, 0, 0, 0, 0, 0, 0]),
      items: [
        item('fits', { durationMin: 40, createdAt: 1 }),
        item('nothing', { durationMin: 40, createdAt: 2 }),
        item('huge', { durationMin: 400, createdAt: 3 }),
      ],
      settings: H,
    });
    expect(r.unplaced.map((u) => [u.id, u.reason])).toEqual([
      ['todos:nothing#0', 'horizon'],
      ['todos:huge#0', 'too-long'],
    ]);
    expect(r.overflowMin).toBe(40 + 40 + 400 - 48);
  });

  it('the horizon slices the days and an excluded or done item takes no room', () => {
    const r = plan({
      today: MON,
      days: week(),
      items: [item('x', { excluded: true }), item('y', { done: true }), item('z')],
      settings: { horizonDays: 2 },
    });
    expect(Object.keys(r.load)).toEqual([MON, '2026-11-10']);
    expect(r.assignments.map((a) => a.itemKey)).toEqual(['todos:z']);
  });
});

describe('blockers (rule 1)', () => {
  const cal = (over: Partial<CalendarItem>): CalendarItem => ({
    id: 'i',
    source: 'calendar',
    kind: 'event',
    title: 'Termin',
    date: MON,
    allDay: false,
    time: '10:00',
    endTime: '11:30',
    ...over,
  });

  it('only timed events and external appointments block; reminders, tasks, done and all-day never', () => {
    const blockers = calendarBlockers([
      cal({ id: 'a' }),
      cal({ id: 'b', kind: 'external', endTime: undefined }),
      cal({ id: 'c', kind: 'reminder' }),
      cal({ id: 'd', kind: 'task', source: 'todos' }),
      cal({ id: 'e', done: true }),
      cal({ id: 'f', allDay: true, time: undefined }),
      cal({ id: 'g', kind: 'plan', source: 'planner' }),
    ]);
    expect(blockers.map((b) => [b.id, b.min])).toEqual([
      ['cal:calendar:a', 90],
      ['cal:calendar:b', 60],
    ]);
    expect(
      calendarBlockers([cal({ id: 'f', allDay: true, time: undefined })], { allDayBlocks: true }),
    ).toHaveLength(1);
  });

  it('a night appointment with an end date blocks up to midnight and the next morning (backlog 18)', () => {
    const TUE = '2026-11-10';
    const items = [
      cal({ id: 'n:' + MON, entityId: 'n', time: '21:30', endTime: '06:30', endDate: TUE }),
      // The calendar's own item for the second day („bis 06:30“) adds nothing on top.
      cal({
        id: 'n:' + TUE,
        entityId: 'n',
        date: TUE,
        allDay: true,
        time: undefined,
        endTime: '06:30',
        continued: true,
      }),
    ];
    const out = calendarBlockers(items, { allDayBlocks: true });
    expect(out.map((b) => [b.date, b.from, b.to, b.min])).toEqual([
      [MON, '21:30', '23:59', 150],
      [TUE, '00:00', '06:30', 390],
    ]);
    expect(new Set(out.map((b) => b.id)).size).toBe(2);
  });

  it('an end before the start without an end date blocks up to midnight, as the calendar draws it', () => {
    const out = calendarBlockers([cal({ time: '22:00', endTime: '01:00' })]);
    expect(out.map((b) => [b.date, b.from, b.min])).toEqual([[MON, '22:00', 120]]);
  });

  it('a timed appointment over three days blocks the middle day whole, even with allDayBlocks', () => {
    const [d1, d2, d3] = [MON, '2026-11-10', '2026-11-11'];
    const out = calendarBlockers(
      [
        cal({ id: `m:${d1}`, entityId: 'm', time: '18:00', endTime: '12:00', endDate: d3 }),
        cal({
          id: `m:${d2}`,
          entityId: 'm',
          date: d2,
          allDay: true,
          time: undefined,
          endTime: undefined,
          continued: true,
        }),
        cal({
          id: `m:${d3}`,
          entityId: 'm',
          date: d3,
          allDay: true,
          time: undefined,
          endTime: '12:00',
          continued: true,
        }),
      ],
      { allDayBlocks: true },
    );
    expect(out.map((b) => [b.date, b.min])).toEqual([
      [d1, 360],
      [d2, 1440],
      [d3, 720],
    ]);
  });

  it('the last day of a night appointment that started before the range still blocks its morning', () => {
    const out = calendarBlockers([
      cal({
        id: 'x:' + MON,
        entityId: 'x',
        allDay: true,
        time: undefined,
        endTime: '06:00',
        continued: true,
      }),
    ]);
    expect(out.map((b) => [b.date, b.from, b.to, b.min])).toEqual([[MON, '00:00', '06:00', 360]]);
  });

  it('a middle day of a timed trip that began before the range is taken whole', () => {
    const out = calendarBlockers([
      cal({
        id: 'y:' + MON,
        entityId: 'y',
        allDay: true,
        time: undefined,
        endTime: undefined,
        continued: true,
        timedSpan: true,
      }),
    ]);
    expect(out.map((b) => [b.date, b.from, b.min])).toEqual([[MON, '00:00', 1440]]);
  });

  it('overlapping appointments count their common time once (backlog 18)', () => {
    const day = {
      date: MON,
      availableMin: 600,
      blockers: [
        { label: 'a', min: 120, from: '09:00', to: '11:00' },
        { label: 'b', min: 120, from: '10:00', to: '12:00' },
        { label: 'c', min: 30 }, // no time: always counts whole
      ],
    };
    expect(capacity(day, { bufferShare: 0 })).toEqual({ raw: 390, usable: 390, blocked: 210 });
    // A stretch cut at 23:59 keeps its full minutes.
    expect(
      capacity(
        {
          date: MON,
          availableMin: 600,
          blockers: [{ label: 'n', min: 150, from: '21:30', to: '23:59' }],
        },
        { bufferShare: 0 },
      ).blocked,
    ).toBe(150);
  });

  it('a reminder at a planned hour changes nothing in the plan', () => {
    const x = input(s1);
    const withReminder = {
      ...x,
      days: x.days.map((d) =>
        d.date === MON
          ? { ...d, blockers: [...d.blockers, ...calendarBlockers([cal({ kind: 'reminder' })])] }
          : d,
      ),
    };
    expect(shape(plan(withReminder))).toEqual(shape(plan(x)));
  });
});

describe('council round 1', () => {
  it('a previous day beyond the horizon counts as no plan: placed in one run, fixpoint holds', () => {
    const days = week();
    const items = [item('x', { durationMin: 30 })];
    const prev = [{ id: 'todos:x#0', date: '2026-11-20', reason: 'new' as const }];
    const first = plan({ today: MON, days, items, prev, settings: H });
    expect(first.assignments[0]).toMatchObject({ date: MON, reason: 'new' });
    expect(first.unplaced).toEqual([]);
    expect(first.diff.added).toHaveLength(0);
    expect(first.diff.moved).toMatchObject([{ id: 'todos:x#0', from: '2026-11-20', to: MON }]);
    const again = plan({ today: MON, days, items, prev: first.assignments, settings: H });
    expect(shape(again)).toEqual(shape(first));
  });

  it('a pin on a later day holds the thing back: no earlier day takes it, the move names the pin (planner hub P09)', () => {
    const WED = '2026-11-11';
    const days = week();
    const free = [item('a', { durationMin: 30 }), item('b', { durationMin: 30 })];
    const before = plan({ today: MON, days, items: free, settings: H });
    expect(before.assignments.map((a) => a.date)).toEqual([MON, MON]);
    const items = [item('a', { durationMin: 30, pinned: WED }), item('b', { durationMin: 30 })];
    const r = plan({ today: MON, days, items, prev: before.assignments, settings: H });
    expect(r.assignments.find((a) => a.id === 'todos:a#0')).toMatchObject({
      date: WED,
      reason: 'pinned',
    });
    expect(r.diff.moved).toEqual([{ id: 'todos:a#0', from: MON, to: WED, reason: 'pinned' }]);
    // Fixpoint, and the same without a previous plan (a new thing with a pin).
    const again = plan({ today: MON, days, items, prev: r.assignments, settings: H });
    expect(shape(again)).toEqual(shape(r));
    expect(again.diff.moved).toHaveLength(0);
    expect(shape(plan({ today: MON, days, items, settings: H }))).toEqual(shape(r));
  });

  it('a later pin also holds against a hard due before it (the thing is reported late) and moves every session', () => {
    const WED = '2026-11-11';
    const late = plan({
      today: MON,
      days: week(),
      items: [item('d', { durationMin: 30, pinned: WED, due: { date: MON, hard: true } })],
      settings: H,
    });
    expect(late.assignments[0]).toMatchObject({ date: WED, reason: 'pinned', late: true });
    const split = plan({
      today: MON,
      days: week(),
      items: [item('s', { durationMin: 120, pinned: WED, splittable: true })],
      settings: { ...H, maxSessionMin: 60 },
    });
    expect(split.assignments.map((a) => [a.id, a.date])).toEqual([
      ['todos:s#0', WED],
      ['todos:s#1', '2026-11-12'],
    ]);
    // Planned Mon/Tue before, then pinned: session 1 moves for the pin, session 2 because it follows it.
    const sessions = { ...H, maxSessionMin: 60 };
    const loose = [item('s', { durationMin: 120, splittable: true })];
    const was = plan({ today: MON, days: week(), items: loose, settings: sessions });
    expect(was.assignments.map((a) => a.date)).toEqual([MON, '2026-11-10']);
    const moved = plan({
      today: MON,
      days: week(),
      items: [item('s', { durationMin: 120, pinned: WED, splittable: true })],
      prev: was.assignments,
      settings: sessions,
    });
    expect(moved.diff.moved).toEqual([
      { id: 'todos:s#0', from: MON, to: WED, reason: 'pinned' },
      {
        id: 'todos:s#1',
        from: '2026-11-10',
        to: '2026-11-12',
        reason: 'after-part',
        by: ['todos:s#0'],
      },
    ]);
    expect(moved.assignments[1]).toMatchObject({ reason: 'after-part', bumpedBy: ['todos:s#0'] });
  });

  it('a pin to an earlier day reports the pin as the cause of the move', () => {
    const THU = '2026-11-12';
    const days = week();
    const was = plan({
      today: MON,
      days,
      items: [item('e', { durationMin: 30, earliest: THU })],
      settings: H,
    });
    expect(was.assignments[0]).toMatchObject({ date: THU });
    const r = plan({
      today: MON,
      days,
      items: [item('e', { durationMin: 30, earliest: THU, pinned: MON })],
      prev: was.assignments,
      settings: H,
    });
    expect(r.diff.moved).toEqual([{ id: 'todos:e#0', from: THU, to: MON, reason: 'pinned' }]);
  });

  it('a pin on the last day of the horizon leaves a second session waiting (`horizon`)', () => {
    const r = plan({
      today: MON,
      days: week([240, 240, 240, 240, 240, 240, 240]),
      items: [item('z', { durationMin: 120, pinned: '2026-11-15', splittable: true })],
      settings: { ...H, maxSessionMin: 60 },
    });
    expect(r.assignments.map((a) => [a.id, a.date])).toEqual([['todos:z#0', '2026-11-15']]);
    expect(r.unplaced).toMatchObject([{ id: 'todos:z#1', reason: 'horizon' }]);
  });

  it('a pin outside the horizon holds nothing back (as before)', () => {
    const r = plan({
      today: MON,
      days: week(),
      items: [item('p', { durationMin: 30, pinned: '2026-12-24' })],
      settings: H,
    });
    expect(r.assignments[0]).toMatchObject({ date: MON });
  });

  it('a pin beats a date that only says "not before"', () => {
    const r = plan({
      today: MON,
      days: week(),
      items: [item('p', { durationMin: 30, earliest: '2026-11-12', pinned: MON })],
      settings: H,
    });
    expect(r.assignments[0]).toMatchObject({ date: MON, reason: 'pinned' });
  });
});

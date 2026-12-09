import { describe, expect, it } from 'vitest';
import {
  byWeek,
  daypartOf,
  mealsByDaypart,
  ringArcs,
  sessionVolume,
  stripDays,
} from '../routes/stage';

describe('sessionVolume', () => {
  it('counts working sets of a log, never a warm-up', () => {
    expect(
      sessionVolume({
        exercises: [
          {
            name: 'Bankdrücken',
            log: [
              { reps: 10, weightKg: 20, warmup: true },
              { reps: 5, weightKg: 60 },
              { reps: 5, weightKg: 60 },
            ],
          },
        ],
      }),
    ).toBe(600);
  });
  it('uses sets × reps × weight for a summary row and 0 without a weight', () => {
    expect(
      sessionVolume({
        exercises: [
          { name: 'Kniebeuge', sets: 3, reps: 8, weightKg: 60 },
          { name: 'Laufen', durationMin: 30 },
          { name: 'Liegestütze', sets: 3, reps: 10 },
        ],
      }),
    ).toBe(1440);
    expect(sessionVolume({ exercises: [{ name: 'Laufen' }] })).toBe(0);
  });
});

describe('stripDays', () => {
  const title = () => 'Titel';
  const bench = { exercises: [{ name: 'Bankdrücken' }] };
  it('lets a logged session beat a plan and rest stay rest', () => {
    const days = stripDays(
      '2026-11-02',
      [
        { date: '2026-11-04', time: '18:00', planned: true, ...bench },
        { date: '2026-11-04', durationMin: 45, ...bench },
      ],
      [],
      '2026-11-04',
      title,
    );
    expect(days.map((d) => d.date)[0]).toBe('2026-11-02');
    expect(days).toHaveLength(7);
    expect(days[2]).toMatchObject({ state: 'done', count: 1, minutes: 45, pattern: 'press' });
    expect(days[0]).toMatchObject({ state: 'rest', count: 0 });
  });
  it('plans only from today on, with time and title', () => {
    const days = stripDays(
      '2026-11-02',
      [
        { date: '2026-11-03', planned: true, ...bench },
        { date: '2026-11-05', time: '07:30', planned: true, ...bench },
      ],
      [],
      '2026-11-04',
      title,
    );
    expect(days[1]!.state).toBe('rest');
    expect(days[3]).toMatchObject({ state: 'planned', plan: { title: 'Titel', time: '07:30' } });
  });
  it('shows a template plan day as planned', () => {
    const days = stripDays(
      '2026-11-02',
      [],
      [{ date: '2026-11-06', template: { title: 'Ganzkörper A', ...bench } }],
      '2026-11-04',
      title,
    );
    expect(days[4]).toMatchObject({ state: 'planned', plan: { title: 'Ganzkörper A' } });
    expect(days[4]!.plan?.time).toBeUndefined();
  });
});

describe('byWeek', () => {
  const items = [
    { date: '2026-11-09' }, // Monday, this week
    { date: '2026-11-04' }, // last week
    { date: '2026-10-20' }, // older
  ];
  it('names this, last and older weeks, newest first (Monday start)', () => {
    const w = byWeek(items, '2026-11-10', 1);
    expect(w.map((x) => [x.from, x.which])).toEqual([
      ['2026-11-09', 'this'],
      ['2026-11-02', 'last'],
      ['2026-10-19', 'older'],
    ]);
    expect(w[0]!.to).toBe('2026-11-15');
  });
  it('respects a Sunday week start', () => {
    // Sunday 2026-11-08 starts the week of 2026-11-10; Sunday 11-01 the week before.
    const w = byWeek([{ date: '2026-11-08' }, { date: '2026-11-07' }], '2026-11-10', 7);
    expect(w.map((x) => [x.from, x.which])).toEqual([
      ['2026-11-08', 'this'],
      ['2026-11-01', 'last'],
    ]);
  });
});

describe('daypartOf', () => {
  it('cuts the day at 05, 11, 15 and 18', () => {
    expect(daypartOf('04:59')).toBe('evening');
    expect(daypartOf('05:00')).toBe('morning');
    expect(daypartOf('10:59')).toBe('morning');
    expect(daypartOf('11:00')).toBe('midday');
    expect(daypartOf('14:59')).toBe('midday');
    expect(daypartOf('15:00')).toBe('afternoon');
    expect(daypartOf('17:59')).toBe('afternoon');
    expect(daypartOf('18:00')).toBe('evening');
    expect(daypartOf(undefined)).toBe('none');
  });
});

describe('mealsByDaypart', () => {
  it('orders the parts, sorts by time, sums kcal and leaves other days out', () => {
    const meals = [
      { date: '2026-11-08', time: '19:00', kcal: 700 },
      { date: '2026-11-08', kcal: 100 },
      { date: '2026-11-08', time: '08:30', kcal: 300 },
      { date: '2026-11-08', time: '07:00', kcal: 200 },
      { date: '2026-11-07', time: '08:00', kcal: 999 },
    ];
    const parts = mealsByDaypart(meals, '2026-11-08');
    expect(parts.map((p) => [p.part, p.kcal])).toEqual([
      ['morning', 500],
      ['evening', 700],
      ['none', 100],
    ]);
    expect(parts[0]!.items.map((m) => m.time)).toEqual(['07:00', '08:30']);
  });
});

describe('ringArcs', () => {
  const parts = [
    { part: 'morning', kcal: 500 },
    { part: 'evening', kcal: 500 },
  ] as const;
  it('takes fractions of the goal while under it', () => {
    expect(ringArcs(parts, 2000)).toEqual([
      { part: 'morning', start: 0, length: 0.25 },
      { part: 'evening', start: 0.25, length: 0.25 },
    ]);
  });
  it('fills the ring once past the goal or without a goal', () => {
    for (const goal of [800, 0]) {
      const arcs = ringArcs(parts, goal);
      expect(arcs[0]!.length + arcs[1]!.length).toBeCloseTo(1);
    }
  });
});

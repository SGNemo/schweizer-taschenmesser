import { describe, expect, it } from 'vitest';
import { dotOf, rhythmOf, weekDots } from '../components/GoalCard';
import type { Entry } from '../schema';

const entry = (date: string, count: number, skipped?: boolean) =>
  [date, { goalId: 'g', date, count, skipped }] as [string, Entry];

describe('G1 tile helpers', () => {
  it('maps a day state to a day dot: off and rest are both the dash, never a miss', () => {
    expect(dotOf('done')).toBe('done');
    expect(dotOf('partial')).toBe('part');
    expect(dotOf('open')).toBe('open');
    expect(dotOf('rest')).toBe('rest');
    expect(dotOf('off')).toBe('rest');
  });

  it('builds the seven days of the week from its first day; days after today stay open', () => {
    const goal = {
      kind: 'yesno' as const,
      target: 1,
      period: 'day' as const,
      weekdays: [1, 3, 5],
      weeklyTimes: 3,
    };
    const map = new Map([entry('2026-11-02', 1), entry('2026-11-04', 0, true)]);
    // Wednesday 2026-11-04, week from Monday
    const w = weekDots(goal, map, '2026-11-04', '2026-11-04', 1);
    expect(w.dates[0]).toBe('2026-11-02');
    expect(w.days).toEqual(['done', 'rest', 'rest', 'open', 'open', 'open', 'open']);
    expect(w.marks).toEqual(['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']);
    // A week from Sunday starts the day before.
    expect(weekDots(goal, map, '2026-11-04', '2026-11-04', 7).dates[0]).toBe('2026-11-01');
  });

  it('says the rhythm in words', () => {
    expect(rhythmOf({ period: 'day', weeklyTimes: 3 })).toBe('Täglich');
    expect(rhythmOf({ period: 'day', weekdays: [5, 1, 3], weeklyTimes: 3 })).toMatch(
      /^Mo, Mi und Fr$|^Mo, Mi, Fr$/,
    );
    expect(rhythmOf({ period: 'week', weeklyTimes: 4 })).toBe('4 × pro Woche');
  });
});

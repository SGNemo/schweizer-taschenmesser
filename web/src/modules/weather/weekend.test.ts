import { describe, expect, it } from 'vitest';
import type { DayRow } from '@/core/weather/api';
import { weekdayOf, weekendDays } from './weekend';

const day = (date: string): DayRow => ({ date, min: 1, max: 5, group: 'rain', rain: 60 });
// Thursday 2026-11-26 … Wednesday 2026-12-02
const WEEK = [
  '2026-11-26',
  '2026-11-27',
  '2026-11-28',
  '2026-11-29',
  '2026-11-30',
  '2026-12-01',
  '2026-12-02',
].map(day);

describe('weekendDays (QA round 7, W3)', () => {
  it('knows the weekday of a date', () => {
    expect(weekdayOf('2026-11-28')).toBe(6);
    expect(weekdayOf('2026-11-29')).toBe(0);
  });
  it('on a Thursday: the coming Saturday and Sunday', () => {
    expect(weekendDays(WEEK, '2026-11-26').map((d) => d.date)).toEqual([
      '2026-11-28',
      '2026-11-29',
    ]);
  });
  it('on a Saturday: today and tomorrow', () => {
    expect(weekendDays(WEEK.slice(2), '2026-11-28').map((d) => d.date)).toEqual([
      '2026-11-28',
      '2026-11-29',
    ]);
  });
  it('on a Sunday: only today', () => {
    expect(weekendDays(WEEK.slice(3), '2026-11-29').map((d) => d.date)).toEqual(['2026-11-29']);
  });
  it('past days in the list do not count, and no weekend in reach gives nothing', () => {
    expect(weekendDays(WEEK, '2026-11-30').map((d) => d.date)).toEqual([]);
    expect(weekendDays([], '2026-11-26')).toEqual([]);
  });
});

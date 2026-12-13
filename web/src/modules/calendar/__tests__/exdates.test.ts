import { describe, expect, it } from 'vitest';
import { moveExdates } from '../exdates';

const weekly = { freq: 'weekly' as const, interval: 1 };

describe('moveExdates: skipped days follow a moved series (X18)', () => {
  it('moves a skipped day by as many days as the start moved', () => {
    // Monday series (2026-10-05) moves to Tuesday: the skipped Monday 10-12 becomes Tuesday 10-13.
    expect(
      moveExdates({ startDate: '2026-10-05', recurrence: weekly }, ['2026-10-12'], {
        startDate: '2026-10-06',
        recurrence: weekly,
      }),
    ).toEqual(['2026-10-13']);
  });

  it('keeps a skipped day that is still a day of the series', () => {
    // The start moves a week later; the skipped day is still a Monday of the series.
    expect(
      moveExdates({ startDate: '2026-10-05', recurrence: weekly }, ['2026-10-19'], {
        startDate: '2026-10-12',
        recurrence: weekly,
      }),
    ).toEqual(['2026-10-19']);
    // A skipped day before the new start is dropped, never shifted onto a later occurrence.
    expect(
      moveExdates({ startDate: '2026-10-05', recurrence: weekly }, ['2026-10-12'], {
        startDate: '2026-10-19',
        recurrence: weekly,
      }),
    ).toBeUndefined();
    // The start moves a week earlier: the skipped day stays where it was.
    expect(
      moveExdates({ startDate: '2026-10-12', recurrence: weekly }, ['2026-10-19'], {
        startDate: '2026-10-05',
        recurrence: weekly,
      }),
    ).toEqual(['2026-10-19']);
  });

  it('drops days that fit neither and clears them when the event stops repeating', () => {
    const before = { startDate: '2026-10-05', recurrence: weekly };
    const every2 = { freq: 'weekly' as const, interval: 2 };
    expect(
      moveExdates(before, ['2026-10-12', '2026-10-19'], {
        startDate: '2026-10-05',
        recurrence: every2,
      }),
    ).toEqual(['2026-10-19']);
    expect(moveExdates(before, ['2026-10-12'], { startDate: '2026-10-05' })).toBeUndefined();
    expect(
      moveExdates(before, ['2026-10-13'], { startDate: '2026-10-05', recurrence: weekly }),
    ).toBeUndefined();
  });
});

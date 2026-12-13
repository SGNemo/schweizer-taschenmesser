import { describe, expect, it } from 'vitest';
import { describeRecurrence } from './describe';
import {
  datesInRange,
  firstOnOrAfter,
  iterateOccurrences,
  nextOccurrence,
  occurrencesBetween,
} from './expand';
import { recurrenceInputSchema, recurrenceSchema, type Recurrence } from './types';

const rule = (r: Partial<Recurrence> & Pick<Recurrence, 'freq'>): Recurrence =>
  recurrenceSchema.parse(r);

describe('recurrence: daily', () => {
  it('repeats every N days from start', () => {
    expect(
      occurrencesBetween(
        rule({ freq: 'daily', interval: 3 }),
        '2026-01-01',
        '2026-01-01',
        '2026-01-12',
      ),
    ).toEqual(['2026-01-01', '2026-01-04', '2026-01-07', '2026-01-10']);
  });

  it('never yields dates before the start, even if the range starts earlier', () => {
    expect(
      occurrencesBetween(rule({ freq: 'daily' }), '2026-03-10', '2026-03-01', '2026-03-12'),
    ).toEqual(['2026-03-10', '2026-03-11', '2026-03-12']);
  });

  it('crosses month and year boundaries', () => {
    expect(
      occurrencesBetween(rule({ freq: 'daily' }), '2025-12-30', '2025-12-30', '2026-01-02'),
    ).toHaveLength(4);
  });
});

describe('recurrence: weekly', () => {
  it('defaults to the weekday of the start date', () => {
    // 2026-09-29 is a Tuesday
    expect(
      occurrencesBetween(rule({ freq: 'weekly' }), '2026-09-29', '2026-09-29', '2026-10-20'),
    ).toEqual(['2026-09-29', '2026-10-06', '2026-10-13', '2026-10-20']);
  });

  it('supports several weekdays with interval 2, starting mid-week', () => {
    // Start Wed 2026-09-30; Mon+Fri every 2 weeks → Fri 10-02, then the week of 10-12 (Mon 12, Fri 16)
    const r = rule({ freq: 'weekly', interval: 2, byWeekday: [5, 1] });
    expect(occurrencesBetween(r, '2026-09-30', '2026-09-30', '2026-10-31')).toEqual([
      '2026-10-02',
      '2026-10-12',
      '2026-10-16',
      '2026-10-26',
      '2026-10-30',
    ]);
  });
});

describe('recurrence: monthly', () => {
  it('"every 31st" clamps to the last day of shorter months', () => {
    const r = rule({ freq: 'monthly', byMonthDay: 31 });
    expect(occurrencesBetween(r, '2026-01-31', '2026-01-01', '2026-05-31')).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
      '2026-04-30',
      '2026-05-31',
    ]);
  });

  it('uses 29 Feb in leap years', () => {
    const r = rule({ freq: 'monthly', byMonthDay: 30 });
    expect(occurrencesBetween(r, '2028-01-30', '2028-02-01', '2028-02-29')).toEqual(['2028-02-29']);
  });

  it('supports the last day of the month (-1)', () => {
    const r = rule({ freq: 'monthly', byMonthDay: -1 });
    expect(occurrencesBetween(r, '2026-01-15', '2026-01-01', '2026-03-31')).toEqual([
      '2026-01-31',
      '2026-02-28',
      '2026-03-31',
    ]);
  });

  it('"every 1st" starting after the 1st begins next month', () => {
    const r = rule({ freq: 'monthly', byMonthDay: 1 });
    expect(occurrencesBetween(r, '2026-09-29', '2026-09-01', '2026-11-30')).toEqual([
      '2026-10-01',
      '2026-11-01',
    ]);
  });

  it('supports interval (quarterly)', () => {
    const r = rule({ freq: 'monthly', interval: 3 });
    expect(occurrencesBetween(r, '2026-01-15', '2026-01-01', '2026-12-31')).toEqual([
      '2026-01-15',
      '2026-04-15',
      '2026-07-15',
      '2026-10-15',
    ]);
  });

  it('rolls over the year for large intervals', () => {
    const r = rule({ freq: 'monthly', interval: 11 });
    expect(occurrencesBetween(r, '2026-05-10', '2026-05-01', '2028-12-31')).toEqual([
      '2026-05-10',
      '2027-04-10',
      '2028-03-10',
    ]);
  });
});

describe('recurrence: yearly', () => {
  it('repeats on the same date and moves 29 Feb to 28 Feb in non-leap years', () => {
    const r = rule({ freq: 'yearly' });
    expect(occurrencesBetween(r, '2024-02-29', '2024-01-01', '2029-12-31')).toEqual([
      '2024-02-29',
      '2025-02-28',
      '2026-02-28',
      '2027-02-28',
      '2028-02-29',
      '2029-02-28',
    ]);
  });

  it('honours monthOfYear and byMonthDay', () => {
    const r = rule({ freq: 'yearly', monthOfYear: 12, byMonthDay: 24 });
    expect(occurrencesBetween(r, '2026-01-01', '2026-01-01', '2027-12-31')).toEqual([
      '2026-12-24',
      '2027-12-24',
    ]);
  });
});

describe('recurrence: bounds', () => {
  it('stops after count occurrences (counted from the start)', () => {
    const r = rule({ freq: 'daily', count: 3 });
    expect([...iterateOccurrences(r, '2026-01-01')]).toEqual([
      '2026-01-01',
      '2026-01-02',
      '2026-01-03',
    ]);
    expect(occurrencesBetween(r, '2026-01-01', '2026-01-03', '2026-02-01')).toEqual(['2026-01-03']);
  });

  it('stops at until (inclusive)', () => {
    const r = rule({ freq: 'weekly', until: '2026-01-15' });
    expect([...iterateOccurrences(r, '2026-01-01')]).toEqual([
      '2026-01-01',
      '2026-01-08',
      '2026-01-15',
    ]);
  });

  it('returns undefined for next occurrence once the rule ended', () => {
    const r = rule({ freq: 'daily', count: 2 });
    expect(nextOccurrence(r, '2026-01-01', '2026-01-01')).toBe('2026-01-02');
    expect(nextOccurrence(r, '2026-01-01', '2026-01-02')).toBeUndefined();
  });

  it('nextOccurrence is strictly after, firstOnOrAfter is inclusive', () => {
    const r = rule({ freq: 'monthly', byMonthDay: 1 });
    expect(nextOccurrence(r, '2026-01-01', '2026-03-01')).toBe('2026-04-01');
    expect(firstOnOrAfter(r, '2026-01-01', '2026-03-01')).toBe('2026-03-01');
  });
});

describe('datesInRange', () => {
  it('handles one-off items', () => {
    expect(datesInRange('2026-05-05', undefined, '2026-05-01', '2026-05-31')).toEqual([
      '2026-05-05',
    ]);
    expect(datesInRange('2026-06-05', undefined, '2026-05-01', '2026-05-31')).toEqual([]);
  });
});

describe('recurrence schema and description', () => {
  it('validates ranges', () => {
    expect(recurrenceSchema.safeParse({ freq: 'monthly', byMonthDay: 0 }).success).toBe(false);
    expect(recurrenceSchema.safeParse({ freq: 'monthly', byMonthDay: -1 }).success).toBe(true);
    expect(recurrenceSchema.safeParse({ freq: 'weekly', byWeekday: [8] }).success).toBe(false);
    expect(recurrenceSchema.parse({ freq: 'daily' }).interval).toBe(1);
  });

  it('describes rules in German', () => {
    expect(describeRecurrence(undefined)).toBe('Einmalig');
    expect(describeRecurrence(rule({ freq: 'monthly', byMonthDay: 1 }))).toBe(
      'Jeden 1. des Monats',
    );
    expect(describeRecurrence(rule({ freq: 'monthly', byMonthDay: -1 }))).toBe(
      'Jeden letzten des Monats',
    );
    expect(describeRecurrence(rule({ freq: 'weekly', interval: 2, byWeekday: [1, 5] }))).toBe(
      'Alle 2 Wochen (Mo, Fr)',
    );
    expect(describeRecurrence(rule({ freq: 'daily', count: 5 }))).toBe('Täglich, 5×');
  });
});

describe('recurrence: ICS rules skip days a month lacks (RFC 5545, X18)', () => {
  it('a yearly Feb 29 appears only in leap years; the app rule moves it to Feb 28', () => {
    const ics = rule({ freq: 'yearly', skipMissingDays: true });
    expect(occurrencesBetween(ics, '2024-02-29', '2024-01-01', '2032-12-31')).toEqual([
      '2024-02-29',
      '2028-02-29',
      '2032-02-29',
    ]);
    expect(
      occurrencesBetween(rule({ freq: 'yearly' }), '2024-02-29', '2025-01-01', '2025-12-31'),
    ).toEqual(['2025-02-28']);
  });

  it('a monthly 31st skips short months; the last day (-1) still means every month', () => {
    const ics = rule({ freq: 'monthly', byMonthDay: 31, skipMissingDays: true });
    expect(occurrencesBetween(ics, '2026-01-31', '2026-01-01', '2026-05-31')).toEqual([
      '2026-01-31',
      '2026-03-31',
      '2026-05-31',
    ]);
    const last = rule({ freq: 'monthly', byMonthDay: -1, skipMissingDays: true });
    expect(occurrencesBetween(last, '2026-01-31', '2026-02-01', '2026-02-28')).toEqual([
      '2026-02-28',
    ]);
  });

  it('counts only occurrences that happen', () => {
    const ics = rule({ freq: 'yearly', skipMissingDays: true, count: 2 });
    expect([...iterateOccurrences(ics, '2024-02-29')]).toEqual(['2024-02-29', '2028-02-29']);
  });
});

describe('recurrence: n-th weekday (bySetPos)', () => {
  it('the last Friday of every month', () => {
    const r = rule({ freq: 'monthly', byWeekday: [5], bySetPos: -1 });
    expect(occurrencesBetween(r, '2026-12-25', '2026-12-01', '2027-02-28')).toEqual([
      '2026-12-25',
      '2027-01-29',
      '2027-02-26',
    ]);
  });

  it('the 2nd Tuesday, every 2 months, with a count', () => {
    const r = rule({ freq: 'monthly', interval: 2, byWeekday: [2], bySetPos: 2, count: 3 });
    expect([...iterateOccurrences(r, '2026-12-08')]).toEqual([
      '2026-12-08',
      '2027-02-09',
      '2027-04-13',
    ]);
  });

  it('skips a month without a 5th Tuesday', () => {
    const r = rule({ freq: 'monthly', byWeekday: [2], bySetPos: 5 });
    expect(occurrencesBetween(r, '2026-12-29', '2026-12-01', '2027-03-31')).toEqual([
      '2026-12-29',
      '2027-03-30',
    ]);
  });

  it('the last weekday (Mon–Fri) of the month', () => {
    const r = rule({ freq: 'monthly', byWeekday: [1, 2, 3, 4, 5], bySetPos: -1 });
    expect(occurrencesBetween(r, '2027-01-29', '2027-01-01', '2027-03-31')).toEqual([
      '2027-01-29',
      '2027-02-26',
      '2027-03-31',
    ]);
  });

  it('yearly: the 4th Thursday of November and the last Monday of May (leap year)', () => {
    const nov = rule({ freq: 'yearly', monthOfYear: 11, byWeekday: [4], bySetPos: 4 });
    expect(occurrencesBetween(nov, '2026-11-26', '2026-01-01', '2027-12-31')).toEqual([
      '2026-11-26',
      '2027-11-25',
    ]);
    const may = rule({ freq: 'yearly', monthOfYear: 5, byWeekday: [1], bySetPos: -1 });
    expect(nextOccurrence(may, '2027-05-31', '2027-05-31')).toBe('2028-05-29');
  });

  it('stops at until', () => {
    const r = rule({ freq: 'monthly', byWeekday: [5], bySetPos: -1, until: '2027-01-31' });
    expect([...iterateOccurrences(r, '2026-12-25')]).toEqual(['2026-12-25', '2027-01-29']);
  });
});

describe('recurrence schema', () => {
  it('input: bySetPos needs a weekday on a monthly or yearly rule without a month day', () => {
    const ok = { freq: 'monthly', byWeekday: [5], bySetPos: -1 };
    const input = (r: object) => recurrenceInputSchema.safeParse(r).success;
    expect(input(ok)).toBe(true);
    expect(input({ freq: 'monthly', bySetPos: 1 })).toBe(false);
    expect(input({ ...ok, freq: 'weekly' })).toBe(false);
    expect(input({ ...ok, byMonthDay: 3 })).toBe(false);
    expect(input({ ...ok, bySetPos: -2 })).toBe(false);
    expect(input({ ...ok, bySetPos: 6 })).toBe(false);
  });

  it('stored: a wider rule of a newer version still parses; the engine ignores an unusable position', () => {
    const wider = { freq: 'weekly', interval: 1, byWeekday: [1], bySetPos: -2 };
    expect(recurrenceSchema.safeParse(wider).success).toBe(true);
    // bySetPos 9 is ignored: the rule repeats on the start's day, and quickly (no 50 000 empty months).
    const odd = rule({ freq: 'monthly', bySetPos: 9, byWeekday: [5] });
    expect(occurrencesBetween(odd, '2026-12-25', '2026-12-01', '2027-02-28')).toEqual([
      '2026-12-25',
      '2027-01-25',
      '2027-02-25',
    ]);
    expect(describeRecurrence(odd)).toBe('Monatlich');
  });

  it('the stored rule keeps keys a newer version wrote; input from outside drops them', () => {
    const newer = { freq: 'monthly', interval: 1, byWeekday: [5], bySetPos: -1, byHour: [9] };
    expect(recurrenceSchema.parse(newer)).toEqual(newer);
    expect(recurrenceInputSchema.parse(newer)).not.toHaveProperty('byHour');
  });
});

import { describe, expect, it } from 'vitest';
import type { SummaryItem } from './summary';
import { calendarWeek, datedEntries, groupByWeek, isRelevant } from './weeks';

const item = (p: Partial<SummaryItem>): SummaryItem => ({
  kind: 'added',
  area: 'calendar',
  areaLabel: 'Kalender',
  text: 'x',
  ...p,
});

describe('calendarWeek', () => {
  it('gives the ISO week, Monday to Sunday', () => {
    expect(calendarWeek('2026-12-14')).toEqual({
      year: 2026,
      week: 51,
      start: '2026-12-14',
      end: '2026-12-20',
    });
    expect(calendarWeek('2026-12-20').week).toBe(51); // Sunday stays in the week
    expect(calendarWeek('2026-12-13').week).toBe(50);
  });
  it('puts the days around New Year into the week of their Thursday', () => {
    expect(calendarWeek('2027-01-01')).toMatchObject({ year: 2026, week: 53 });
    expect(calendarWeek('2025-12-29')).toMatchObject({ year: 2026, week: 1, end: '2026-01-04' });
  });
});

describe('isRelevant', () => {
  const states = { calendar: true, notes: false };
  it('keeps breaking, highlights, new, security and changes open; fixes, speed-ups and removals are minor', () => {
    for (const kind of ['breaking', 'highlight', 'added', 'security', 'changed'] as const)
      expect(isRelevant(item({ kind }), states)).toBe(true);
    for (const kind of ['fixed', 'performance', 'removed'] as const)
      expect(isRelevant(item({ kind }), states)).toBe(false);
  });
  it('makes everything of a module that is off minor, except what breaks; app-wide areas count as on', () => {
    expect(isRelevant(item({ area: 'notes' }), states)).toBe(false);
    expect(isRelevant(item({ area: 'notes', kind: 'breaking' }), states)).toBe(true);
    expect(isRelevant(item({ area: 'app' }), states)).toBe(true);
  });
});

describe('groupByWeek', () => {
  const opts = { lang: 'de', fallbackDate: '2026-12-16', moduleStates: { calendar: true } };
  it('groups by week, newest first, and leaves out empty weeks', () => {
    const weeks = groupByWeek(
      [
        item({ date: '2026-11-24', text: 'old' }),
        item({ date: '2026-12-14', text: 'mon' }),
        item({ text: 'no date' }),
        item({ date: '2026-12-08', text: 'last week' }),
      ],
      opts,
    );
    expect(weeks.map((w) => [w.key, w.relevant.map((i) => i.text)])).toEqual([
      ['2026-W51', ['mon', 'no date']],
      ['2026-W50', ['last week']],
      ['2026-W48', ['old']],
    ]);
  });
  it('orders the relevant ones by kind, then active modules first; minor ones by area', () => {
    const [w] = groupByWeek(
      [
        item({ kind: 'changed', area: 'app', areaLabel: 'App', text: 'c' }),
        item({ kind: 'added', area: 'app', areaLabel: 'App', text: 'a-app' }),
        item({ kind: 'added', text: 'a-cal' }),
        item({ kind: 'breaking', area: 'app', areaLabel: 'App', text: 'b' }),
        item({ kind: 'fixed', area: 'app', areaLabel: 'App', text: 'f1' }),
        item({ kind: 'fixed', text: 'f2' }),
        item({ kind: 'performance', text: 'p' }),
      ].map((i) => ({ ...i, date: '2026-12-15' })),
      opts,
    );
    expect(w!.relevant.map((i) => i.text)).toEqual(['b', 'a-cal', 'a-app', 'c']);
    expect(w!.minor.map((g) => [g.area, g.items.length])).toEqual([
      ['calendar', 2],
      ['app', 1],
    ]);
    expect([w!.minorCount, w!.count]).toEqual([3, 7]);
  });
});

describe('datedEntries', () => {
  it('gives each entry its own date, else its version date; open notes keep none', () => {
    const e = {
      type: 'added',
      area: 'a',
      breaking: false,
      highlight: false,
      de: '',
      en: '',
    } as const;
    const out = datedEntries([
      { version: 'unreleased', date: '', entries: [e] },
      { version: '1.0.0', date: '2026-12-14', entries: [{ ...e, date: '2026-12-02' }, e] },
      undefined,
    ]);
    expect(out.map((x) => x.date)).toEqual([undefined, '2026-12-02', '2026-12-14']);
  });
});

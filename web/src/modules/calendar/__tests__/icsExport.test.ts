import { describe, expect, it } from 'vitest';
import { parseIcs, type IcsEvent } from '@/core/io/ics';
import { occurrencesBetween } from '@/core/recurrence/expand';
import type { Recurrence } from '@/core/recurrence/types';
import { buildIcs, escapeText, foldLine, type ExportEvent } from '../icsExport';

let n = 0;
const ev = (data: Partial<ExportEvent> & { title: string; startDate: string }): ExportEvent => ({
  id: `ev${++n}`,
  updatedAt: Date.UTC(2026, 11, 19, 10, 0, 0),
  allDay: false,
  ...data,
});

/** Export, then read back with the importer's parser. */
function roundtrip(events: ExportEvent[]) {
  const text = buildIcs(events, 'Nemo');
  const { events: back, issues } = parseIcs(text);
  expect(issues).toEqual([]);
  return { text, back };
}

const days = (rule: Recurrence, start: string) =>
  occurrencesBetween(rule, start, start, '2030-12-31');

describe('buildIcs: the export reads back through the importer (roundtrip)', () => {
  it('keeps a timed event with end, place and note (escaped text, line breaks)', () => {
    const { back } = roundtrip([
      ev({
        title: 'Zahnarzt; Kontrolle, Dr. Ä',
        startDate: '2026-12-21',
        startTime: '09:30',
        endTime: '10:15',
        location: 'Hauptstr. 1, Bern',
        note: 'Karte mitnehmen\nVorher nichts essen \\ trinken',
      }),
    ]);
    expect(back).toEqual([
      {
        uid: expect.stringMatching(/@nemo$/),
        title: 'Zahnarzt; Kontrolle, Dr. Ä',
        allDay: false,
        startDate: '2026-12-21',
        startTime: '09:30',
        endTime: '10:15',
        location: 'Hauptstr. 1, Bern',
        note: 'Karte mitnehmen\nVorher nichts essen \\ trinken',
      },
    ]);
  });

  it('keeps all-day, multi-day and overnight events', () => {
    const { back } = roundtrip([
      ev({ title: 'Ferien', allDay: true, startDate: '2026-12-24', endDate: '2026-12-31' }),
      ev({ title: 'Geburtstag', allDay: true, startDate: '2026-12-27' }),
      ev({
        title: 'Nachtzug',
        startDate: '2026-12-22',
        startTime: '22:00',
        endDate: '2026-12-23',
        endTime: '06:30',
      }),
      ev({ title: 'Anruf', startDate: '2026-12-22', startTime: '14:00' }),
    ]);
    const pick = ({ uid: _u, ...rest }: IcsEvent) => rest;
    expect(back.map(pick)).toEqual([
      { title: 'Ferien', allDay: true, startDate: '2026-12-24', endDate: '2026-12-31' },
      { title: 'Geburtstag', allDay: true, startDate: '2026-12-27' },
      {
        title: 'Nachtzug',
        allDay: false,
        startDate: '2026-12-22',
        startTime: '22:00',
        endDate: '2026-12-23',
        endTime: '06:30',
      },
      { title: 'Anruf', allDay: false, startDate: '2026-12-22', startTime: '14:00' },
    ]);
  });

  it('keeps every rule form of the recurrence editor on the same days', () => {
    const rules: [string, Recurrence][] = [
      ['2026-12-01', { freq: 'daily', interval: 3, count: 10 }],
      ['2026-12-07', { freq: 'weekly', interval: 2, byWeekday: [1, 4], until: '2027-06-30' }],
      ['2026-12-07', { freq: 'weekly', interval: 1 }],
      ['2026-12-15', { freq: 'monthly', interval: 1 }],
      ['2026-12-31', { freq: 'monthly', interval: 1 }],
      ['2026-12-10', { freq: 'monthly', interval: 1, byMonthDay: -1 }],
      ['2026-12-10', { freq: 'monthly', interval: 1, byMonthDay: 30 }],
      ['2026-12-08', { freq: 'monthly', interval: 1, byWeekday: [2], bySetPos: 2 }],
      ['2026-12-31', { freq: 'monthly', interval: 1, byWeekday: [1, 2, 3, 4, 5], bySetPos: -1 }],
      ['2028-02-29', { freq: 'yearly', interval: 1 }],
      ['2026-06-03', { freq: 'yearly', interval: 1, monthOfYear: 6 }],
      ['2026-11-26', { freq: 'yearly', interval: 1, monthOfYear: 11, byWeekday: [4], bySetPos: 4 }],
      ['2026-12-31', { freq: 'monthly', interval: 1, skipMissingDays: true }],
      ['2027-02-28', { freq: 'yearly', interval: 1, monthOfYear: 2, byMonthDay: -1 }],
    ];
    const events = rules.map(([startDate, recurrence], i) =>
      ev({ title: `Serie ${i}`, startDate, startTime: '08:00', recurrence }),
    );
    const { back } = roundtrip(events);
    expect(back).toHaveLength(rules.length);
    rules.forEach(([start, rule], i) => {
      const read = back[i]!;
      expect(read.startDate).toBe(start);
      expect(read.recurrence, `rule ${i}`).toBeDefined();
      expect(days(read.recurrence!, start), `rule ${i}`).toEqual(days(rule, start));
    });
  });

  it('keeps skipped days of a series, timed and all-day', () => {
    const { back } = roundtrip([
      ev({
        title: 'Training',
        startDate: '2026-12-01',
        startTime: '18:00',
        recurrence: { freq: 'weekly', interval: 1 },
        exdates: ['2026-12-22', '2026-12-29'],
      }),
      ev({
        title: 'Müll',
        allDay: true,
        startDate: '2026-12-02',
        recurrence: { freq: 'weekly', interval: 1 },
        exdates: ['2026-12-30'],
      }),
    ]);
    expect(back.map((e) => e.exdates)).toEqual([['2026-12-22', '2026-12-29'], ['2026-12-30']]);
  });

  it('writes reminders as alarms, which the importer passes over', () => {
    const { text, back } = roundtrip([
      ev({
        title: 'Tabletten',
        kind: 'reminder',
        startDate: '2026-12-20',
        startTime: '08:00',
        notify: { enabled: true, minutesBefore: 0, extraMinutes: [60] },
      }),
    ]);
    expect(text).toContain('TRIGGER:PT0M');
    expect(text).toContain('TRIGGER:-PT60M');
    expect(back[0]).not.toHaveProperty('note');
  });

  it('times all-day alarms from the all-day notify time, not from midnight', () => {
    const text = buildIcs(
      [
        ev({
          title: 'Müll',
          allDay: true,
          startDate: '2026-12-20',
          notify: { enabled: true, minutesBefore: 1440 },
        }),
      ],
      'Nemo',
      '08:30',
    );
    // 08:30 the day before = 15 h 30 min before midnight.
    expect(text).toContain('TRIGGER:-PT930M');
  });
});

describe('parseIcs: the clamped month-day form from other apps', () => {
  const read = (rrule: string, start: string) =>
    parseIcs(
      `BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:x\r\nSUMMARY:S\r\nDTSTART;VALUE=DATE:${start}\r\nRRULE:${rrule}\r\nEND:VEVENT\r\nEND:VCALENDAR`,
    ).events[0]!;

  it('reads "the last of Feb 28/29" as Feb 29 in leap years, whatever the start day', () => {
    const e = read('FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=28,29;BYSETPOS=-1', '20270228');
    expect(occurrencesBetween(e.recurrence!, e.startDate, '2027-01-01', '2028-12-31')).toEqual([
      '2027-02-28',
      '2028-02-29',
    ]);
  });

  it('leaves a yearly form without BYMONTH unsupported', () => {
    const e = read('FREQ=YEARLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1', '20261231');
    expect(e.recurrence).toBeUndefined();
  });
});

describe('buildIcs: file format', () => {
  it('uses CRLF, a calendar frame and stable uids', () => {
    const text = buildIcs([ev({ id: 'abc', title: 'A', startDate: '2026-12-21' })], 'Nemo');
    expect(text.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(text.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(text).toContain('UID:abc@nemo');
    expect(text).toContain('DTSTAMP:20261219T100000Z');
    expect(text.replace(/\r\n/g, '')).not.toContain('\n');
  });

  it('folds long lines at 75 octets without splitting a character', () => {
    const line = `SUMMARY:${'ä'.repeat(60)}🙂${'x'.repeat(30)}`;
    const folded = foldLine(line);
    const enc = new TextEncoder();
    for (const part of folded.split('\r\n'))
      expect(enc.encode(part).length).toBeLessThanOrEqual(75);
    expect(folded.replace(/\r\n /g, '')).toBe(line);
    expect(foldLine('SUMMARY:kurz')).toBe('SUMMARY:kurz');
  });

  it('escapes text per RFC 5545', () => {
    expect(escapeText('a;b,c\\d\ne')).toBe('a\\;b\\,c\\\\d\\ne');
  });
});

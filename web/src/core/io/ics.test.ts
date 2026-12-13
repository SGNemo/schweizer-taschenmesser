import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  durationMinutes,
  ICS_NOTE_LIMIT,
  ICS_TEXT_LIMIT,
  MAX_ICS_EVENTS,
  parseIcs,
  parseRrule,
  unfold,
} from './ics';

// Times with Z / TZID are converted to the device's wall clock; pin it so the expectations are stable.
let previousTz: string | undefined;
beforeAll(() => {
  previousTz = process.env.TZ;
  process.env.TZ = 'Europe/Berlin';
});
afterAll(() => {
  if (previousTz === undefined) delete process.env.TZ;
  else process.env.TZ = previousTz;
});

const wrap = (...events: string[]) =>
  ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//test//EN', ...events, 'END:VCALENDAR'].join('\r\n');
const ev = (...lines: string[]) => ['BEGIN:VEVENT', ...lines, 'END:VEVENT'].join('\r\n');

describe('unfold', () => {
  it('joins folded lines', () => {
    expect(unfold('SUMMARY:Ein sehr\r\n  langer Titel\r\nX:1')).toEqual([
      'SUMMARY:Ein sehr langer Titel',
      'X:1',
    ]);
  });
});

describe('parseIcs', () => {
  it('reads a timed event with location, note and escapes', () => {
    const { events, issues } = parseIcs(
      wrap(
        ev(
          'UID:abc-1',
          'SUMMARY:Zahnarzt\\, Dr. Muster',
          'DTSTART:20261012T083000',
          'DTEND:20261012T093000',
          'LOCATION:Musterstraße 1\\; Beispielstadt',
          'DESCRIPTION:Bitte Bonusheft\\nmitbringen',
        ),
      ),
    );
    expect(issues).toEqual([]);
    expect(events).toEqual([
      {
        uid: 'abc-1',
        title: 'Zahnarzt, Dr. Muster',
        allDay: false,
        startDate: '2026-10-12',
        startTime: '08:30',
        endTime: '09:30',
        location: 'Musterstraße 1; Beispielstadt',
        note: 'Bitte Bonusheft\nmitbringen',
      },
    ]);
  });

  it('converts UTC times to the local wall clock (summer and winter time)', () => {
    const { events } = parseIcs(
      wrap(
        ev('SUMMARY:Sommer', 'DTSTART:20260715T100000Z'),
        ev('SUMMARY:Winter', 'DTSTART:20261215T100000Z'),
      ),
    );
    expect(events.map((e) => [e.startDate, e.startTime])).toEqual([
      ['2026-07-15', '12:00'],
      ['2026-12-15', '11:00'],
    ]);
  });

  it('converts TZID times into the local wall clock', () => {
    const { events } = parseIcs(
      wrap(ev('SUMMARY:Call', 'DTSTART;TZID=America/New_York:20261012T090000')),
    );
    expect(events[0]).toMatchObject({ startDate: '2026-10-12', startTime: '15:00' });
  });

  it('keeps floating times and falls back for unknown zones', () => {
    const { events } = parseIcs(
      wrap(
        ev('SUMMARY:Float', 'DTSTART:20261012T140000'),
        ev('SUMMARY:Weird', 'DTSTART;TZID=Mars/Olympus:20261012T140000'),
      ),
    );
    expect(events.map((e) => e.startTime)).toEqual(['14:00', '14:00']);
  });

  it('reads all-day events; DTEND is exclusive', () => {
    const { events } = parseIcs(
      wrap(
        ev('SUMMARY:Ein Tag', 'DTSTART;VALUE=DATE:20261003', 'DTEND;VALUE=DATE:20261004'),
        ev('SUMMARY:Urlaub', 'DTSTART;VALUE=DATE:20261010', 'DTEND;VALUE=DATE:20261017'),
        ev('SUMMARY:Ohne Ende', 'DTSTART;VALUE=DATE:20261020'),
      ),
    );
    expect(events).toEqual([
      { title: 'Ein Tag', allDay: true, startDate: '2026-10-03' },
      { title: 'Urlaub', allDay: true, startDate: '2026-10-10', endDate: '2026-10-16' },
      { title: 'Ohne Ende', allDay: true, startDate: '2026-10-20' },
    ]);
  });

  it('handles multi-day timed events, DURATION and impossible ends', () => {
    const { events } = parseIcs(
      wrap(
        ev('SUMMARY:Reise', 'DTSTART:20261010T180000', 'DTEND:20261012T090000'),
        ev('SUMMARY:Dauer', 'DTSTART:20261011T100000', 'DURATION:PT1H30M'),
        ev('SUMMARY:Rückwärts', 'DTSTART:20261011T100000', 'DTEND:20261011T090000'),
      ),
    );
    expect(events[0]).toMatchObject({ endDate: '2026-10-12', endTime: '09:00' });
    expect(events[1]).toMatchObject({ endTime: '11:30' });
    expect(events[1]!.endDate).toBeUndefined();
    expect(events[2]!.endTime).toBeUndefined();
  });

  it('ignores alarms nested in an event and text outside events', () => {
    const { events } = parseIcs(
      wrap(
        'X-WR-CALNAME:Privat',
        ev(
          'SUMMARY:Mit Alarm',
          'DTSTART:20261012T080000',
          'BEGIN:VALARM',
          'ACTION:DISPLAY',
          'DESCRIPTION:Alarmtext',
          'TRIGGER:-PT15M',
          'END:VALARM',
        ),
      ),
    );
    expect(events).toHaveLength(1);
    expect(events[0]!.note).toBeUndefined();
  });

  it('maps common recurrence rules', () => {
    const { events, issues } = parseIcs(
      wrap(
        ev(
          'SUMMARY:Wöchentlich',
          'DTSTART:20261012T080000',
          'RRULE:FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE;COUNT=10',
        ),
        ev(
          'SUMMARY:Monatlich',
          'DTSTART;VALUE=DATE:20261015',
          'RRULE:FREQ=MONTHLY;BYMONTHDAY=15;UNTIL=20271231',
        ),
        ev('SUMMARY:Jährlich', 'DTSTART;VALUE=DATE:20261101', 'RRULE:FREQ=YEARLY;BYMONTH=11'),
      ),
    );
    expect(issues).toEqual([]);
    expect(events[0]!.recurrence).toEqual({
      freq: 'weekly',
      interval: 2,
      byWeekday: [1, 3],
      count: 10,
    });
    expect(events[1]!.recurrence).toEqual({
      freq: 'monthly',
      interval: 1,
      byMonthDay: 15,
      until: '2027-12-31',
      skipMissingDays: true,
    });
    expect(events[2]!.recurrence).toEqual({
      freq: 'yearly',
      interval: 1,
      monthOfYear: 11,
      skipMissingDays: true,
    });
  });

  it('imports unsupported rules as single events and reports them', () => {
    const { events, issues } = parseIcs(
      wrap(ev('SUMMARY:Montags', 'DTSTART:20261005T080000', 'RRULE:FREQ=MONTHLY;BYDAY=MO')),
    );
    expect(events).toHaveLength(1);
    expect(events[0]!.recurrence).toBeUndefined();
    expect(issues).toEqual([{ code: 'rrule-unsupported', title: 'Montags' }]);
  });

  it('imports the first Monday of the month as a series', () => {
    const { events, issues } = parseIcs(
      wrap(ev('SUMMARY:Erster Montag', 'DTSTART:20261005T080000', 'RRULE:FREQ=MONTHLY;BYDAY=1MO')),
    );
    expect(events[0]!.recurrence).toMatchObject({ byWeekday: [1], bySetPos: 1 });
    expect(issues).toEqual([]);
  });

  it('skips cancelled events and broken dates', () => {
    const { events, issues } = parseIcs(
      wrap(
        ev('SUMMARY:Abgesagt', 'DTSTART:20261012T080000', 'STATUS:CANCELLED'),
        ev('SUMMARY:Kaputt', 'DTSTART:20261332T080000'),
        ev('SUMMARY:Ohne Start'),
      ),
    );
    expect(events).toEqual([]);
    expect(issues.map((i) => i.code)).toEqual(['cancelled', 'invalid', 'invalid']);
  });

  it('uses a placeholder for events without a title and tolerates junk', () => {
    expect(parseIcs(wrap(ev('DTSTART;VALUE=DATE:20261012'))).events[0]!.title).toBe('(ohne Titel)');
    expect(parseIcs('not a calendar')).toEqual({ events: [], issues: [] });
    expect(parseIcs('')).toEqual({ events: [], issues: [] });
  });
});

describe('parseIcs: limits', () => {
  it('keeps at most 5000 events of a feed', () => {
    const many = Array.from({ length: MAX_ICS_EVENTS + 25 }, (_, i) =>
      ev(`UID:e-${i}`, `SUMMARY:Termin ${i}`, 'DTSTART;VALUE=DATE:20261003'),
    );
    const { events, issues } = parseIcs(wrap(...many));
    expect(events).toHaveLength(MAX_ICS_EVENTS);
    expect(events[0]!.uid).toBe('e-0');
    expect(events[MAX_ICS_EVENTS - 1]!.uid).toBe(`e-${MAX_ICS_EVENTS - 1}`);
    expect(issues).toEqual([]);
  });

  it('caps title, location and uid at 500 characters and the note at 2000', () => {
    const long = (n: number) => 'x'.repeat(n);
    const { events } = parseIcs(
      wrap(
        ev(
          `UID:${long(900)}`,
          `SUMMARY:${long(900)}`,
          `LOCATION:${long(900)}`,
          `DESCRIPTION:${long(3000)}`,
          'DTSTART;VALUE=DATE:20261003',
        ),
      ),
    );
    const e = events[0]!;
    expect(e.title).toHaveLength(ICS_TEXT_LIMIT);
    expect(e.location).toHaveLength(ICS_TEXT_LIMIT);
    expect(e.uid).toHaveLength(ICS_TEXT_LIMIT);
    expect(e.note).toHaveLength(ICS_NOTE_LIMIT);
  });

  it('never cuts an emoji in half at the limit (X37)', () => {
    const at = (n: number) => `${'x'.repeat(n - 1)}😀yyy`;
    const { events } = parseIcs(
      wrap(
        ev(
          `SUMMARY:${at(ICS_TEXT_LIMIT)}`,
          `LOCATION:${at(ICS_TEXT_LIMIT)}`,
          `DESCRIPTION:${at(ICS_NOTE_LIMIT)}`,
          'DTSTART;VALUE=DATE:20261003',
        ),
      ),
    );
    const e = events[0]!;
    const lone = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
    for (const text of [e.title, e.location!, e.note!]) expect(lone.test(text)).toBe(false);
    expect(e.title).toBe('x'.repeat(ICS_TEXT_LIMIT - 1));
    const whole = parseIcs(wrap(ev(`SUMMARY:${at(10)}`, 'DTSTART;VALUE=DATE:20261003')));
    expect(whole.events[0]!.title).toBe(`${'x'.repeat(9)}😀yyy`);
  });
});

describe('parseRrule / durationMinutes', () => {
  it('rejects rules the model cannot express', () => {
    expect(parseRrule('FREQ=HOURLY')).toBeUndefined();
    expect(parseRrule('FREQ=MONTHLY;BYSETPOS=1')).toBeUndefined();
    expect(parseRrule('FREQ=MONTHLY;BYMONTHDAY=1,15')).toBeUndefined();
    expect(parseRrule('FREQ=DAILY;INTERVAL=0')).toBeUndefined();
    expect(parseRrule('nonsense')).toBeUndefined();
  });

  it('reads the n-th weekday of a month (BYDAY=-1FR, BYSETPOS)', () => {
    expect(parseRrule('FREQ=MONTHLY;BYDAY=-1FR')).toEqual({
      freq: 'monthly',
      interval: 1,
      byWeekday: [5],
      bySetPos: -1,
      skipMissingDays: true,
    });
    expect(parseRrule('FREQ=MONTHLY;BYDAY=MO,TU,WE,TH,FR;BYSETPOS=-1')).toMatchObject({
      byWeekday: [1, 2, 3, 4, 5],
      bySetPos: -1,
    });
    expect(parseRrule('FREQ=MONTHLY;BYDAY=MO;BYSETPOS=1')).toMatchObject({
      byWeekday: [1],
      bySetPos: 1,
    });
    expect(parseRrule('FREQ=YEARLY;BYMONTH=11;BYDAY=+4TH')).toMatchObject({
      freq: 'yearly',
      monthOfYear: 11,
      byWeekday: [4],
      bySetPos: 4,
    });
  });

  it('rejects n-th weekday forms the model cannot express', () => {
    expect(parseRrule('FREQ=YEARLY;BYDAY=20MO')).toBeUndefined(); // 20th Monday of the year
    expect(parseRrule('FREQ=MONTHLY;BYDAY=1MO,-1FR')).toBeUndefined(); // mixed positions
    expect(parseRrule('FREQ=MONTHLY;BYDAY=1MO,1TU')).toBeUndefined(); // two days a month
    expect(parseRrule('FREQ=WEEKLY;BYDAY=1MO')).toBeUndefined();
    expect(parseRrule('FREQ=MONTHLY;BYDAY=-2FR')).toBeUndefined();
    expect(parseRrule('FREQ=MONTHLY;BYDAY=2TU;BYSETPOS=1')).toBeUndefined();
    expect(parseRrule('FREQ=MONTHLY;BYDAY=FR')).toBeUndefined(); // every Friday of the month
    expect(parseRrule('FREQ=MONTHLY;BYDAY=FR;BYSETPOS=1;BYMONTHDAY=3')).toBeUndefined();
  });

  it('reads ISO durations', () => {
    expect(durationMinutes('PT45M')).toBe(45);
    expect(durationMinutes('P1DT2H')).toBe(1560);
    expect(durationMinutes('P1W')).toBe(10080);
    expect(durationMinutes('-PT5M')).toBe(-5);
    expect(durationMinutes('soon')).toBeUndefined();
  });
});

describe('parseIcs: a start that moves to another local day moves the rule too (X18)', () => {
  const rule = (start: string, rrule: string) =>
    parseIcs(wrap(ev('SUMMARY:Serie', `DTSTART;${start}`, `RRULE:${rrule}`)));

  it('shifts BYDAY by the same days as the start', () => {
    // Monday 19:00 in New York is Tuesday 01:00 in Berlin.
    const later = rule('TZID=America/New_York:20261102T190000', 'FREQ=WEEKLY;BYDAY=MO,SU');
    expect(later.events[0]).toMatchObject({ startDate: '2026-11-03', startTime: '01:00' });
    expect(later.events[0]!.recurrence?.byWeekday).toEqual([1, 2]);
    // Tuesday 05:00 in Tokyo is Monday 21:00 in Berlin.
    const earlier = rule('TZID=Asia/Tokyo:20261103T050000', 'FREQ=WEEKLY;BYDAY=TU,MO');
    expect(earlier.events[0]).toMatchObject({ startDate: '2026-11-02', startTime: '21:00' });
    expect(earlier.events[0]!.recurrence?.byWeekday).toEqual([1, 7]);
    expect(later.issues).toEqual([{ code: 'tzid', title: 'Serie' }]);
  });

  it('shifts BYMONTHDAY, or reports the rule when the shifted day does not exist', () => {
    const ok = rule('TZID=America/New_York:20261115T190000', 'FREQ=MONTHLY;BYMONTHDAY=15');
    expect(ok.events[0]!.startDate).toBe('2026-11-16');
    expect(ok.events[0]!.recurrence?.byMonthDay).toBe(16);
    const bad = rule('TZID=America/New_York:20261031T190000', 'FREQ=MONTHLY;BYMONTHDAY=31');
    expect(bad.events[0]!.startDate).toBe('2026-11-01');
    expect(bad.events[0]!.recurrence).toBeUndefined();
    expect(bad.issues).toEqual([{ code: 'rrule-unsupported', title: 'Serie' }]);
  });

  it('leaves the rule alone when the day stays', () => {
    const same = rule('TZID=America/New_York:20261102T090000', 'FREQ=WEEKLY;BYDAY=MO');
    expect(same.events[0]!.recurrence?.byWeekday).toEqual([1]);
  });
});

describe('parseIcs: EXDATE (X18, X13)', () => {
  it('keeps skipped days of floating, DATE, UTC and TZID values as local days', () => {
    const { events, issues } = parseIcs(
      wrap(
        ev(
          'UID:s1',
          'SUMMARY:Täglich',
          'DTSTART:20261012T080000',
          'RRULE:FREQ=DAILY',
          'EXDATE:20261013T080000,20261015T080000',
          'EXDATE;VALUE=DATE:20261014',
          // 23:30 UTC is 00:30 the next day in Berlin.
          'EXDATE:20261017T233000Z',
          'EXDATE;TZID=America/New_York:20261019T020000',
        ),
      ),
    );
    expect(events[0]!.exdates).toEqual([
      '2026-10-13',
      '2026-10-14',
      '2026-10-15',
      '2026-10-18',
      '2026-10-19',
    ]);
    expect(issues).toEqual([]);
  });

  it('reports unreadable values, drops days before the start and ignores EXDATE without a series', () => {
    const { events, issues } = parseIcs(
      wrap(
        ev(
          'SUMMARY:Serie',
          'DTSTART:20261012T080000',
          'RRULE:FREQ=DAILY',
          'EXDATE:kaputt,20261001T080000,20261013T080000',
        ),
        ev('SUMMARY:Einzeln', 'DTSTART:20261012T080000', 'EXDATE:20261012T080000'),
      ),
    );
    expect(events[0]!.exdates).toEqual(['2026-10-13']);
    expect(events[1]!.exdates).toBeUndefined();
    expect(issues).toEqual([{ code: 'exdate', title: 'Serie' }]);
  });
});

describe('parseIcs: RECURRENCE-ID overrides', () => {
  it('skips the original day in the series and keeps the moved occurrence as its own event', () => {
    const { events, issues } = parseIcs(
      wrap(
        // The override may come first.
        ev(
          'UID:team',
          'SUMMARY:Team (verschoben)',
          'RECURRENCE-ID:20261019T090000',
          'DTSTART:20261020T100000',
          'DTEND:20261020T110000',
        ),
        ev('UID:team', 'SUMMARY:Team', 'DTSTART:20261012T090000', 'RRULE:FREQ=WEEKLY'),
      ),
    );
    expect(events).toHaveLength(2);
    expect(events[0]).toMatchObject({ uid: 'team', exdates: ['2026-10-19'] });
    expect(events[1]).toEqual({
      uid: 'team#20261019T090000',
      title: 'Team (verschoben)',
      allDay: false,
      startDate: '2026-10-20',
      startTime: '10:00',
      endTime: '11:00',
    });
    expect(issues).toEqual([{ code: 'override', title: 'Team (verschoben)' }]);
  });

  it('a cancelled occurrence only skips the day; an orphan override shows once', () => {
    const { events, issues } = parseIcs(
      wrap(
        ev('UID:yoga', 'SUMMARY:Yoga', 'DTSTART:20261012T180000', 'RRULE:FREQ=WEEKLY'),
        ev(
          'UID:yoga',
          'SUMMARY:Yoga',
          'RECURRENCE-ID:20261026T180000',
          'DTSTART:20261026T180000',
          'STATUS:CANCELLED',
        ),
        ev(
          'UID:other',
          'SUMMARY:Fremd',
          'RECURRENCE-ID:20261013T080000',
          'DTSTART:20261014T080000',
        ),
      ),
    );
    expect(events.map((e) => e.title)).toEqual(['Yoga', 'Fremd']);
    expect(events[0]!.exdates).toEqual(['2026-10-26']);
    expect(events[1]!.uid).toBe('other#20261013T080000');
    expect(issues).toEqual([{ code: 'override', title: 'Fremd' }]);
  });
});

describe('parseIcs: series in another zone (X18)', () => {
  it('says so when the zone changes clocks on other days than the device', () => {
    const ny = parseIcs(
      wrap(
        ev('SUMMARY:Call', 'DTSTART;TZID=America/New_York:20261012T090000', 'RRULE:FREQ=WEEKLY'),
      ),
    );
    expect(ny.issues).toEqual([{ code: 'tzid', title: 'Call' }]);
    const utc = parseIcs(wrap(ev('SUMMARY:UTC', 'DTSTART:20261012T090000Z', 'RRULE:FREQ=DAILY')));
    expect(utc.issues).toEqual([{ code: 'tzid', title: 'UTC' }]);
  });

  it('stays quiet for the same rules, single events, all-day and floating series', () => {
    const { issues } = parseIcs(
      wrap(
        ev('SUMMARY:Wien', 'DTSTART;TZID=Europe/Vienna:20261012T090000', 'RRULE:FREQ=WEEKLY'),
        ev('SUMMARY:Einmal', 'DTSTART;TZID=America/New_York:20261012T090000'),
        ev('SUMMARY:Ganztag', 'DTSTART;VALUE=DATE:20261012', 'RRULE:FREQ=WEEKLY'),
        ev('SUMMARY:Lokal', 'DTSTART:20261012T090000', 'RRULE:FREQ=WEEKLY'),
      ),
    );
    expect(issues).toEqual([]);
  });
});

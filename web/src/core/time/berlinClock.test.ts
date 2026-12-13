import { describe, expect, it } from 'vitest';
import { clockDate } from '@/modules/weather/components/parts';
import { viewTitle, weekNumberOf, weekTitleShort } from '@/modules/calendar/views';
import { birthdaysInRange, daysUntil, nextBirthday, ageOn } from '@/modules/people/logic';
import { dateTimeFormat } from '@/core/i18n/format';
import { toEpoch } from './dates';

// vitest.config.ts pins TZ=Europe/Berlin for the whole run; these cases rely on its clock changes.
const H = 3_600_000;
const local = (at: number) => {
  const d = new Date(at);
  return `${d.getDate()}.${d.getMonth() + 1}. ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
};

describe('the test run uses one wall clock', () => {
  it('is Europe/Berlin, winter +1 and summer +2', () => {
    expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe('Europe/Berlin');
    expect(new Date(2026, 0, 15).getTimezoneOffset()).toBe(-60);
    expect(new Date(2026, 6, 15).getTimezoneOffset()).toBe(-120);
  });
});

describe('toEpoch at the clock changes', () => {
  it('29 March: the night is one hour short, 02:30 does not exist and lands at 03:30', () => {
    expect(toEpoch('2026-03-29', '03:00') - toEpoch('2026-03-29', '01:00')).toBe(H);
    expect(toEpoch('2026-03-29', '12:00') - toEpoch('2026-03-28', '12:00')).toBe(23 * H);
    expect(local(toEpoch('2026-03-29', '02:30'))).toBe('29.3. 3:30');
    expect(toEpoch('2026-03-29', '00:00')).toBe(Date.UTC(2026, 2, 28, 23));
    expect(toEpoch('2026-03-29', '03:00')).toBe(Date.UTC(2026, 2, 29, 1));
  });

  it('25 October: the night is one hour long, 02:30 takes the first (summer) pass', () => {
    expect(toEpoch('2026-10-25', '04:00') - toEpoch('2026-10-25', '01:00')).toBe(4 * H);
    expect(toEpoch('2026-10-25', '12:00') - toEpoch('2026-10-24', '12:00')).toBe(25 * H);
    expect(toEpoch('2026-10-25', '02:30')).toBe(Date.UTC(2026, 9, 25, 0, 30));
    expect(toEpoch('2026-10-25', '03:00')).toBe(Date.UTC(2026, 9, 25, 2));
  });
});

describe('week numbers at the year change', () => {
  it('2026 has a KW 53, Monday start', () => {
    expect(weekNumberOf('2026-12-28', 1)).toBe('53');
    expect(weekNumberOf('2027-01-04', 1)).toBe('01');
    expect(viewTitle('week', '2027-01-01', 1)).toBe('KW 53 · 28. Dez. – 3. Jan. 2027');
  });

  it('Sunday start names the week by its Monday, also across New Year', () => {
    // Sun 27 Dec 2026 – Sat 2 Jan 2027: its Monday (28 Dec) is in KW 53.
    expect(weekNumberOf('2026-12-27', 7)).toBe('53');
    expect(viewTitle('week', '2027-01-02', 7)).toBe('KW 53 · 27. Dez. – 2. Jan. 2027');
    // Sun 3 Jan 2027 opens KW 1, although ISO puts that Sunday itself in KW 53.
    expect(weekNumberOf('2027-01-03', 7)).toBe('01');
    expect(weekTitleShort('2027-01-03', 7)).toMatch(/^KW 1 · /);
    // A year without KW 53: Sun 28 Dec 2025 starts KW 1 of 2026.
    expect(weekNumberOf('2025-12-28', 7)).toBe('01');
    expect(viewTitle('week', '2025-12-31', 7)).toBe('KW 01 · 28. Dez. – 3. Jan. 2026');
  });

  it('the Sunday-first week holding the clock change keeps seven days', () => {
    expect(viewTitle('week', '2026-03-29', 7)).toBe('KW 14 · 29. März – 4. Apr. 2026');
    expect(viewTitle('week', '2026-10-25', 7)).toBe('KW 44 · 25. Okt. – 31. Okt. 2026');
  });
});

describe('weather hour labels at the clock change', () => {
  const hhmm = dateTimeFormat({ hour: '2-digit', minute: '2-digit' });
  const hh = dateTimeFormat({ hour: '2-digit' });

  it('a place-local 02:00 on 29 March stays 02:00 (the device clock skips that hour)', () => {
    expect(hhmm.format(clockDate('2026-03-29T02:00'))).toBe('02:00');
    expect(hh.format(clockDate('2026-03-29T02:00'))).toBe('02 Uhr');
    expect(hhmm.format(clockDate('2026-03-29T03:00'))).toBe('03:00');
  });

  it('the repeated hour on 25 October and an ordinary hour keep their labels', () => {
    expect(hhmm.format(clockDate('2026-10-25T02:00'))).toBe('02:00');
    expect(hhmm.format(clockDate('2026-10-25T03:00'))).toBe('03:00');
    expect(hhmm.format(clockDate('2026-07-01T14:00'))).toBe('14:00');
  });
});

describe('birthdays on 29 February and in a future year', () => {
  const leap = { month: 2, day: 29, year: 2000 } as const;

  it('29 February: the 28th in common years, the 29th in leap years', () => {
    expect(nextBirthday(leap, '2026-12-13')).toBe('2027-02-28');
    expect(nextBirthday(leap, '2027-03-01')).toBe('2028-02-29');
    expect(nextBirthday(leap, '2028-02-29')).toBe('2028-02-29');
    expect(daysUntil(leap, '2027-03-01')).toBe(365);
    // 2100 is no leap year.
    expect(nextBirthday(leap, '2100-01-01')).toBe('2100-02-28');
    expect(birthdaysInRange(leap, '2027-01-01', '2028-12-31')).toEqual([
      '2027-02-28',
      '2028-02-29',
    ]);
  });

  it('a birth year in the future: the next birthday is the birth date, never earlier', () => {
    const due = { month: 3, day: 1, year: 2028 };
    expect(nextBirthday(due, '2026-12-13')).toBe('2028-03-01');
    expect(ageOn(due, nextBirthday(due, '2026-12-13'))).toBe(0);
    expect(daysUntil(due, '2027-03-01')).toBe(366);
    expect(nextBirthday(due, '2028-03-02')).toBe('2029-03-01');
    expect(nextBirthday({ month: 2, day: 29, year: 2028 }, '2026-12-13')).toBe('2028-02-29');
  });
});

import { describe, expect, it } from 'vitest';
import { calendarLink, hourInWork, meetingDraft, planDay, type PlannerRow } from '../planner';
import { migrations } from '../migrations';
import { placeSchema } from '../schema';

const work = { from: 9, to: 17 };
const berlin: PlannerRow = { label: 'Hier', zone: 'Europe/Berlin', work };
const newYork: PlannerRow = { label: 'New York', zone: 'America/New_York', work };
const pune: PlannerRow = { label: 'Pune', zone: 'Asia/Kolkata', work };
const tokyo: PlannerRow = { label: 'Tokio', zone: 'Asia/Tokyo', work };

const fitting = (date: string, rows: PlannerRow[]) =>
  planDay(date, 'Europe/Berlin', rows)
    .filter((s) => s.fitsAll)
    .map((s) => s.time);

describe('hourInWork', () => {
  it('needs the whole hour inside the window', () => {
    expect(hourInWork(9 * 60, work)).toBe(true);
    expect(hourInWork(16 * 60, work)).toBe(true);
    expect(hourInWork(16 * 60 + 30, work)).toBe(false); // 16:30–17:30 runs over the end
    expect(hourInWork(8 * 60 + 30, work)).toBe(false);
  });

  it('a night shift runs over midnight', () => {
    const night = { from: 22, to: 6 };
    expect(hourInWork(22 * 60, night)).toBe(true);
    expect(hourInWork(23 * 60, night)).toBe(true);
    expect(hourInWork(2 * 60, night)).toBe(true);
    expect(hourInWork(5 * 60, night)).toBe(true);
    expect(hourInWork(6 * 60, night)).toBe(false);
    expect(hourInWork(12 * 60, night)).toBe(false);
  });
});

describe('planDay', () => {
  it('a plain winter day has 24 hours; Berlin and New York share 15–17 here', () => {
    const slots = planDay('2026-01-15', 'Europe/Berlin', [berlin, newYork]);
    expect(slots).toHaveLength(24);
    expect(slots[15]!.cells[1]).toMatchObject({ time: '09:00', date: '2026-01-15', dayDiff: 0 });
    expect(fitting('2026-01-15', [berlin, newYork])).toEqual(['15:00', '16:00']);
  });

  it('in the week only New York switched to summer time, one more hour fits', () => {
    // 15 March 2026: New York UTC−4 (since 8 March), Berlin still UTC+1 (until 29 March).
    expect(fitting('2026-03-15', [berlin, newYork])).toEqual(['14:00', '15:00', '16:00']);
  });

  it('the day Berlin switches has 23 hours, the day it switches back 25', () => {
    const spring = planDay('2026-03-29', 'Europe/Berlin', [berlin]);
    expect(spring).toHaveLength(23);
    expect(spring.map((s) => s.time)).not.toContain('02:00');
    const autumn = planDay('2026-10-25', 'Europe/Berlin', [berlin]);
    expect(autumn).toHaveLength(25);
    expect(autumn.filter((s) => s.time === '02:00')).toHaveLength(2);
  });

  it('half hours like India: 9:00 here is 13:30 there, and the hour must fit whole', () => {
    const slots = planDay('2026-01-15', 'Europe/Berlin', [berlin, pune]);
    expect(slots[9]!.cells[1]!.time).toBe('13:30');
    // Pune 9–17 = 4:30–12:30 here: 9:00–11:00 fit with Berlin, 12:00 (16:30–17:30 there) not.
    expect(fitting('2026-01-15', [berlin, pune])).toEqual(['09:00', '10:00', '11:00']);
  });

  it('the day change: late here is already the next morning in Tokyo', () => {
    const slots = planDay('2026-01-15', 'Europe/Berlin', [berlin, tokyo]);
    expect(slots[23]!.cells[1]).toMatchObject({ time: '07:00', date: '2026-01-16', dayDiff: 1 });
    // Tokyo 9–17 is 1–9 here: no overlap; working until 18 there, 9:00 here fits.
    expect(fitting('2026-01-15', [berlin, tokyo])).toEqual([]);
    expect(fitting('2026-01-15', [berlin, { ...tokyo, work: { from: 9, to: 18 } }])).toEqual([
      '09:00',
    ]);
  });

  it('nothing to plan without rows', () => {
    expect(fitting('2026-01-15', [])).toEqual([]);
    expect(planDay('kein Datum', 'Europe/Berlin', [berlin])).toEqual([]);
  });
});

describe('hand-over to the calendar', () => {
  it('one hour on the own clock, the title encoded', () => {
    const [slot] = planDay('2026-01-15', 'Europe/Berlin', [berlin]).slice(15, 16);
    const draft = meetingDraft(slot!, 'Europe/Berlin');
    expect(draft).toEqual({ date: '2026-01-15', time: '15:00', endTime: '16:00' });
    expect(calendarLink(draft, 'Besprechung: Tokio, New York')).toBe(
      '/calendar?new=1&date=2026-01-15&time=15%3A00&end=16%3A00&title=Besprechung%3A+Tokio%2C+New+York',
    );
  });

  it('the last hour of the day gets no end time (it would be the next day)', () => {
    const last = planDay('2026-01-15', 'Europe/Berlin', [berlin]).at(-1)!;
    expect(meetingDraft(last, 'Europe/Berlin')).toEqual({ date: '2026-01-15', time: '23:00' });
  });
});

describe('working hours on the place', () => {
  it('default 9–17; equal start and end refused', () => {
    expect(placeSchema.parse({ label: 'A', zone: 'Asia/Tokyo' })).toMatchObject({
      workFrom: 9,
      workTo: 17,
    });
    expect(
      placeSchema.safeParse({ label: 'A', zone: 'Asia/Tokyo', workFrom: 8, workTo: 8 }).success,
    ).toBe(false);
    expect(
      placeSchema.safeParse({ label: 'A', zone: 'Asia/Tokyo', workFrom: 22, workTo: 6 }).success,
    ).toBe(true);
  });

  it('migration 2 gives every stored place 9–17 and keeps set hours', () => {
    const rows: Record<string, unknown>[] = [
      { label: 'A', zone: 'Asia/Tokyo' },
      { label: 'B', zone: 'Asia/Tokyo', workFrom: 7, workTo: 15 },
    ];
    const ctx = {
      forEachRecord: (_c: string, fn: (r: Record<string, unknown>) => Record<string, unknown>) => {
        rows.forEach((r, i) => (rows[i] = { ...r, ...fn(r) }));
        return Promise.resolve();
      },
    };
    void migrations![2]!(ctx as never);
    expect(rows[0]).toMatchObject({ workFrom: 9, workTo: 17 });
    expect(rows[1]).toMatchObject({ workFrom: 7, workTo: 15 });
  });
});

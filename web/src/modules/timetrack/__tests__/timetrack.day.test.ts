import { describe, expect, it } from 'vitest';
import { toEpoch } from '@/core/time/dates';
import { dayLayout, gapPick } from '../components/TimerHead';
import { weekDays } from '../components/Report';

const DAY = '2026-11-03'; // a Tuesday
const at = (time: string, day = DAY) => toEpoch(day, time);
const ses = (id: string, over: Record<string, unknown> = {}) =>
  ({ id, date: DAY, startTime: '09:00', breakMin: 0, ...over }) as never;

describe('dayLayout', () => {
  it('spans at least 08–18 and shows the block in minutes', () => {
    const l = dayLayout([ses('a', { startTime: '09:00', endTime: '10:30' })], DAY, at('12:00'));
    expect(l.from).toBe(8);
    expect(l.to).toBe(18);
    expect(l.blocks).toEqual([{ id: 'a', start: 540, end: 630, running: false }]);
  });
  it('widens for an early start and a late end', () => {
    const l = dayLayout(
      [
        ses('a', { startTime: '06:30', endTime: '07:00' }),
        ses('b', { startTime: '19:00', endTime: '20:00' }),
      ],
      DAY,
      at('20:00'),
    );
    expect(l.from).toBe(6);
    expect(l.to).toBe(21);
  });
  it('lets a running session end at now', () => {
    const l = dayLayout([ses('a', { startTime: '09:00' })], DAY, at('11:20'));
    expect(l.blocks[0]).toMatchObject({ start: 540, end: 680, running: true });
    expect(l.now).toBe(680);
  });
  it('clamps a night shift to midnight', () => {
    const l = dayLayout(
      [ses('a', { startTime: '22:00', endDate: '2026-11-04', endTime: '02:00' })],
      DAY,
      at('23:00', '2026-11-04'),
    );
    expect(l.blocks[0]!.end).toBe(24 * 60);
    expect(l.to).toBe(24);
    expect(l.now).toBeUndefined();
  });
  it('finds gaps of 15 minutes or more before now only', () => {
    const l = dayLayout(
      [
        ses('a', { startTime: '09:00', endTime: '10:00' }),
        ses('b', { startTime: '11:00', endTime: '12:00' }),
      ],
      DAY,
      at('13:00'),
    );
    expect(l.gaps).toEqual([
      { start: 480, end: 540 },
      { start: 600, end: 660 },
      { start: 720, end: 780 },
    ]);
  });
  it('leaves no gap after a running block, also when it is paused', () => {
    const l = dayLayout(
      [ses('a', { startTime: '09:00', pausedDate: DAY, pausedAt: '10:00' })],
      DAY,
      at('12:00'),
    );
    expect(l.gaps).toEqual([{ start: 480, end: 540 }]);
  });
  it('rounds "now" down to the minute, and a final gap ends there', () => {
    const l = dayLayout(
      [ses('a', { startTime: '08:00', endTime: '09:00' })],
      DAY,
      at('10:07') + 45_000,
    );
    expect(l.now).toBe(607);
    expect(l.gaps).toEqual([{ start: 540, end: 607 }]);
  });
  it('has no gap after now, nor under 15 minutes, nor between touching blocks', () => {
    const l = dayLayout(
      [
        ses('a', { startTime: '08:00', endTime: '09:00' }),
        ses('b', { startTime: '09:00', endTime: '10:00' }),
        ses('c', { startTime: '10:10', endTime: '11:00' }),
      ],
      DAY,
      at('11:00'),
    );
    expect(l.gaps).toEqual([]);
    expect(dayLayout([], DAY, at('09:00')).gaps).toEqual([{ start: 480, end: 540 }]);
  });
});

describe('gapPick', () => {
  const gap = { start: 9 * 60, end: 13 * 60 };
  it('rounds down to the quarter hour and adds an hour', () => {
    expect(gapPick(gap, 10 * 60 + 37)).toEqual({ start: 10 * 60 + 30, end: 11 * 60 + 30 });
  });
  it('never starts before the gap', () => {
    expect(gapPick({ start: 9 * 60 + 5, end: 13 * 60 }, 9 * 60 + 10).start).toBe(9 * 60 + 5);
  });
  it('never passes the gap end', () => {
    expect(gapPick({ start: 9 * 60, end: 9 * 60 + 40 }, 9 * 60 + 20)).toEqual({
      start: 9 * 60 + 15,
      end: 9 * 60 + 40,
    });
  });
  it('still gives at least 15 minutes on a click in the last quarter hour', () => {
    const p = gapPick(gap, 12 * 60 + 55);
    expect(p).toEqual({ start: 12 * 60 + 45, end: 13 * 60 });
    expect(p.end - p.start).toBeGreaterThanOrEqual(15);
  });
});

describe('weekDays', () => {
  const sessions = [
    ses('a', { date: '2026-11-02', jobId: 'j1', startTime: '09:00', endTime: '10:00' }),
    ses('b', { date: '2026-11-02', jobId: 'j2', startTime: '10:00', endTime: '12:00' }),
    ses('c', { date: '2026-11-02', startTime: '13:00', endTime: '13:30' }),
    ses('d', { date: '2026-11-02', jobId: 'j1', startTime: '14:00', endTime: '14:30' }),
    ses('e', { date: '2026-11-01', jobId: 'j1', startTime: '09:00', endTime: '10:00' }),
  ];
  const now = at('18:00');
  it('gives seven days from Monday', () => {
    const w = weekDays(sessions, DAY, 1, now);
    expect(w).toHaveLength(7);
    expect(w[0]!.date).toBe('2026-11-02');
    expect(w[6]!.date).toBe('2026-11-08');
  });
  it('gives seven days from Sunday', () => {
    const w = weekDays(sessions, DAY, 7, now);
    expect(w[0]!.date).toBe('2026-11-01');
    expect(w[6]!.date).toBe('2026-11-07');
    expect(w[0]!.minutes).toBe(60);
  });
  it('sums per project, largest first, jobless under the empty key', () => {
    const mon = weekDays(sessions, DAY, 1, now)[0]!;
    expect(mon.minutes).toBe(240);
    expect(mon.parts).toEqual([
      { key: 'j2', minutes: 120 },
      { key: 'j1', minutes: 90 },
      { key: '', minutes: 30 },
    ]);
    expect(weekDays(sessions, DAY, 1, now)[1]!.parts).toEqual([]);
  });
});

describe('dayLayout on the days of the clock change (Europe/Berlin)', () => {
  it.each(['2026-03-29', '2026-10-25'])('%s: the bar follows the clock on the wall', (day) => {
    const l = dayLayout(
      [ses('a', { date: day, startTime: '09:00', endTime: '10:30' })],
      day,
      at('12:00', day),
    );
    expect(l.now).toBe(12 * 60);
    expect(l.blocks[0]).toMatchObject({ start: 9 * 60, end: 10 * 60 + 30 });
    expect(dayLayout([], day, at('23:30', day)).now).toBe(23 * 60 + 30);
  });
});

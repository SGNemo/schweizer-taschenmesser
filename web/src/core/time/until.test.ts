import { describe, expect, it } from 'vitest';
import { minutesUntil, nextToday, untilLabel } from './until';

describe('time until the next appointment', () => {
  it('computes minutes between two local times', () => {
    expect(minutesUntil('2026-10-02', '10:00', '13:00')).toBe(180);
    expect(minutesUntil('2026-10-02', '10:40', '13:00')).toBe(140);
    expect(minutesUntil('2026-10-02', '13:00', '13:00')).toBe(0);
    expect(minutesUntil('2026-10-02', '14:00', '13:00')).toBe(-60);
  });

  it('counts the hour the clocks change (Europe/Berlin)', () => {
    const before = process.env.TZ;
    process.env.TZ = 'Europe/Berlin';
    try {
      // 29 March 2026: 02:00 → 03:00, one hour less; 25 October 2026: 03:00 → 02:00, one hour more.
      expect(minutesUntil('2026-03-29', '01:30', '04:00')).toBe(90);
      expect(minutesUntil('2026-10-25', '01:30', '04:00')).toBe(210);
    } finally {
      if (before === undefined) delete process.env.TZ;
      else process.env.TZ = before;
    }
  });

  it('labels it for people', () => {
    expect(untilLabel(0)).toBe('jetzt');
    expect(untilLabel(-5)).toBe('jetzt');
    expect(untilLabel(1)).toBe('in 1 Min');
    expect(untilLabel(45)).toBe('in 45 Min');
    expect(untilLabel(60)).toBe('in 1 Std');
    expect(untilLabel(80)).toBe('in 1 Std 20');
    expect(untilLabel(185)).toBe('in 3 Std 5');
  });

  it('picks the first open timed item after now', () => {
    const items = [
      { title: 'Ganztägig', allDay: true, kind: 'event' },
      { title: 'Vorbei', time: '08:00', allDay: false, kind: 'event' },
      { title: 'Später', time: '15:30', allDay: false, kind: 'event' },
      { title: 'Friseur', time: '13:00', allDay: false, kind: 'event' },
      { title: 'Erledigt', time: '11:00', allDay: false, kind: 'reminder', done: true },
    ];
    expect(nextToday(items, '10:00')?.title).toBe('Friseur');
    expect(nextToday(items, '14:00')?.title).toBe('Später');
    expect(nextToday(items, '16:00')).toBeUndefined();
  });

  it('a planned work session (`kind: plan`) is no appointment', () => {
    const items = [
      { title: 'Steuer', kind: 'plan', time: '11:00', allDay: false },
      { title: 'Zahnarzt', kind: 'event', time: '12:00', allDay: false },
    ];
    expect(nextToday(items, '10:00')?.title).toBe('Zahnarzt');
  });
});

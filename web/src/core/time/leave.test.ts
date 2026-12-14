import { describe, expect, it } from 'vitest';
import { fitStep, leaveClock, leaveLead, leaveState, pickFitting } from '@/core/time/leave';

describe('„Losgehen“: when to leave', () => {
  it('is the start minus travel time and buffer', () => {
    expect(leaveLead(25, 10)).toBe(35);
    expect(leaveClock('14:00', 25, 10)).toBe('13:25');
    expect(leaveClock('09:05', 5, 0)).toBe('09:00');
  });

  it('wraps past midnight', () => {
    expect(leaveClock('00:20', 30, 10)).toBe('23:40');
  });
});

describe('„Losgehen“: waiting and going', () => {
  it('waits until the leave time and counts down to it', () => {
    expect(leaveState('12:45', '14:00', 25, 10)).toEqual({
      phase: 'wait',
      leaveAt: '13:25',
      minutes: 40,
    });
  });

  it('says go from the leave time until the start, counting to the start', () => {
    expect(leaveState('13:25', '14:00', 25, 10)).toEqual({
      phase: 'go',
      leaveAt: '13:25',
      minutes: 35,
    });
    expect(leaveState('13:59', '14:00', 25, 10)?.phase).toBe('go');
  });

  it('is over once the appointment has started', () => {
    expect(leaveState('14:00', '14:00', 25, 10)).toBeUndefined();
    expect(leaveState('15:00', '14:00', 25, 10)).toBeUndefined();
  });
});

describe('„Passt noch rein“', () => {
  it('names the longest usual step that fits, nothing under five minutes', () => {
    expect(fitStep(4)).toBeUndefined();
    expect(fitStep(5)).toBe(5);
    expect(fitStep(29)).toBe(15);
    expect(fitStep(45)).toBe(30);
    expect(fitStep(200)).toBe(60);
  });

  it('offers one open task with an estimate that fits: priority first, then the best use of the time', () => {
    const items = [
      { title: 'Ohne Schätzung' },
      { title: 'Zu lang', durationMin: 60 },
      { title: 'Kurz', durationMin: 5 },
      { title: 'Passt', durationMin: 30 },
      { title: 'Erledigt', durationMin: 15, done: true },
      { title: 'Feste Zeit', durationMin: 15, fixed: { from: '18:00' } },
      { title: 'Routine', durationMin: 15, recurring: true as const },
    ];
    expect(pickFitting(items, 40)?.title).toBe('Passt');
    expect(
      pickFitting([...items, { title: 'Wichtig', durationMin: 5, priority: 3 as const }], 40)
        ?.title,
    ).toBe('Wichtig');
    expect(pickFitting(items, 4)).toBeUndefined();
  });
});

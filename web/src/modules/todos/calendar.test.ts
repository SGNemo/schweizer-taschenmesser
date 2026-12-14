import { describe, expect, it } from 'vitest';
import { calendarDate } from './calendar';

const D = '2026-12-02';

describe('calendarDate (QA round 7, Ü14: "Heute" from the plan)', () => {
  it('puts an open task the plan laid on another day on that day', () => {
    expect(calendarDate({ dueDate: '2026-12-02', plannedFor: '2026-12-14', done: false }, D)).toBe(
      '2026-12-14',
    );
  });
  it('keeps the due date without a plan day, and for a done task', () => {
    expect(calendarDate({ dueDate: '2026-12-02', done: false }, D)).toBe('2026-12-02');
    expect(calendarDate({ dueDate: '2026-12-02', plannedFor: '2026-12-14', done: true }, D)).toBe(
      '2026-12-02',
    );
  });
  it('gives no day to a task without a due date (it never was on the calendar)', () => {
    expect(calendarDate({ plannedFor: '2026-12-14', done: false }, D)).toBeUndefined();
  });
  it('a plan day that has passed counts as today, as the plan reads it', () => {
    expect(calendarDate({ dueDate: '2026-11-20', plannedFor: '2026-11-30', done: false }, D)).toBe(
      D,
    );
  });
  it('a plan that pulls a task forward leaves it on its deadline', () => {
    expect(calendarDate({ dueDate: '2026-12-10', plannedFor: '2026-12-03', done: false }, D)).toBe(
      '2026-12-10',
    );
  });
});

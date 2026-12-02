import { describe, expect, it } from 'vitest';
import { calendarDate } from './calendar';

describe('calendarDate (QA round 7, Ü14: "Heute" from the plan)', () => {
  it('puts an open task the plan laid on another day on that day', () => {
    expect(calendarDate({ dueDate: '2026-12-02', plannedFor: '2026-12-14', done: false })).toBe(
      '2026-12-14',
    );
  });
  it('keeps the due date without a plan day, and for a done task', () => {
    expect(calendarDate({ dueDate: '2026-12-02', done: false })).toBe('2026-12-02');
    expect(calendarDate({ dueDate: '2026-12-02', plannedFor: '2026-12-14', done: true })).toBe(
      '2026-12-02',
    );
  });
  it('gives no day to a task without a due date (it never was on the calendar)', () => {
    expect(calendarDate({ plannedFor: '2026-12-14', done: false })).toBeUndefined();
  });
});

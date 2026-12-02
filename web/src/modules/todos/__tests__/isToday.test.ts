import { describe, expect, it } from 'vitest';
import { isToday, listDate } from '../views';

const DAY = '2026-12-02';
const open = { done: false };

describe('one „heute“ (QA 7 Ü6/T3)', () => {
  it('counts due today and planned today, never a passed due date or a later day', () => {
    expect(isToday({ ...open, dueDate: DAY }, DAY)).toBe(true);
    expect(isToday({ ...open, plannedFor: DAY }, DAY)).toBe(true);
    expect(isToday({ ...open, plannedFor: DAY, dueDate: '2026-12-09' }, DAY)).toBe(true);
    expect(isToday({ ...open, dueDate: '2026-11-20' }, DAY)).toBe(false);
    // laid on today on purpose (board, „+ für heute“, the planner) beats the old due date
    expect(isToday({ ...open, dueDate: '2026-11-20', plannedFor: DAY }, DAY)).toBe(true);
    expect(isToday({ ...open, dueDate: '2026-11-20', plannedFor: '2026-11-30' }, DAY)).toBe(false);
    expect(isToday({ ...open, dueDate: '2026-12-03' }, DAY)).toBe(false);
    expect(isToday({ ...open, someday: true, dueDate: DAY }, DAY)).toBe(false);
    expect(isToday({ done: true, dueDate: DAY }, DAY)).toBe(false);
  });

  it('with the planner, a later day it set wins over today', () => {
    const moved = {
      ...open,
      dueDate: DAY,
      plannedFor: '2026-12-04',
      planMark: { date: '2026-12-04', order: 0 },
    };
    expect(isToday(moved, DAY, true)).toBe(false);
    expect(listDate(moved, DAY, true)).toBe('2026-12-04');
  });

  it('groups a row by the same rule: today, the passed date, or its later day', () => {
    expect(listDate({ ...open, plannedFor: DAY }, DAY)).toBe(DAY);
    expect(listDate({ ...open, dueDate: '2026-11-20' }, DAY)).toBe('2026-11-20');
    expect(listDate({ ...open, dueDate: '2026-12-09' }, DAY)).toBe('2026-12-09');
    expect(listDate({ ...open }, DAY)).toBeUndefined();
  });
});

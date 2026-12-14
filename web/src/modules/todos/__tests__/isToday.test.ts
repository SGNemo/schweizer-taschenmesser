import { describe, expect, it } from 'vitest';
import { pickNext } from '../next';
import { dueMark, isLaterInPlan, isToday, listDate, viewOf } from '../views';

const DAY = '2026-12-02';
const open = { done: false };
/** A thing the planner put on `date` (its own mark matches the date). */
const placed = (date: string) => ({ plannedFor: date, planMark: { date, order: 0 } });

describe('one „heute“ (QA 7 Ü6/T3, QA 8 H1)', () => {
  it('counts planned today, due today and overdue; never a later day, „Irgendwann“ or done', () => {
    expect(isToday({ ...open, dueDate: DAY }, DAY)).toBe(true);
    expect(isToday({ ...open, plannedFor: DAY }, DAY)).toBe(true);
    expect(isToday({ ...open, plannedFor: DAY, dueDate: '2026-12-09' }, DAY)).toBe(true);
    // QA 8 H1 (decision 2026-12-09): a passed deadline is today's matter, not „Wartet noch“
    expect(isToday({ ...open, dueDate: '2026-11-20' }, DAY)).toBe(true);
    expect(isToday({ ...open, dueDate: '2026-11-20', plannedFor: DAY }, DAY)).toBe(true);
    expect(isToday({ ...open, dueDate: '2026-11-20', plannedFor: '2026-11-30' }, DAY)).toBe(true);
    // a person's own later day does not hold a passed deadline back either
    expect(isToday({ ...open, dueDate: '2026-11-20', plannedFor: '2026-12-05' }, DAY)).toBe(true);
    expect(isToday({ ...open, dueDate: '2026-12-03' }, DAY)).toBe(false);
    expect(isToday({ ...open, someday: true, dueDate: DAY }, DAY)).toBe(false);
    expect(isToday({ ...open, someday: true, dueDate: '2026-11-20' }, DAY)).toBe(false);
    expect(isToday({ done: true, dueDate: DAY }, DAY)).toBe(false);
  });

  it('a plan rest (laid on an earlier day) is still today', () => {
    expect(isToday({ ...open, plannedFor: '2026-11-30' }, DAY)).toBe(true);
    expect(isToday({ ...open, ...placed('2026-11-30') }, DAY, true)).toBe(true);
  });

  it('with the planner, a later day it set wins over a date that is not due yet …', () => {
    const later = { ...open, dueDate: '2026-12-08', ...placed('2026-12-04') };
    expect(isLaterInPlan(later, DAY)).toBe(true);
    expect(isToday(later, DAY, true)).toBe(false);
    expect(listDate(later, DAY, true)).toBe('2026-12-08');
    expect(listDate({ ...open, ...placed('2026-12-04') }, DAY, true)).toBe('2026-12-04');
  });

  it('… but never pushes a deadline of today or earlier to „bald“ (H1)', () => {
    const dueToday = { ...open, dueDate: DAY, ...placed('2026-12-04') };
    expect(isLaterInPlan(dueToday, DAY)).toBe(false);
    expect(viewOf(dueToday, DAY, true)).toBe('today');
    expect(isToday(dueToday, DAY, true)).toBe(true);
    expect(listDate(dueToday, DAY, true)).toBe(DAY);

    const overdue = { ...open, dueDate: '2026-11-27', ...placed('2026-12-04') };
    expect(isLaterInPlan(overdue, DAY)).toBe(false);
    expect(isToday(overdue, DAY, true)).toBe(true);
  });

  it('groups a row by the same rule: today (overdue too), else its later day', () => {
    expect(listDate({ ...open, plannedFor: DAY }, DAY)).toBe(DAY);
    expect(listDate({ ...open, dueDate: '2026-11-20' }, DAY)).toBe(DAY);
    expect(listDate({ ...open, dueDate: '2026-12-09' }, DAY)).toBe('2026-12-09');
    // kept back on purpose: its passed date stays its own group
    expect(listDate({ ...open, someday: true, dueDate: '2026-11-20' }, DAY)).toBe('2026-11-20');
    expect(listDate({ ...open }, DAY)).toBeUndefined();
  });
});

describe('dueMark: the calm words of a deadline (QA 8 H1)', () => {
  it('„heute fällig“, the passed date (never a count of days); nothing for later, none or done', () => {
    expect(dueMark({ done: false, dueDate: DAY }, DAY)).toEqual({ kind: 'today' });
    expect(dueMark({ done: false, dueDate: '2026-12-01' }, DAY)).toEqual({
      kind: 'since',
      date: '2026-12-01',
    });
    expect(dueMark({ done: false, dueDate: '2026-11-28' }, DAY)).toEqual({
      kind: 'since',
      date: '2026-11-28',
    });
    expect(dueMark({ done: false, dueDate: '2026-12-03' }, DAY)).toBeUndefined();
    expect(dueMark({ done: false }, DAY)).toBeUndefined();
    expect(dueMark({ done: true, dueDate: '2026-11-28' }, DAY)).toBeUndefined();
  });
});

describe('„Jetzt dran“ in the T9-01 week (QA 8 H1)', () => {
  // Mo 2026-11-30: „Wohnung putzen“ laid on Monday and left open; „Bewerbung“ due Thursday, „Präsentation“ Friday.
  const tasks = [
    { id: 'putzen', ...open, priority: 0, order: 0, createdAt: 1, plannedFor: '2026-11-30' },
    { id: 'bewerbung', ...open, priority: 0, order: 1, createdAt: 2, dueDate: '2026-12-03' },
    { id: 'praesentation', ...open, priority: 0, order: 2, createdAt: 3, dueDate: '2026-12-04' },
  ];

  it('Thursday: the deadline of today comes before the plan rest („war Mo“)', () => {
    expect(pickNext(tasks, '2026-12-03')?.id).toBe('bewerbung');
  });

  it('Friday: due today first, then the overdue one – the plan rest stays behind both', () => {
    expect(pickNext(tasks, '2026-12-04')?.id).toBe('praesentation');
    expect(pickNext(tasks, '2026-12-04', ['praesentation'])?.id).toBe('bewerbung');
    expect(pickNext(tasks, '2026-12-04', ['praesentation', 'bewerbung'])?.id).toBe('putzen');
    expect(tasks.filter((x) => isToday(x, '2026-12-04')).map((x) => x.id)).toEqual([
      'putzen',
      'bewerbung',
      'praesentation',
    ]);
  });

  it('the same with the planner on: its later day does not hide the deadline', () => {
    const withPlan = tasks.map((x) =>
      x.id === 'bewerbung' ? { ...x, ...placed('2026-12-05') } : x,
    );
    expect(pickNext(withPlan, '2026-12-03', [], true)?.id).toBe('bewerbung');
    expect(pickNext(withPlan, '2026-12-04', ['praesentation'], true)?.id).toBe('bewerbung');
  });
});

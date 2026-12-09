import { describe, expect, it } from 'vitest';
import { movePatch, viewOf } from '../views';
import { normalizeTag, parseTags, tagCounts } from '../tags';

const DAY = '2026-11-03';
const t = (over: Record<string, unknown> = {}) => ({ done: false, ...over }) as never;

describe('viewOf', () => {
  it('sorts by state and date', () => {
    expect(viewOf(t({ done: true }), DAY)).toBe('done');
    expect(viewOf(t({ someday: true, dueDate: DAY }), DAY)).toBe('someday');
    expect(viewOf(t(), DAY)).toBe('someday');
    expect(viewOf(t({ dueDate: DAY }), DAY)).toBe('today');
    expect(viewOf(t({ dueDate: '2026-10-01' }), DAY)).toBe('today');
    expect(viewOf(t({ plannedFor: DAY }), DAY)).toBe('today');
    expect(viewOf(t({ dueDate: '2026-11-10' }), DAY)).toBe('soon');
  });

  it('with the planner on, a later day it gave wins over a coming due date (N02), never over a passed one (QA 8 H1)', () => {
    const placed = t({
      dueDate: '2026-11-20',
      plannedFor: '2026-11-05',
      planMark: { date: '2026-11-05', order: 0 },
    });
    expect(viewOf(placed, DAY)).toBe('soon');
    expect(viewOf(placed, DAY, true)).toBe('soon');
    const overdue = t({
      dueDate: '2026-10-01',
      plannedFor: '2026-11-05',
      planMark: { date: '2026-11-05', order: 0 },
    });
    expect(viewOf(overdue, DAY, true)).toBe('today');
    // The planner's day has come: today again.
    expect(viewOf(placed, '2026-11-05', true)).toBe('today');
    // A user's own later date, a stale mark and an unplaced overdue thing keep the plain rule.
    expect(viewOf(t({ dueDate: '2026-10-01', plannedFor: '2026-11-05' }), DAY, true)).toBe('today');
    const stale = { plannedFor: '2026-11-05', planMark: { date: '2026-11-04', order: 0 } };
    expect(viewOf(t({ dueDate: '2026-10-01', ...stale }), DAY, true)).toBe('today');
    expect(viewOf(t({ dueDate: '2026-10-01' }), DAY, true)).toBe('today');
  });

  it('keeps a task with a later start date out of today', () => {
    expect(viewOf(t({ dueDate: DAY, startDate: '2026-11-05' }), DAY)).toBe('soon');
    expect(viewOf(t({ dueDate: DAY, startDate: DAY }), DAY)).toBe('today');
  });
});

describe('movePatch', () => {
  it('moves into today, reopening and clearing someday', () => {
    expect(movePatch(t({ someday: true, done: true }), 'today', DAY)).toMatchObject({
      done: false,
      someday: undefined,
      plannedFor: DAY,
    });
    expect(movePatch(t({ startDate: '2026-11-09' }), 'today', DAY).startDate).toBe(DAY);
  });

  it('moves into soon: tomorrow, a plan further ahead stays, a due date of today moves too', () => {
    const p = movePatch(t({ dueDate: DAY }), 'soon', DAY);
    expect(p.plannedFor).toBe('2026-11-04');
    expect(p.dueDate).toBe('2026-11-04');
    expect(movePatch(t({ plannedFor: '2026-11-20' }), 'soon', DAY).plannedFor).toBe('2026-11-20');
  });

  it('moves into someday: flag on, plan off', () => {
    expect(movePatch(t({ plannedFor: DAY }), 'someday', DAY)).toMatchObject({
      someday: true,
      plannedFor: undefined,
    });
  });
});

describe('tags', () => {
  it('normalises and splits', () => {
    expect(normalizeTag(' #Einkauf ')).toBe('einkauf');
    expect(parseTags('Haus, #Garten  haus')).toEqual(['haus', 'garten']);
  });
  it('counts open tasks per tag', () => {
    expect(
      tagCounts([
        { tags: ['a', 'b'], done: false },
        { tags: ['b'], done: false },
        { tags: ['a'], done: true },
      ]),
    ).toEqual([
      ['b', 2],
      ['a', 1],
    ]);
  });
});

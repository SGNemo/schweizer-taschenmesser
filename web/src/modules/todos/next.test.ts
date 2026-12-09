import { describe, expect, it } from 'vitest';
import { dayPlan, nextTier, pickNext, rankNext, replan, waitingTasks, type PickTask } from './next';

const TODAY = '2026-10-02';
let n = 0;
const task = (over: Partial<PickTask> & { title?: string } = {}): PickTask => ({
  id: over.id ?? `t${++n}`,
  done: false,
  priority: 0,
  order: 0,
  createdAt: 1000 + n,
  ...over,
});

describe('pickNext (nächste eine Sache)', () => {
  it('prefers what the user planned for today over any due date', () => {
    const a = task({ id: 'due', dueDate: TODAY, priority: 3 });
    const b = task({ id: 'plan', plannedFor: TODAY });
    expect(pickNext([a, b], TODAY)?.id).toBe('plan');
  });

  it('with the planner on, skips a thing it put on a later day (N02) – unless it is due today or earlier (QA 8 H1)', () => {
    const placed = task({
      id: 'placed',
      dueDate: '2026-10-08',
      priority: 3,
      plannedFor: '2026-10-06',
      planMark: { date: '2026-10-06', order: 0 },
    });
    const overdue = task({
      id: 'overdue',
      dueDate: '2026-09-01',
      plannedFor: '2026-10-06',
      planMark: { date: '2026-10-06', order: 0 },
    });
    const other = task({ id: 'other' });
    expect(pickNext([placed, other], TODAY, [], true)?.id).toBe('other');
    expect(pickNext([placed, overdue, other], TODAY, [], true)?.id).toBe('overdue');
  });

  it('QA 8 H1: due today, then overdue, then a plan rest, then due soon', () => {
    const old = task({ id: 'old', dueDate: '2026-09-01' });
    const soon = task({ id: 'soon', dueDate: '2026-10-04', priority: 3 });
    const today = task({ id: 'today', dueDate: TODAY });
    const rest = task({ id: 'rest', plannedFor: '2026-09-28', priority: 3 });
    expect(pickNext([old, soon, today, rest], TODAY)?.id).toBe('today');
    expect(pickNext([old, soon, rest], TODAY)?.id).toBe('old');
    expect(pickNext([soon, rest], TODAY)?.id).toBe('rest');
    expect(pickNext([soon], TODAY)?.id).toBe('soon');
    expect(rankNext([soon, rest, old, today], TODAY).map((x) => x.id)).toEqual([
      'today',
      'old',
      'rest',
      'soon',
    ]);
  });

  it('inside a tier: higher priority, then the shorter estimate', () => {
    const quick = task({ id: 'quick', dueDate: TODAY, estimateMin: 5 });
    const long = task({ id: 'long', dueDate: TODAY, estimateMin: 60 });
    const high = task({ id: 'high', dueDate: TODAY, priority: 3, estimateMin: 60 });
    expect(pickNext([long, quick], TODAY)?.id).toBe('quick');
    expect(pickNext([long, quick, high], TODAY)?.id).toBe('high');
  });

  it('skips done, someday, subtasks and skipped ids; nothing left = undefined', () => {
    const tasks = [
      task({ id: 'done', done: true, dueDate: TODAY }),
      task({ id: 'some', someday: true }),
      task({ id: 'sub', parentId: 'x', dueDate: TODAY }),
      task({ id: 'skipped', dueDate: TODAY }),
    ];
    expect(pickNext(tasks, TODAY, ['skipped'])).toBeUndefined();
    expect(pickNext([], TODAY)).toBeUndefined();
  });

  it('tiers: laid on today 0, due today 1, overdue 2, plan rest 3, soon 4, else 5', () => {
    expect(nextTier(task({ plannedFor: TODAY, dueDate: '2026-09-30' }), TODAY)).toBe(0);
    expect(nextTier(task({ dueDate: TODAY }), TODAY)).toBe(1);
    expect(nextTier(task({ dueDate: TODAY, plannedFor: '2026-10-01' }), TODAY)).toBe(1);
    expect(nextTier(task({ dueDate: '2026-09-30' }), TODAY)).toBe(2);
    expect(nextTier(task({ plannedFor: '2026-10-01' }), TODAY)).toBe(3);
    expect(nextTier(task({ dueDate: '2026-10-05' }), TODAY)).toBe(4);
    expect(nextTier(task({ dueDate: '2026-10-06' }), TODAY)).toBe(5);
    expect(nextTier(task({}), TODAY)).toBe(5);
  });
});

describe('dayPlan', () => {
  it('lists open tasks planned for today up to the limit and counts what is done today', () => {
    const noon = new Date(2026, 9, 2, 12, 0).getTime();
    const yesterday = new Date(2026, 9, 1, 12, 0).getTime();
    const tasks = [
      task({ id: 'a', plannedFor: TODAY, order: 2 }),
      task({ id: 'b', plannedFor: TODAY, order: 1 }),
      task({ id: 'c', plannedFor: TODAY, order: 3 }),
      task({ id: 'd', plannedFor: TODAY, order: 4 }),
      task({ id: 'later', plannedFor: '2026-10-03' }),
      task({ id: 'x', done: true, completedAt: noon }),
      task({ id: 'y', done: true, completedAt: yesterday }),
      task({ id: 'sub', done: true, completedAt: noon, parentId: 'a' }),
    ];
    const plan = dayPlan(tasks, TODAY, 3);
    expect(plan.planned.map((t) => t.id)).toEqual(['b', 'a', 'c']);
    expect(plan.hidden).toBe(1);
    expect(plan.doneToday).toBe(1);
    expect(plan.free).toBe(0);
    expect(dayPlan([], TODAY, 3).free).toBe(3);
  });
});

describe('waiting tasks and replan', () => {
  it('waiting = overdue open top-level tasks that are not planned ahead', () => {
    const tasks = [
      task({ id: 'o', dueDate: '2026-09-20' }),
      task({ id: 'p', dueDate: '2026-09-20', plannedFor: TODAY }),
      task({ id: 'ok', dueDate: TODAY }),
      task({ id: 'done', dueDate: '2026-09-20', done: true }),
    ];
    expect(waitingTasks(tasks, TODAY).map((t) => t.id)).toEqual(['o']);
  });

  it('spreads waiting tasks over the next days, perDay at most, counting existing load', () => {
    const waiting = ['a', 'b', 'c', 'd', 'e'].map((id, i) =>
      task({ id, dueDate: `2026-09-${10 + i}`, priority: id === 'e' ? 3 : 0 }),
    );
    const busy = task({ id: 'busy', dueDate: TODAY });
    const out = replan([...waiting, busy], TODAY, 2);
    expect(out).toEqual([
      { id: 'e', dueDate: TODAY }, // highest priority first; today already has one task
      { id: 'a', dueDate: '2026-10-03' },
      { id: 'b', dueDate: '2026-10-03' },
      { id: 'c', dueDate: '2026-10-04' },
      { id: 'd', dueDate: '2026-10-04' },
    ]);
  });

  it('does nothing when nothing waits', () => {
    expect(replan([task({ dueDate: TODAY })], TODAY)).toEqual([]);
  });
});

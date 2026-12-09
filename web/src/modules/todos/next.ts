/**
 * "Nächste eine Sache", the day plan and "Neu planen": pure selection logic on top of the ToDos.
 * Calm by design: one suggestion, the user's own plan first, nothing punishes an old date.
 * Rules: docs/design/FOCUS-GUIDELINES.md.
 */
import { addDaysStr, daysBetween } from '@/core/time/dates';
import { toDateString } from '@/core/time/now';
import { compareTasks } from './logic';
import type { Task } from './schema';
import { isLaterInPlan } from './views';

export type PickTask = Pick<
  Task,
  | 'done'
  | 'dueDate'
  | 'plannedFor'
  | 'planMark'
  | 'priority'
  | 'order'
  | 'estimateMin'
  | 'someday'
  | 'parentId'
> & { id: string; createdAt: number; completedAt?: number };

/** Effort assumed for a task without an estimate when comparing "quick wins". */
const DEFAULT_ESTIMATE_MIN = 30;
const SOON_DAYS = 3;

const isOpenTop = (t: PickTask): boolean => !t.done && !t.someday && !t.parentId;

/**
 * Whether everything is done (QA round 7, "pictures only where they show state"): no open top-level ToDo outside
 * „Irgendwann“. Only then the lake shows beside the list; while anything is open the list carries the day.
 */
export const allDone = (tasks: readonly PickTask[]): boolean => !tasks.some(isOpenTop);

/**
 * 0 laid on today itself · 1 due today · 2 overdue · 3 a plan rest (laid on an earlier day) · 4 due soon · 5 anything
 * else. A deadline of today or earlier is today's matter (QA 8 H1, decision 2026-12-09): it comes before a plan rest
 * („war Mo“) and before what is only due soon.
 */
export function nextTier(t: PickTask, today: string): number {
  if (t.plannedFor === today) return 0;
  if (t.dueDate === today) return 1;
  if (t.dueDate && t.dueDate < today) return 2;
  if (t.plannedFor && t.plannedFor < today) return 3;
  if (t.dueDate) {
    const d = daysBetween(today, t.dueDate);
    if (d > 0 && d <= SOON_DAYS) return 4;
  }
  return 5;
}

function compareNext(a: PickTask, b: PickTask, today: string): number {
  const ta = nextTier(a, today);
  const tb = nextTier(b, today);
  if (ta !== tb) return ta - tb;
  if (a.priority !== b.priority) return b.priority - a.priority;
  const ea = a.estimateMin ?? DEFAULT_ESTIMATE_MIN;
  const eb = b.estimateMin ?? DEFAULT_ESTIMATE_MIN;
  if (ea !== eb) return ea - eb;
  return compareTasks(a, b);
}

/**
 * The open tasks in the order „Jetzt dran“ picks them: open, not "Irgendwann", not a subtask, not skipped today.
 * `planner` (the module is on): a thing the planner put on a later day waits for that day – unless it is due today or
 * earlier (`isLaterInPlan`).
 */
export function rankNext<T extends PickTask>(
  tasks: readonly T[],
  today: string,
  skipped: readonly string[] = [],
  planner = false,
): T[] {
  return tasks
    .filter((t) => isOpenTop(t) && !skipped.includes(t.id) && !(planner && isLaterInPlan(t, today)))
    .sort((a, b) => compareNext(a, b, today));
}

/** The one task to suggest: the first of `rankNext`. */
export function pickNext<T extends PickTask>(
  tasks: readonly T[],
  today: string,
  skipped: readonly string[] = [],
  planner = false,
): T | undefined {
  return rankNext(tasks, today, skipped, planner)[0];
}

export interface DayPlan<T> {
  /** Open tasks planned for today, in the user's order, at most `limit`. */
  planned: T[];
  /** How many more are planned than shown. */
  hidden: number;
  /** Top-level tasks completed today. */
  doneToday: number;
  /** Room left in the plan. */
  free: number;
}

/**
 * `planMarks`: the planner's order counts (its mark matches the date) – off while the planner module is
 * inactive, so a mark it left behind never reorders the card. A stale mark (another day) never sorts.
 */
export function dayPlan<T extends PickTask>(
  tasks: readonly T[],
  today: string,
  limit: number,
  planMarks = true,
): DayPlan<T> {
  const markOrder = (t: PickTask): number | undefined =>
    planMarks && t.planMark && t.planMark.date === t.plannedFor ? t.planMark.order : undefined;
  const planned = tasks
    .filter((t) => isOpenTop(t) && t.plannedFor !== undefined && t.plannedFor <= today)
    .sort((a, b) => {
      const ma = markOrder(a);
      const mb = markOrder(b);
      // Marked things first, in the plan's order; then the rest by the user's order.
      if (ma !== undefined || mb !== undefined) {
        if (ma === undefined) return 1;
        if (mb === undefined) return -1;
        if (ma !== mb) return ma - mb;
      }
      return a.order - b.order || a.createdAt - b.createdAt;
    });
  const doneToday = tasks.filter(
    (t) =>
      t.done &&
      !t.parentId &&
      t.completedAt !== undefined &&
      toDateString(new Date(t.completedAt)) === today,
  ).length;
  const shown = planned.slice(0, limit);
  return {
    planned: shown,
    hidden: planned.length - shown.length,
    doneToday,
    free: Math.max(0, limit - planned.length),
  };
}

/** Open tasks whose date passed (not "Irgendwann", not subtasks, not planned for later). */
export function waitingTasks<T extends PickTask>(tasks: readonly T[], today: string): T[] {
  return tasks.filter(
    (t) =>
      isOpenTop(t) &&
      t.dueDate !== undefined &&
      t.dueDate < today &&
      !(t.plannedFor && t.plannedFor >= today),
  );
}

/**
 * "Neu planen": spreads the waiting tasks over today and the next days, `perDay` per day, counting
 * what is already due on a day. Returns the new due dates; the order follows `compareTasks`
 * (priority first, then the older date). Pure: the caller writes the result (with undo).
 */
export function replan<T extends PickTask>(
  tasks: readonly T[],
  today: string,
  perDay = 3,
): { id: string; dueDate: string }[] {
  const waiting = waitingTasks(tasks, today).sort((a, b) => {
    if (a.priority !== b.priority) return b.priority - a.priority;
    return compareTasks(a, b);
  });
  const load = new Map<string, number>();
  for (const t of tasks)
    if (isOpenTop(t) && t.dueDate && t.dueDate >= today)
      load.set(t.dueDate, (load.get(t.dueDate) ?? 0) + 1);
  const out: { id: string; dueDate: string }[] = [];
  let day = today;
  for (const t of waiting) {
    while ((load.get(day) ?? 0) >= perDay) day = addDaysStr(day, 1);
    out.push({ id: t.id, dueDate: day });
    load.set(day, (load.get(day) ?? 0) + 1);
  }
  return out;
}

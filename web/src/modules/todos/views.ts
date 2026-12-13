import { isPlannerOwned } from '@/core/modules/types';
import { addDaysStr } from '@/core/time/dates';
import { postponePatch } from './postpone';
import type { Task } from './schema';

/**
 * The four ways to look at the open work, shared by the list tabs and the board columns.
 * They are views, not stored states: only `someday` is a flag, the rest follows the dates.
 */
export const TODO_VIEWS = ['today', 'soon', 'someday', 'done'] as const;
export type TodoView = (typeof TODO_VIEWS)[number];

type V = Pick<Task, 'done' | 'someday' | 'dueDate' | 'plannedFor' | 'startDate' | 'planMark'>;

type Marked = Pick<Task, 'plannedFor' | 'planMark'>;

type PlanPlaced = Marked & Pick<Task, 'dueDate'>;

export { isPlannerOwned };

export type PlannedForPatch = Partial<Pick<Task, 'plannedFor' | 'planMark'>>;

/**
 * The one way the ToDo side writes `plannedFor` (editor, inbox sorter, wrap-up, „Für heute“, „Später“,
 * board move, create on Heute): the planner's mark is cleared only when the date really changes, so a
 * title-only save keeps it and the planner keeps its ownership. Returns an empty patch when nothing changes.
 */
export function userPlannedFor(task: Marked, date: string | undefined): PlannedForPatch {
  if (task.plannedFor === date) return {};
  return { plannedFor: date, ...(task.planMark ? { planMark: undefined } : {}) };
}

/**
 * - `done`: ticked off.
 * - `someday`: kept back on purpose, or without any date.
 * - `today`: due or planned for today or earlier (and not hidden by a later start date).
 * - `soon`: dated for a later day, or not started yet.
 *
 * `planner`: the planner module is on. A later day it gave the thing (its own mark, `isPlannerOwned`) makes it „soon“
 * until that day, so the ToDo page counts what the plan counts (N02, CONCEPT §7) – but never a thing due today or
 * earlier: a deadline is today's matter whatever the plan says (QA 8 H1, `isLaterInPlan`).
 * A user's date, or a thing the planner has not placed, keeps the plain rule.
 */
export function viewOf(task: V, day: string, planner = false): TodoView {
  if (task.done) return 'done';
  if (task.someday) return 'someday';
  if (task.startDate && task.startDate > day) return 'soon';
  if (planner && isLaterInPlan(task, day)) return 'soon';
  const when = [task.plannedFor, task.dueDate].filter((d): d is string => !!d);
  if (when.length === 0) return 'someday';
  return when.some((d) => d <= day) ? 'today' : 'soon';
}

/**
 * The one meaning of „heute“ (QA 7 Ü6/T3, QA 8 H1): the page's head, its section „Heute“, „Jetzt wichtig“ and the card
 * count the same things – open and on today's list (`viewOf` = `today`): planned for today or earlier, due today, and
 * overdue (decision 2026-12-09: a passed due date is today's matter, named and calmly marked, never „Wartet noch“).
 */
export function isToday(task: V, day: string, planner = false): boolean {
  return viewOf(task, day, planner) === 'today';
}

/** How a due date of today or earlier is said beside the name: `today`, or `since` with the passed date. */
export type DueMark = { kind: 'today' } | { kind: 'since'; date: string };

/**
 * The calm mark of a deadline that is today's matter (QA 8 H1): „heute fällig“ or „war am Di. fällig“ – words, no
 * red, and never a count of days that grows every day (FOCUS-GUIDELINES text rules). Nothing for a done task, a later date or none.
 */
export function dueMark(task: Pick<Task, 'done' | 'dueDate'>, day: string): DueMark | undefined {
  if (task.done || !task.dueDate || task.dueDate > day) return undefined;
  if (task.dueDate === day) return { kind: 'today' };
  return { kind: 'since', date: task.dueDate };
}

/**
 * The date a row is grouped by in the ToDo list: today for everything `isToday` counts, the passed due date for what
 * is not on today's list (kept back as „Irgendwann“, or not started yet), else the due date – or, without one in the
 * future, the later day the thing waits for.
 */
export function listDate(task: V, day: string, planner = false): string | undefined {
  if (isToday(task, day, planner)) return day;
  if (task.dueDate && task.dueDate < day) return task.dueDate;
  if (task.dueDate && task.dueDate > day) return task.dueDate;
  const later = [task.plannedFor, task.startDate, task.dueDate]
    .filter((d): d is string => !!d && d > day)
    .sort()[0];
  return later ?? task.dueDate;
}

/**
 * The planner put the thing on a later day (its own mark matches the date) and no deadline holds it here: a thing due
 * today or earlier stays today's matter, wherever the plan put it (QA 8 H1).
 */
export const isLaterInPlan = (task: PlanPlaced, day: string): boolean =>
  isPlannerOwned(task) && task.plannedFor! > day && !(task.dueDate && task.dueDate <= day);

export const inView = (task: V, view: TodoView, day: string): boolean => viewOf(task, day) === view;

export type MovePatch = Partial<
  Pick<
    Task,
    | 'someday'
    | 'plannedFor'
    | 'planMark'
    | 'dueDate'
    | 'seriesAnchor'
    | 'done'
    | 'completedAt'
    | 'startDate'
  >
>;

/**
 * The change that moves a task into a board column. "Erledigt" is not here: ticking off goes
 * through `setDone` (it creates the next instance of a repeating task).
 */
export function movePatch(
  task: V & Parameters<typeof postponePatch>[0],
  to: Exclude<TodoView, 'done'>,
  day: string,
): MovePatch {
  const open = { done: false, completedAt: undefined };
  if (to === 'someday')
    return { ...open, someday: true, plannedFor: undefined, ...userPlannedFor(task, undefined) };
  const tomorrow = addDaysStr(day, 1);
  if (to === 'today')
    return {
      ...open,
      someday: undefined,
      plannedFor: day,
      ...userPlannedFor(task, day),
      // A start date in the future would hide it again.
      ...(task.startDate && task.startDate > day ? { startDate: day } : {}),
    };
  // "soon": the same calm rule as "Später" – tomorrow, never an old or guilt-laden date.
  const target = task.plannedFor && task.plannedFor > tomorrow ? task.plannedFor : tomorrow;
  return {
    ...open,
    someday: undefined,
    ...postponePatch(task, day),
    plannedFor: target,
    ...userPlannedFor(task, target),
  };
}

import { nextOccurrence } from '@/core/recurrence/expand';
import { usableSetPos, type Recurrence } from '@/core/recurrence/types';
import { DATE_RE } from '@/core/time/dates';
import type { Task } from './schema';

type T = Pick<Task, 'done' | 'dueDate' | 'priority' | 'order'> & { createdAt: number };

/** Open before done; then earliest due date (undated last), higher priority, manual order, age. */
export function compareTasks(a: T, b: T): number {
  if (a.done !== b.done) return a.done ? 1 : -1;
  if (a.dueDate !== b.dueDate) {
    if (!a.dueDate) return 1;
    if (!b.dueDate) return -1;
    return a.dueDate < b.dueDate ? -1 : 1;
  }
  if (a.priority !== b.priority) return b.priority - a.priority;
  if (a.order !== b.order) return a.order - b.order;
  return a.createdAt - b.createdAt;
}

export interface TaskGroups<X> {
  top: X[];
  children: Map<string, X[]>;
}

/** Splits tasks into sorted top-level tasks and their subtasks. Orphaned subtasks become top-level. */
export function groupTasks<X extends T & { id: string; parentId?: string }>(
  tasks: X[],
): TaskGroups<X> {
  const ids = new Set(tasks.map((t) => t.id));
  const top: X[] = [];
  const children = new Map<string, X[]>();
  for (const t of tasks) {
    if (t.parentId && ids.has(t.parentId)) {
      const list = children.get(t.parentId) ?? [];
      list.push(t);
      children.set(t.parentId, list);
    } else top.push(t);
  }
  top.sort(compareTasks);
  for (const list of children.values()) list.sort(compareTasks);
  return { top, children };
}

export { dueTone, type DueTone } from '@/core/time/due';

type SeriesTask = Pick<Task, 'dueDate' | 'recurrence' | 'seriesAnchor'> & { id?: string };

/** The date in an instance id `<first id>:<date>`: the day the series scheduled that instance for. */
function idDate(id: string | undefined): string | undefined {
  const tail = id?.split(':')[1];
  return tail && DATE_RE.test(tail) ? tail : undefined;
}

/**
 * The day the series scheduled this task for, whatever its due date was moved to: the pinned
 * `seriesAnchor`, else the date in the instance id, else the due date (a first task never moved).
 */
export function seriesAnchorOf(task: SeriesTask): string | undefined {
  if (!task.dueDate || !task.recurrence) return undefined;
  return task.seriesAnchor ?? idDate(task.id) ?? task.dueDate;
}

/** The later of the series day and the date in the id: where this instance sits in its chain. */
export function seriesBase(task: SeriesTask): string | undefined {
  const anchor = seriesAnchorOf(task);
  const fromId = idDate(task.id);
  return anchor && fromId && fromId > anchor ? fromId : anchor;
}

/**
 * The due date of the next instance: the series' next day after this one's scheduled day, after a
 * due date moved past it (no day is covered twice) and after the date in its own id. Ids in a chain
 * then only ever grow, so the next id never meets an earlier instance (not even after the editor set
 * a series day before the id's day) and a series cannot end on an id that already exists.
 */
export function nextDueDate(task: SeriesTask): string | undefined {
  const anchor = seriesAnchorOf(task);
  if (!anchor) return undefined;
  const base = seriesBase(task)!;
  const after = base > task.dueDate! ? base : task.dueDate!;
  // `count` counts instances (down by one per tick, `nextRecurrence`; 1 = the last one), not days walked here.
  const { count, ...rule } = task.recurrence!;
  return count === 1 ? undefined : nextOccurrence(rule, anchor, after);
}

/**
 * The rule the next instance carries: `count` counts down (the series ends after that many
 * instances), and a day cut to a short month's end is kept (yearly from 29 Feb returns in leap years).
 * The day comes from the scheduled day, not a moved due date: „31.“ stays „31.“.
 */
export function nextRecurrence(task: SeriesTask, nextDue: string): Recurrence | undefined {
  const rule = task.recurrence;
  const anchor = seriesAnchorOf(task);
  if (!rule || !anchor) return rule;
  const day = Number(anchor.slice(8, 10));
  const clamped =
    (rule.freq === 'monthly' || rule.freq === 'yearly') &&
    rule.byMonthDay === undefined &&
    usableSetPos(rule) === undefined && // "last Friday" lands on another day number every month
    Number(nextDue.slice(8, 10)) !== day;
  return {
    ...rule,
    ...(rule.count ? { count: Math.max(1, rule.count - 1) } : {}),
    ...(clamped ? { byMonthDay: day } : {}),
  };
}

/**
 * Id of the next instance: `<first id>:<next scheduled day>`. Deterministic (it depends only on
 * synced fields), so completing the same task twice (or on two devices) never creates a second copy.
 */
export function nextInstanceId(task: SeriesTask & { id: string }): string | undefined {
  const next = nextDueDate(task);
  return next ? `${task.id.split(':')[0]}:${next}` : undefined;
}

/**
 * Pins the series day before a recurring first task's due date is moved (instances carry it in their
 * id), so a quick move („Auf morgen“, „Nächste Woche“, replan) never shifts the series. The editor
 * sets the series day instead (a date typed there is the new series day).
 */
export function anchorPin(
  task: SeriesTask,
  dueDate: string | undefined,
): Partial<Pick<Task, 'seriesAnchor'>> {
  // A cleared date drops a pin too: a later date must not follow an old, unrelated series day.
  if (!dueDate) return task.seriesAnchor ? { seriesAnchor: undefined } : {};
  if (dueDate === task.dueDate || task.seriesAnchor || idDate(task.id)) return {};
  const anchor = seriesAnchorOf(task);
  return anchor ? { seriesAnchor: anchor } : {};
}

/**
 * The editor's series day: a date typed there (or a rule whose days changed) on an open repeating
 * task is the new series day. A save that touched neither leaves it alone (a quick-moved task keeps its
 * series), and so does a done task (its reopen must find the instance its tick created).
 */
export function editorAnchor(
  opened: Pick<Task, 'done' | 'dueDate' | 'recurrence' | 'seriesAnchor'>,
  dueDate: string | undefined,
  recurrence: Recurrence | undefined,
): Partial<Pick<Task, 'seriesAnchor'>> {
  if (opened.done) return {};
  // No date or no rule: no series, and no pin left behind for a series brought back later.
  if (!dueDate || !recurrence) return opened.seriesAnchor ? { seriesAnchor: undefined } : {};
  // How the series ends (`until`, `count`) does not move its days.
  const touched =
    dueDate !== opened.dueDate || ruleDays(recurrence) !== ruleDays(opened.recurrence);
  return touched ? { seriesAnchor: dueDate } : {};
}

/** The part of a rule that decides its days. */
const ruleDays = (r: Recurrence | undefined): string =>
  r
    ? JSON.stringify([
        r.freq,
        r.interval ?? 1,
        [...(r.byWeekday ?? [])].sort(),
        r.byMonthDay,
        r.monthOfYear,
        r.bySetPos,
      ])
    : '';

/** Tasks that belong in the open views (not "Irgendwann"). */
export const isActionable = (t: Pick<Task, 'someday'>): boolean => !t.someday;

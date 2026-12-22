import { recordAs } from '@/core/db/recorder';
import { createRepo } from '@/core/db/repo';
import { tableName } from '@/core/db/schema';
import type { Stored } from '@/core/db/types';
import { addDaysStr, daysBetween } from '@/core/time/dates';
import { now } from '@/core/time/now';
import { nextDueDate, nextInstanceId, nextRecurrence, seriesBase } from './logic';
import { listSchema, taskSchema, type Task } from './schema';

export const listRepo = createRepo(tableName('todos', 'list'), listSchema);
export const taskRepo = createRepo(tableName('todos', 'task'), taskSchema);

export const INBOX_ID = 'inbox';

/** Makes sure at least one list exists. The fixed id lets several devices converge on one inbox. */
export async function ensureInbox(name: string): Promise<void> {
  if ((await listRepo.active().count()) > 0) return;
  const existing = await listRepo.table.get(INBOX_ID);
  if (existing) {
    await listRepo.restore(INBOX_ID);
    return;
  }
  await listRepo.create({ name, order: 0 }, { id: INBOX_ID });
}

/** Deletes a list together with all its tasks (tombstones). */
export async function deleteList(listId: string): Promise<void> {
  const ids = (await taskRepo.table.where('listId').equals(listId).toArray())
    .filter((t) => t.deletedAt === null)
    .map((t) => t.id);
  await taskRepo.removeMany(ids);
  await listRepo.remove(listId);
}

/** Moves the subtasks of a task to `listId`: they always live in the list of their parent. */
export async function moveSubtasks(taskId: string, listId: string): Promise<void> {
  const subs = await taskRepo.table.where('parentId').equals(taskId).toArray();
  for (const s of subs)
    if (s.deletedAt === null && s.listId !== listId) await taskRepo.update(s.id, { listId });
}

/** Moves a task with its subtasks to another list. */
export async function moveTask(taskId: string, listId: string): Promise<void> {
  await taskRepo.update(taskId, { listId });
  await moveSubtasks(taskId, listId);
}

/** Deletes a task and its subtasks. */
export async function deleteTask(taskId: string): Promise<void> {
  const subs = (await taskRepo.table.where('parentId').equals(taskId).toArray())
    .filter((t) => t.deletedAt === null)
    .map((t) => t.id);
  await taskRepo.removeMany([taskId, ...subs]);
}

/**
 * Ticks a task off or reopens it. Ticking off a recurring task keeps it (as history) and creates
 * the next instance with a deterministic id, together with copies of its subtasks (open again,
 * due dates moved by the same number of days); reopening removes that instance again while it is
 * still open.
 */
export async function setDone(task: Stored<Task>, done: boolean): Promise<void> {
  await taskRepo.update(task.id, { done, completedAt: done ? now() : undefined });
  if (done) await createNextInstance(task);
  else {
    const nextId = nextInstanceId(task);
    const next = nextId && nextDueDate(task) ? await taskRepo.get(nextId) : undefined;
    if (next && !next.done) await deleteTask(next.id);
  }
}

/**
 * The next instance of a recurring task (deterministic id, open copies of its subtasks), as a tick creates it.
 * Also used without a tick: „Als Pause …“ removes this occurrence and the series goes on (nothing counts as done).
 */
export async function createNextInstance(task: Stored<Task>): Promise<void> {
  const nextId = nextInstanceId(task);
  const nextDue = nextDueDate(task);
  if (!nextId || !nextDue) return;
  // Subtask dates move by the series' step (scheduled day to scheduled day), not by a moved due date.
  const shift = daysBetween(seriesBase(task)!, nextDue);
  const subs = (await taskRepo.table.where('parentId').equals(task.id).toArray()).filter(
    (s) => s.deletedAt === null,
  );
  const items = [
    {
      id: nextId,
      data: {
        listId: task.listId,
        title: task.title,
        done: false,
        priority: task.priority,
        dueDate: nextDue,
        // The deadline's hour and its opt-in reminder belong to the series (each instance notifies once).
        dueTime: task.dueTime,
        dueRemind: task.dueRemind,
        recurrence: nextRecurrence(task, nextDue),
        // Its id carries its series day; an anchor left on a copy brought back must go.
        seriesAnchor: undefined,
        estimateMin: task.estimateMin,
        note: task.note,
        order: task.order,
      },
    },
    ...subs.map((s) => ({
      // Same rule as the parent: `<first id>:<date>`, so a second run adds nothing.
      id: `${s.id.split(':')[0]}:${nextDue}`,
      data: {
        listId: s.listId,
        parentId: nextId,
        title: s.title,
        done: false,
        priority: s.priority,
        // Explicit `undefined`: a copy brought back must lose a due date removed meanwhile.
        dueDate: s.dueDate ? addDaysStr(s.dueDate, shift) : undefined,
        note: s.note,
        order: s.order,
      },
    })),
  ];
  // Reopening tombstoned the next instance (same ids) and `createMany` skips existing ids: bring
  // them back with today's values, otherwise ticking off again would end the series.
  const stored = await taskRepo.table.bulkGet(items.map((i) => i.id));
  for (const [i, row] of stored.entries()) {
    if (!row || row.deletedAt === null) continue;
    await taskRepo.restore(row.id);
    await taskRepo.update(row.id, items[i]!.data);
  }
  await taskRepo.createMany(items);
}

/**
 * Appends one open checklist line, read fresh (the planner's „Schritt dazu“, QA 7 W4): a gone or done task, an empty
 * text or a list already at `max` lines writes nothing (`false`). Its undo removes only this line again, so a sync's
 * change to another line stays.
 */
export async function addChecklistLine(
  taskId: string,
  text: string,
  max: number,
): Promise<boolean> {
  const line = text.trim();
  const fresh = await taskRepo.get(taskId);
  if (!fresh || fresh.done || !line || (fresh.checklist?.length ?? 0) >= max) return false;
  const id = crypto.randomUUID();
  await recordAs(
    () => removeChecklistLine(taskId, id),
    () =>
      taskRepo.update(taskId, {
        checklist: [...(fresh.checklist ?? []), { id, text: line, done: false }],
      }),
  );
  return true;
}

/** Takes one checklist line out, read fresh; a line already gone writes nothing (the undo of `addChecklistLine`). */
async function removeChecklistLine(taskId: string, itemId: string): Promise<void> {
  const fresh = await taskRepo.get(taskId);
  if (!fresh?.checklist?.some((c) => c.id === itemId)) return;
  const checklist = fresh.checklist.filter((c) => c.id !== itemId);
  await taskRepo.update(taskId, { checklist: checklist.length ? checklist : undefined });
}

/**
 * Sets one checklist line, read fresh: a sync may have changed the other lines meanwhile (the plan panel's tick and
 * the planner's `onStepDone`, packages 4a / 5a). A line that is gone or already so writes nothing.
 */
export async function setChecklistLine(
  taskId: string,
  itemId: string,
  done: boolean,
): Promise<void> {
  const fresh = await taskRepo.get(taskId);
  if (!fresh?.checklist?.some((c) => c.id === itemId && c.done !== done)) return;
  const checklist = fresh.checklist.map((c) => (c.id === itemId ? { ...c, done } : c));
  // Its undo flips only this line back (the field holds the whole list: see `recordAs`).
  await recordAs(
    () => setChecklistLine(taskId, itemId, !done),
    () => taskRepo.update(taskId, { checklist }),
  );
}

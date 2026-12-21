import type { Stored } from '@/core/db/types';
import { skipSuggestion } from '@/core/focus/state';
import { changeWithUndo, undoableWithToast } from '@/core/undo/withToast';
import { tFocus } from '@/strings.focus';
import { tTodos } from '@/strings.todos';
import { markAct } from '@/ui/scene';
import { anchorPin } from './logic';
import { postponePatch } from './postpone';
import { setDone, taskRepo } from './repo';
import type { Task } from './schema';

type StoredTask = Stored<Task>;

/** Moves the due date ("Morgen", "Nächste Woche", none) as one undoable change. */
export function moveDue(task: StoredTask, dueDate: string | undefined) {
  void changeWithUndo(
    () => taskRepo.update(task.id, { dueDate, ...anchorPin(task, dueDate) }),
    tTodos.changed,
  );
}

/** "Später": out of today in one step, with the same toast and undo as the card. */
export function postpone(task: StoredTask, day: string) {
  void undoableWithToast(tFocus.next.laterDone, tFocus.next.laterDone, () =>
    taskRepo.update(task.id, postponePatch(task, day)),
  ).then(() => skipSuggestion(task.id, day));
}

export function toggle(task: StoredTask, done: boolean) {
  // a tick on the page lets the lake's new boat sail in (as the card's ticks do); an un-tick never does
  if (done && !task.parentId) markAct('todos');
  const message = done ? tTodos.markedDone : tTodos.markedOpen;
  void undoableWithToast(message, message, () => setDone(task, done));
}

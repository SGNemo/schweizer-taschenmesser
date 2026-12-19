import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import type { Stored } from '@/core/db/types';
import { undoableWithToast } from '@/core/undo/withToast';
import { tFocus } from '@/strings.focus';
import { tTodos } from '@/strings.todos';
import { beginFocus, focusPath } from './focus';
import { anchorPin } from './logic';
import { replan, waitingTasks, type PickTask } from './next';
import { setDone, taskRepo } from './repo';
import type { Task } from './schema';
import { movePatch, type TodoView } from './views';

type StoredTask = Stored<Task>;

interface Inputs {
  tasks: StoredTask[] | undefined;
  day: string;
  focusMinutes: number;
  planLimit: number;
}

/** The page's actions on its tasks: a move into a board column, a focus round, „Neu planen“. */
export function useTodoActions({ tasks, day, focusMinutes, planLimit }: Inputs) {
  const navigate = useNavigate();

  /** Board / menu move into a column; "Erledigt" ticks off (a repeat creates its next instance). */
  function moveTo(task: StoredTask, to: TodoView) {
    void undoableWithToast(tTodos.changed, tTodos.changed, async () => {
      if (to === 'done') {
        await setDone(task, true);
        return;
      }
      if (task.done) await setDone(task, false);
      await taskRepo.update(task.id, movePatch(task, to, day));
    });
  }

  async function startFocus(id: string) {
    const task = tasks?.find((x) => x.id === id);
    if (!task) return;
    // A round that runs for another task is not replaced here: the focus screen asks first.
    await beginFocus(task, focusMinutes);
    void navigate(focusPath(id));
  }

  const hasWaiting = useMemo(
    () => waitingTasks((tasks ?? []) as unknown as PickTask[], day).length > 0,
    [tasks, day],
  );
  function replanNow() {
    const moves = replan((tasks ?? []) as unknown as PickTask[], day, planLimit);
    void undoableWithToast(tFocus.waiting.replanned, tFocus.waiting.replanned, async () => {
      for (const m of moves) {
        const task = tasks?.find((x) => x.id === m.id);
        await taskRepo.update(m.id, {
          dueDate: m.dueDate,
          ...(task ? anchorPin(task, m.dueDate) : {}),
        });
      }
    });
  }

  return { moveTo, startFocus, hasWaiting, replanNow };
}

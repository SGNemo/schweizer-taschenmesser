import { useState } from 'react';
import type { Stored } from '@/core/db/types';
import { today } from '@/core/time/dates';
import { undoableWithToast } from '@/core/undo/withToast';
import { Button, Dialog, SelectField } from '@/ui';
import { deleteTask, setDone, taskRepo } from '../repo';
import { userPlannedFor } from '../views';
import type { Task, TodoList } from '../schema';
import styles from './InboxSorter.module.css';
import { tTodos } from '@/strings.todos';

interface Props {
  open: boolean;
  /** Open, top-level tasks of the inbox that are not planned or parked yet, oldest first. */
  tasks: Stored<Task>[];
  lists: Stored<TodoList>[];
  onClose: () => void;
}

/**
 * Sorting the inbox one thing at a time: where does this go? Heute, Irgendwann, a list, done, away,
 * or skip. No decisions about anything else on screen; the dialog says when the inbox is empty.
 */
export function InboxSorter({ open, tasks, lists, onClose }: Props) {
  const [skipped, setSkipped] = useState<string[]>([]);
  const remaining = tasks.filter((x) => !skipped.includes(x.id));
  const current = remaining[0];
  const total = tasks.length;
  const position = total - remaining.length + 1;
  const targets = lists.filter((l) => l.id !== current?.listId);

  return (
    <Dialog
      open={open}
      onClose={() => {
        setSkipped([]);
        onClose();
      }}
      title={tTodos.sort.title}
    >
      {current ? (
        <div className={styles.card} data-testid="inbox-sorter">
          <span className={styles.progress}>{tTodos.sort.progress(position, total)}</span>
          <span className={styles.title}>{current.title}</span>
          {current.note ? <span className={styles.note}>{current.note}</span> : null}
          <div className={styles.actions}>
            <Button
              variant="primary"
              data-autofocus
              onClick={() => void taskRepo.update(current.id, userPlannedFor(current, today()))}
            >
              {tTodos.sort.today}
            </Button>
            <Button onClick={() => void taskRepo.update(current.id, { someday: true })}>
              {tTodos.someday}
            </Button>
            <Button onClick={() => setSkipped([...skipped, current.id])}>{tTodos.sort.skip}</Button>
          </div>
          {targets.length > 0 ? (
            <SelectField
              label={tTodos.sort.toList}
              value=""
              onChange={(e) => {
                if (e.target.value) void taskRepo.update(current.id, { listId: e.target.value });
              }}
            >
              <option value="">{tTodos.sort.pickList}</option>
              {targets.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </SelectField>
          ) : null}
          <div className={styles.quiet}>
            <Button
              variant="ghost"
              onClick={() =>
                void undoableWithToast(tTodos.markedDone, tTodos.markedDone, () =>
                  setDone(current, true),
                )
              }
            >
              {tTodos.sort.done}
            </Button>
            <Button
              variant="ghost"
              onClick={() =>
                void undoableWithToast(tTodos.taskDeleted, tTodos.taskDeleted, () =>
                  deleteTask(current.id),
                )
              }
            >
              {tTodos.sort.remove}
            </Button>
          </div>
        </div>
      ) : (
        <div className={styles.card} data-testid="inbox-sorter-done">
          <span className={styles.title}>
            {total === 0 || skipped.length === 0
              ? tTodos.sort.empty
              : tTodos.sort.skippedLeft(skipped.length)}
          </span>
          <div className={styles.actions}>
            {skipped.length > 0 ? (
              <Button onClick={() => setSkipped([])}>{tTodos.sort.again}</Button>
            ) : null}
            <Button variant="primary" onClick={onClose}>
              {tTodos.sort.close}
            </Button>
          </div>
        </div>
      )}
    </Dialog>
  );
}

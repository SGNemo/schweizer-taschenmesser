import type { ReactNode } from 'react';
import type { Stored } from '@/core/db/types';
import { seriesKey, type Streak } from '../progress';
import type { Task } from '../schema';
import { TaskDetail } from './TaskDetail';
import styles from '../routes/todos.module.css';

type StoredTask = Stored<Task>;

interface Props {
  detail: StoredTask;
  /** The lake above the detail, or nothing. */
  lake: ReactNode;
  listName: string;
  person: string | undefined;
  tasks: StoredTask[] | undefined;
  day: string;
  streaks: Map<string, Streak> | undefined;
  onEdit: () => void;
  onFocus: () => void;
  onClose: () => void;
}

/** Master–detail: the panel beside the list with the picked task (and the lake above it). */
export function DetailAside({
  detail,
  lake,
  listName,
  person,
  tasks,
  day,
  streaks,
  onEdit,
  onFocus,
  onClose,
}: Props) {
  return (
    // the lake stays in view while a ToDo is open: above its detail, in the same column
    <div className={styles.asideStack}>
      {lake}
      <TaskDetail
        task={detail}
        listName={listName}
        person={person}
        subtasks={(tasks ?? []).filter((x) => x.parentId === detail.id)}
        day={day}
        onEdit={onEdit}
        onFocus={detail.done || detail.parentId ? undefined : onFocus}
        streak={!detail.done && detail.recurrence ? streaks?.get(seriesKey(detail.id)) : undefined}
        onClose={onClose}
      />
    </div>
  );
}

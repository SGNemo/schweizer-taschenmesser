import type { Stored } from '@/core/db/types';
import { PlanMark } from '@/core/entitylinks/PlanMark';
import { describeRecurrence } from '@/core/recurrence/describe';
import { formatDay, relativeDayLabel } from '@/core/time/dates';
import { t } from '@/strings';
import { Button, DetailPanel } from '@/ui';
import { tFocus } from '@/strings.focus';
import type { Streak } from '../progress';
import type { Task } from '../schema';
import { tTodos } from '@/strings.todos';

/** Yesterday, today or tomorrow: only then the relative word ("Heute") says more than the date itself. */
const near = (date: string, day: string): boolean =>
  relativeDayLabel(date, day) !== formatDay(date, 'EEE, d. MMM');

/**
 * The task picked in the list, in the panel of the wide page (master–detail): its list, what it holds in words and
 * its note. Ticking, "Auf heute" and "Später" stay with the row; changing it is the dialog behind "Bearbeiten".
 */
export function TaskDetail({
  task,
  listName,
  person,
  subtasks,
  day,
  onEdit,
  onFocus,
  streak,
  onClose,
}: {
  task: Stored<Task>;
  listName: string;
  /** Name of the person the task is for. */
  person?: string;
  subtasks: readonly Stored<Task>[];
  day: string;
  onEdit: () => void;
  /** Starts a focus round for the task (not offered for a done task or a subtask). */
  onFocus?: () => void;
  /** „n in Folge“ of the series (an opt-in setting): left the row with the diet (T1). */
  streak?: Streak;
  onClose: () => void;
}) {
  const checklist = task.checklist ?? [];
  const facts = [
    ...(task.dueDate
      ? [
          {
            label: tTodos.due,
            // The row carries the tone ("Überfällig", "Heute"); here the same fact is plain text, once.
            value: (() => {
              const date = task.dueTime
                ? tTodos.dueAt(formatDay(task.dueDate, 'EEEE, d. MMMM yyyy'), task.dueTime)
                : formatDay(task.dueDate, 'EEEE, d. MMMM yyyy');
              return near(task.dueDate, day)
                ? `${date} · ${relativeDayLabel(task.dueDate, day)}`
                : date;
            })(),
          },
        ]
      : []),
    ...(task.startDate && task.startDate > day
      ? [{ label: tTodos.detail.starts, value: formatDay(task.startDate, 'EEEE, d. MMMM yyyy') }]
      : []),
    ...(task.priority > 0 ? [{ label: tTodos.priority, value: tTodos.prio[task.priority] }] : []),
    ...(task.estimateMin
      ? [{ label: tTodos.estimate, value: tTodos.estimateMin(task.estimateMin) }]
      : []),
    ...(task.recurrence
      ? [{ label: t.recurrence.label, value: describeRecurrence(task.recurrence) }]
      : []),
    ...(streak
      ? [
          {
            label: tTodos.detail.streak,
            value:
              streak.rest > 0
                ? tFocus.progress.streakRest(streak.streak)
                : tFocus.progress.streak(streak.streak),
          },
        ]
      : []),
    ...(person ? [{ label: t.assign.label, value: person }] : []),
    ...(task.tags?.length
      ? [{ label: tTodos.tags.label, value: task.tags.map((x) => `#${x}`).join(' ') }]
      : []),
    ...(subtasks.length
      ? [
          {
            label: tTodos.subtasks,
            value: tTodos.progress(subtasks.filter((x) => x.done).length, subtasks.length),
          },
        ]
      : []),
    ...(checklist.length
      ? [
          {
            label: tTodos.checklist.title,
            value: tTodos.checklist.progress(
              checklist.filter((c) => c.done).length,
              checklist.length,
            ),
          },
        ]
      : []),
    ...(task.note ? [{ label: t.form.note, value: task.note }] : []),
  ];
  return (
    <DetailPanel
      testId="task-detail"
      eyebrow={listName}
      title={task.title}
      mark={
        task.parentId ? undefined : (
          <PlanMark module="todos" id={task.id} variant="detail" done={task.done} />
        )
      }
      facts={facts}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onEdit} data-row-edit>
            {t.actions.edit}
          </Button>
          {onFocus ? (
            <Button variant="ghost" onClick={onFocus}>
              {t.focus.mode.title}
            </Button>
          ) : null}
        </>
      }
    />
  );
}

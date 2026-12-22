import { useRef, useState } from 'react';
import type { Stored } from '@/core/db/types';
import { pastDay, relativeDayLabel } from '@/core/time/dates';
import { useUiStore } from '@/stores/ui';
import { Button, MetaChips, Progress, RowMenu, type RowMenuItem } from '@/ui';
import { ListDot } from './ListDot';
import { compareTasks } from '../logic';
import type { Task } from '../schema';
import { TODO_VIEWS, viewOf, type TodoView } from '../views';
import styles from '../routes/todos.module.css';
import { tTodos } from '@/strings.todos';

type StoredTask = Stored<Task>;

interface Props {
  tasks: StoredTask[];
  day: string;
  onOpen: (task: StoredTask) => void;
  /** Moves a card into a column (drag, the "⋯" menu, or "Auf morgen"). */
  onMove: (task: StoredTask, to: TodoView) => void;
  onTomorrow: (task: StoredTask) => void;
  /** The planner module is on: a day it gave a thing decides the column (`viewOf`). */
  planner?: boolean;
  /** T1: the name of a task's list, for the card's hue dot. */
  listName?: (listId: string) => string;
  /** T1: every task, the subtasks among them: the card's step bar counts them with the checklist. */
  all?: readonly StoredTask[];
}

/** T1: the steps of a card – its subtasks and checklist lines – as done of total (the card's step bar). */
export function stepsOf(
  task: Pick<Task, 'checklist'> & { id: string },
  all: readonly Pick<Task, 'done' | 'parentId'>[] = [],
): { done: number; total: number } {
  const subs = all.filter((x) => x.parentId === task.id);
  const lines = task.checklist ?? [];
  return {
    done: subs.filter((x) => x.done).length + lines.filter((c) => c.done).length,
    total: subs.length + lines.length,
  };
}

/**
 * Four columns (Heute · Demnächst · Irgendwann · Erledigt). A card moves by dragging it onto a
 * column or from its "⋯" menu (the keyboard and touch way); every move is one undoable change made by the page.
 */
export function BoardView({
  tasks,
  day,
  onOpen,
  onMove,
  onTomorrow,
  planner = false,
  listName,
  all = [],
}: Props) {
  const [over, setOver] = useState<TodoView | null>(null);
  // The dragged card's id lives here, not only in the DataTransfer (browsers differ in what they keep).
  const dragged = useRef<string | null>(null);
  const columns = TODO_VIEWS.map((view) => ({
    view,
    cards: tasks.filter((x) => viewOf(x, day, planner) === view).sort(compareTasks),
  }));
  return (
    <>
      <p className={styles.boardHint}>{tTodos.board.hint}</p>
      {/* Scrolls sideways on narrow screens: a named keyboard stop, so the arrow keys reach the far columns. */}
      <div
        className={styles.board}
        data-testid="todos-board"
        role="region"
        aria-label={tTodos.board.label}
        tabIndex={0}
      >
        {columns.map(({ view, cards }) => (
          <section
            key={view}
            data-view={view}
            className={`${styles.column} ${over === view ? styles.columnOver : ''}`}
            aria-label={tTodos.views[view]}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(view);
            }}
            onDragLeave={() => setOver((v) => (v === view ? null : v))}
            onDrop={(e) => {
              e.preventDefault();
              setOver(null);
              const id = dragged.current ?? e.dataTransfer.getData('text/plain');
              dragged.current = null;
              const task = tasks.find((x) => x.id === id);
              if (task && viewOf(task, day, planner) !== view) onMove(task, view);
            }}
          >
            <h3 className={styles.columnTitle}>
              {tTodos.views[view]} <span className={styles.columnCount}>{cards.length}</span>
            </h3>
            {cards.length === 0 ? <p className={styles.columnEmpty}>{tTodos.board.empty}</p> : null}
            <ul className={styles.cards}>
              {cards.map((task) => (
                <Card
                  key={task.id}
                  task={task}
                  view={view}
                  day={day}
                  onOpen={onOpen}
                  onMove={onMove}
                  onTomorrow={onTomorrow}
                  listName={listName}
                  all={all}
                  onDragStart={(id) => (dragged.current = id)}
                />
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

function Card({
  task,
  view,
  day,
  onOpen,
  onMove,
  onTomorrow,
  onDragStart,
  listName,
  all,
}: {
  task: StoredTask;
  view: TodoView;
  day: string;
  onDragStart: (id: string) => void;
  onOpen: Props['onOpen'];
  onMove: Props['onMove'];
  onTomorrow: Props['onTomorrow'];
  listName: Props['listName'];
  all: readonly StoredTask[];
}) {
  const [open, setOpen] = useState(false);
  const tidy = useUiStore((s) => s.pictures === 'tidy');
  const steps = stepsOf(task, all);
  const list = listName?.(task.listId);
  // T1 (P5): the card carries the list as a hue dot, the due date as its one chip and the steps as a bar.
  const passed = !!task.dueDate && task.dueDate < day && !task.done;
  const dueLabel = task.dueDate
    ? passed
      ? tTodos.board.wasDue(pastDay(task.dueDate, day))
      : relativeDayLabel(task.dueDate, day)
    : undefined;
  const items: RowMenuItem[] = TODO_VIEWS.filter((v) => v !== view).map((v) => ({
    id: `move-${v}`,
    label: tTodos.board.moveTo(tTodos.views[v]),
    onSelect: () => onMove(task, v),
  }));
  return (
    <li
      className={styles.card}
      draggable
      onDragStart={(e) => {
        onDragStart(task.id);
        e.dataTransfer.setData('text/plain', task.id);
        e.dataTransfer.effectAllowed = 'move';
      }}
    >
      <button type="button" draggable className={styles.cardTitle} onClick={() => onOpen(task)}>
        {task.title}
      </button>
      <span className={styles.cardFacts}>
        {list || dueLabel ? (
          <MetaChips
            lead={list ? <ListDot id={task.listId} name={list} /> : undefined}
            items={dueLabel ? [{ icon: 'calendar', label: dueLabel }] : []}
          />
        ) : null}
        {steps.total > 0 ? (
          <span className={styles.cardSteps}>
            {tidy ? null : (
              <span className={styles.cardStepTrack}>
                <Progress
                  value={steps.done}
                  max={steps.total}
                  label={task.title}
                  valueText={tTodos.checklist.progress(steps.done, steps.total)}
                  thin
                />
              </span>
            )}
            {tTodos.progress(steps.done, steps.total)}
          </span>
        ) : null}
      </span>
      <span className={styles.cardActions}>
        {view === 'today' ? (
          <Button size="sm" variant="ghost" onClick={() => onTomorrow(task)}>
            {tTodos.moveTomorrow}
          </Button>
        ) : null}
        <RowMenu label={tTodos.moreOptions} open={open} onOpenChange={setOpen} items={items} />
      </span>
    </li>
  );
}

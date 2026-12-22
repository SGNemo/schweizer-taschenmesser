import { useId } from 'react';
import { copyData } from '@/core/db/copy';
import type { Stored } from '@/core/db/types';
import { PlanMarkWords } from '@/core/entitylinks/PlanMark';
import type { PlanMarkState } from '@/core/entitylinks/planMarkRead';
import { pastDay, relativeDayLabel } from '@/core/time/dates';
import { DATE_PRESETS, presetDate } from '@/core/time/quickShift';
import { changeWithUndo, deleteWithUndo, undoableWithToast } from '@/core/undo/withToast';
import { t } from '@/strings';
import { tTodos } from '@/strings.todos';
import { useUiStore } from '@/stores/ui';
import {
  Button,
  DoneTick,
  ItemList,
  ItemRow,
  MetaChips,
  type MetaChip,
  Progress,
  type RowMenuItem,
} from '@/ui';
import { dueTone } from '../logic';
import type { PlanState } from '../planState';
import { seriesKey, type Streak } from '../progress';
import { deleteTask, taskRepo } from '../repo';
import { rowPlanEntry } from '../rowPlan';
import type { Task } from '../schema';
import { moveDue, postpone } from '../taskActions';
import { ListDot } from './ListDot';
import styles from '../routes/todos.module.css';

type StoredTask = Stored<Task>;

export interface RowProps {
  task: StoredTask;
  subs: StoredTask[];
  allSubs: StoredTask[];
  day: string;
  /** The task's list, drawn as a hue dot in the "all" view (T1). */
  list?: { id: string; name: string };
  /** Name of the person the task is for. */
  person?: string;
  sub?: boolean;
  /** Calm wording: an old date is a plain date, not "Überfällig" in red. */
  calm?: boolean;
  /** A visible "Morgen" button (the Heute view). */
  quickTomorrow?: boolean;
  /** While the planner is on: where the task stands in the plan (a quiet line under the title; todos-plan-state). */
  plan?: PlanState;
  /** The shared mark „Im Plan · Mi“, read from the planner's rows (`core/entitylinks/PlanMark.tsx`); words in the meta. */
  mark?: PlanMarkState;
  /** „im Plan: Mi“ → the planner on that day; „noch nicht im Plan“ / „In den Plan …“ → the day choice. */
  onPlanShow?: (mark: PlanMarkState) => void;
  onPlanChoose?: (task: StoredTask) => void;
  /** The selection of „Auswählen“: a checkbox on the row. */
  selectable?: boolean;
  selected?: boolean;
  onSelectChange?: (task: StoredTask, extend: boolean) => void;
  /** "n in Folge" of the task's series (shown on the open instance only). */
  streaks?: Map<string, Streak>;
  /** T1: the task was just added here – a short mark (opacity only) while it scrolls into view. */
  fresh?: boolean;
  /** The planner module is on: the menu offers one plan entry and „Heute“ among the due dates (QA 7 T9). */
  plannerOn?: boolean;
  onToggle: (task: StoredTask, done: boolean) => void;
  onOpen: (task: StoredTask) => void;
  /** Master–detail (wide page): the id of the task shown in the panel, and the way into its dialog. */
  currentId?: string;
  onEdit?: (task: StoredTask) => void;
}

export function TaskRow({
  task,
  subs,
  allSubs,
  day,
  list,
  person,
  sub,
  calm,
  quickTomorrow,
  plan,
  mark,
  onPlanShow,
  onPlanChoose,
  selectable,
  selected,
  onSelectChange,
  streaks,
  fresh,
  plannerOn,
  onToggle,
  onOpen,
  currentId,
  onEdit,
}: RowProps) {
  const tone = dueTone(task.dueDate, task.done, day);
  // calm: a passed deadline stands in „Heute“ and is said in words („war am Di. fällig“, QA 8 H1), never red
  const since = calm && tone === 'overdue';
  const streak = !task.done && task.recurrence ? streaks?.get(seriesKey(task.id)) : undefined;
  const prioId = useId();
  const tidy = useUiStore((s) => s.pictures === 'tidy');
  // T10: „Auf morgen“ (the calm „Später“ rule, as the swipe) is the menu's first entry for every open task – no setting.
  const tomorrowItem: RowMenuItem = {
    id: 'later',
    label: tTodos.moveTomorrow,
    onSelect: () => postpone(task, day),
  };
  const notToday = task.dueDate !== day;
  // Without the planner „Auf heute“ follows it (UI audit 2026-11, click path "ToDo auf heute"). While the planner is on
  // it distributes the day, so the menu has exactly one way into the plan (T9) and „Heute“ is only a due date: the first
  // of „Fälligkeit“, directly before „Morgen“ – it still sets nothing but the date.
  const todayItem: RowMenuItem[] =
    notToday && !plannerOn
      ? [
          {
            id: 'today',
            label: tTodos.moveToday,
            onSelect: () => moveDue(task, presetDate('today', day)),
          },
        ]
      : [];
  const dueMenu: RowMenuItem[] = DATE_PRESETS.filter(
    (p) => p !== 'today' || (plannerOn && notToday),
  ).map((p) => ({
    id: `due-${p}`,
    group: tTodos.due,
    label: t.ui.datePresets[p],
    onSelect: () => moveDue(task, presetDate(p, day)),
  }));
  if (task.dueDate)
    dueMenu.push({
      id: 'due-none',
      group: tTodos.due,
      label: tTodos.noDue,
      onSelect: () => moveDue(task, undefined),
    });
  const prioMenu: RowMenuItem[] = ([3, 0] as const)
    .filter((p) => p !== task.priority)
    .map((p) => ({
      id: `prio-${p}`,
      group: tTodos.priority,
      label: tTodos.prio[p],
      onSelect: () =>
        void changeWithUndo(() => taskRepo.update(task.id, { priority: p }), tTodos.changed),
    }));
  // The due date is the row's one icon chip; a passed one names its day („war am Mo. fällig“, never a count of
  // days), the tone itself is the row's `tone`.
  const passed = tone === 'overdue';
  const dueLabel = !task.dueDate
    ? ''
    : passed
      ? t.time.overdueOn(pastDay(task.dueDate, day))
      : (relativeDayLabel(task.dueDate, day) as string);
  const chips: MetaChip[] = task.dueDate
    ? [
        {
          icon: 'calendar',
          // a passed deadline names its day, its time adds nothing
          label: task.dueTime && !passed ? tTodos.dueAt(dueLabel, task.dueTime) : dueLabel,
        },
      ]
    : [];
  // What the row no longer says: counted as „+n“, it stands in the detail panel (and in the editor on the phone).
  const hidden = [
    !!person,
    !!(task.startDate && task.startDate > day),
    !!task.recurrence,
    !!task.tags?.length,
    !!task.checklist?.length,
    !!streak,
  ].filter(Boolean).length;
  const showPrio = task.priority >= 2 && !task.done;
  const planItem = rowPlanEntry({
    mark,
    plan,
    onPlanShow,
    onPlanChoose: onPlanChoose && (() => onPlanChoose(task)),
  });
  return (
    <ItemRow
      title={task.title}
      done={task.done}
      current={currentId === task.id}
      selectable={selectable}
      selected={selected}
      onSelectChange={onSelectChange ? (_, extend) => onSelectChange(task, extend) : undefined}

      tone={tone === 'overdue' && !since ? 'overdue' : tone === 'today' ? 'today' : undefined}
      className={[styles.taskRow, sub ? styles.sub : '', fresh ? styles.fresh : '']
        .filter(Boolean)
        .join(' ')}
      rowKey={`todos:${task.id}`}
      onOpen={() => onOpen(task)}
      onRename={(title) =>
        void changeWithUndo(() => taskRepo.update(task.id, { title }), tTodos.changed)
      }
      onSwipeRight={() => onToggle(task, !task.done)}
      swipeRightLabel={task.done ? tTodos.markedOpen : tTodos.markedDone}
      onSwipeLeft={task.done ? undefined : () => postpone(task, day)}
      swipeLeftLabel={tTodos.moveTomorrow}
      menu={[
        // On a wide page the row shows the task in the panel: its dialog is also one entry here.
        ...(onEdit
          ? [{ id: 'edit', label: t.actions.edit, onSelect: () => onEdit(task) } as RowMenuItem]
          : []),
        // „Auf morgen“ first (T10), then „Auf heute“ (planner off) or the one plan entry (planner on, T9).
        ...(task.done ? [] : [tomorrowItem, ...todayItem]),
        ...planItem,
        ...(task.done ? [] : dueMenu),
        ...(task.done ? [] : prioMenu),
        {
          id: 'duplicate',
          label: t.actions.duplicate,
          onSelect: () =>
            void undoableWithToast(t.actions.duplicated, t.actions.duplicated, () =>
              // A copy is the user's: the planner's mark stays with the original.
              taskRepo.create({
                ...copyData(task),
                done: false,
                completedAt: undefined,
                planMark: undefined,
              }),
            ),
        },
        {
          id: 'delete',
          label: t.actions.delete,
          danger: true,
          onSelect: () => void deleteWithUndo(() => deleteTask(task.id), tTodos.taskDeleted),
        },
      ]}
      end={
        quickTomorrow && !task.done ? (
          <Button
            variant="ghost"
            size="sm"
            className={styles.rowQuick}
            onClick={() => postpone(task, day)}
            aria-label={tTodos.moveTomorrowNamed(task.title)}
            data-testid="move-tomorrow"
          >
            {tTodos.moveTomorrow}
          </Button>
        ) : undefined
      }
      // T4: while „Auswählen“ runs the row has one control – the selection box; the tick waits until it ends.
      // T1: the priority stays a mark at the tick (a medium or high one of an open task), said in words for a screen reader.
      lead={
        selectable ? undefined : (
          <span className={styles.tickWrap}>
            <DoneTick
              label={task.title}
              data-row-tick
              checked={task.done}
              onChange={(on) => onToggle(task, on)}
              aria-describedby={showPrio ? prioId : undefined}
            />
            {showPrio ? (
              <>
                <span className={styles.prioMark} data-prio={task.priority} aria-hidden="true">
                  {task.priority === 3 ? '▲' : '△'}
                </span>
                <span id={prioId} className="sr-only">
                  {tTodos.priorityMark(tTodos.prio[task.priority]!)}
                </span>
              </>
            ) : null}
          </span>
        )
      }
      // T1 (CONCEPT P5): the list as a hue dot, at most two chips – the due date (icon chip) and the place in the plan
      // (state chip) – and the step bar. Start date, repeat, tags, checklist, person and „n in Folge“ are in the detail;
      // „+n“ counts them.
      meta={
        <span className={styles.meta}>
          <span className={styles.metaLead}>
            {list ? <ListDot id={list.id} name={list.name} /> : null}
            <MetaChips items={chips} state={mark ? <PlanMarkWords state={mark} /> : undefined} />
          </span>
          {hidden > 0 ? (
            <span className={styles.more}>
              <span aria-hidden="true">{t.ui.rowPieces.more(hidden)}</span>
              <span className="sr-only">{t.ui.rowPieces.moreLabel(hidden)}</span>
            </span>
          ) : null}
          {allSubs.length > 0 ? (
            <span className={styles.subProgress}>
              {tidy ? null : (
                <span className={styles.subTrack}>
                  <Progress
                    value={allSubs.filter((x) => x.done).length}
                    max={allSubs.length}
                    label={task.title}
                  />
                </span>
              )}
              {tTodos.progress(allSubs.filter((x) => x.done).length, allSubs.length)}
            </span>
          ) : null}
        </span>
      }
    >
      {subs.length > 0 ? (
        <ItemList>
          {subs.map((s) => (
            <TaskRow
              key={s.id}
              task={s}
              subs={[]}
              allSubs={[]}
              day={day}
              sub
              calm={calm}
              quickTomorrow={quickTomorrow}
              streaks={streaks}
              onToggle={onToggle}
              onOpen={onOpen}
              currentId={currentId}
              onEdit={onEdit}
            />
          ))}
        </ItemList>
      ) : null}
    </ItemRow>
  );
}

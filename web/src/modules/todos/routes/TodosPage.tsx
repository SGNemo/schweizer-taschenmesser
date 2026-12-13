import { useLiveQuery } from 'dexie-react-hooks';
import { useBackToPlan } from '@/core/entitylinks/returnTo';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { copyData } from '@/core/db/copy';
import type { Stored } from '@/core/db/types';
import { undoable } from '@/core/undo';
import { skipSuggestion } from '@/core/focus/state';
import { usePageChrome } from '@/core/shell/pageChrome';
import { useWriteAvailable, useWriteLabel } from '@/core/shell/writeAvailable';
import { useModuleStates } from '@/core/modules/activation';
import { PlanMarkWords, usePlanMarks } from '@/core/entitylinks/PlanMark';
import { planMarkPath, type PlanMarkState } from '@/core/entitylinks/planMarkRead';
import { planFacts, requestManyIntoPlan } from '@/core/entitylinks/planRow';
import { useFocusSettings } from '@/core/settings/focus';
import { useSettings } from '@/core/settings/settings';
import { relativeDayLabel, today } from '@/core/time/dates';
import { pastDay } from '@/core/time/dates';
import { now } from '@/core/time/now';
import { usePageWidthAtLeastPx } from '@/ui/pageWidth';
import { groupByTime } from '@/core/time/groups';
import { DATE_PRESETS, presetDate } from '@/core/time/quickShift';
import { changeWithUndo, deleteWithUndo, undoableWithToast } from '@/core/undo/withToast';
import { t } from '@/strings';
import { tFocus } from '@/strings.focus';
import { latestToastId, useUiStore } from '@/stores/ui';
import {
  Button,
  DoneTick,
  EmptyState,
  GroupedList,
  ItemList,
  Icon,
  ItemRow,
  MetaChips,
  type MetaChip,
  PageAction,
  PageHeader,
  Tabs,
  Progress,
  RowMenu,
  SelectField,
  SelectionBar,
  SplitView,
  type RowMenuItem,
  useAdvancedMenuItem,
  useOpenParam,
  useSelection,
  useSplitView,
} from '@/ui';
import { AddTaskDialog } from '../components/AddTaskDialog';
import { TaskDetail } from '../components/TaskDetail';
import { BoardView } from '../components/BoardView';
import { InboxSorter } from '../components/InboxSorter';
import { TodayCard } from '../components/TodayCard';
import { ListDot } from '../components/ListDot';
import { LakePicture, type LakePlace } from '../components/LakePicture';
import { PlanDayDialog } from '../components/PlanDayDialog';
import {
  PLAN_FILTERS,
  passesPlanFilter,
  planStateOf,
  readPlanFilter,
  writePlanFilter,
  type PlanFilter,
  type PlanState,
} from '../planState';
import { ListEditor } from '../components/ListEditor';
import { TaskEditor } from '../components/TaskEditor';
import { anchorPin, dueTone, groupTasks, isActionable } from '../logic';
import { replan, waitingTasks, type PickTask } from '../next';
import { beginFocus, focusPath } from '../focus';
import { postponePatch } from '../postpone';
import { seriesKey, streaksOf, type Streak } from '../progress';
import { PersonFilter, usePersonFilter } from '@/core/people/PersonFilter';
import { personName, usePeople } from '@/core/people/people';
import { readQuickAdd } from '../quickAdd';
import { tagCounts } from '../tags';
import { listDate, movePatch, TODO_VIEWS, userPlannedFor, viewOf, type TodoView } from '../views';
import { deleteTask, ensureInbox, INBOX_ID, listRepo, setDone, taskRepo } from '../repo';
import type { Task, TodoList } from '../schema';
import { settings } from '../settings';
import { SwipeHint } from '../components/SwipeHint';
import { rowPlanEntry } from '../rowPlan';
import styles from './todos.module.css';
import { useStartDataItems } from '@/core/importer/StartDataMenu';
import { SignatureMark } from '@/ui/identity';
import { markAct } from '@/ui/scene';
import { tTodos } from '@/strings.todos';

type StoredTask = Stored<Task>;

/** T1: how long a new row stays marked (its fade is in `todos.module.css` `.fresh`). */
const FRESH_MS = 1600;
/** T1: after this long a new row that is still not drawn is not in this view: then the toast says it was added. */
const FRESH_CHECK_MS = 500;
/** Z6: the longest the list waits for its rows' last pieces (plan marks, people) before it shows anyway; on a slow
 * phone (4×) they come after about 3.5 s. The same wait as a module page's loading card (PAGE_SLOW_MS). */
const SETTLE_CAP_MS = 4_000;

const ALL = 'all';
const SOMEDAY = 'someday';

/** The page shows the grouped list (default), one of the four views, or the board. */
type PageView = 'list' | TodoView | 'board';
const PAGE_VIEWS: PageView[] = ['list', ...TODO_VIEWS, 'board'];

interface RowProps {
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

function TaskRow({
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
          {list ? <ListDot id={list.id} name={list.name} /> : null}
          <MetaChips items={chips} state={mark ? <PlanMarkWords state={mark} /> : undefined} />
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

/** Moves the due date ("Morgen", "Nächste Woche", none) as one undoable change. */
function moveDue(task: StoredTask, dueDate: string | undefined) {
  void changeWithUndo(
    () => taskRepo.update(task.id, { dueDate, ...anchorPin(task, dueDate) }),
    tTodos.changed,
  );
}

/** "Später": out of today in one step, with the same toast and undo as the card. */
function postpone(task: StoredTask, day: string) {
  void undoableWithToast(tFocus.next.laterDone, tFocus.next.laterDone, () =>
    taskRepo.update(task.id, postponePatch(task, day)),
  ).then(() => skipSuggestion(task.id, day));
}

function toggle(task: StoredTask, done: boolean) {
  // a tick on the page lets the lake's new boat sail in (as the card's ticks do); an un-tick never does
  if (done && !task.parentId) markAct('todos');
  const message = done ? tTodos.markedDone : tTodos.markedOpen;
  void undoableWithToast(message, message, () => setDone(task, done));
}

export default function TodosPage() {
  const lists = useLiveQuery(() => listRepo.active().sortBy('order'), []);
  const tasks = useLiveQuery(() => taskRepo.active().toArray(), []);
  const [prefs] = useSettings('module.todos', settings.schema, settings.defaults);
  const [focus] = useFocusSettings();
  // While the planner module is on, it distributes the open things: the ToDo page's „Neu planen“ and „Alle auf heute“
  // (which rewrite dates) step back, a planner-set later day wins over an older due date (Heute counts what the plan
  // counts, N02) and shows „im Plan“ in Bald.
  const moduleStates = useModuleStates();
  const plannerOn = moduleStates?.planner === true;
  // „Alle · Noch nicht im Plan · Im Plan“ (todos-plan-state): remembered per device; without the planner there is none.
  const [planFilterPick, setPlanFilterPick] = useState<PlanFilter>(readPlanFilter);
  const planFilter: PlanFilter = plannerOn ? planFilterPick : 'all';
  const pickPlanFilter = (f: PlanFilter) => {
    setPlanFilterPick(f);
    writePlanFilter(f);
  };
  const [selecting, setSelecting] = useState(false);
  const [planFor, setPlanFor] = useState<{ ids: string[]; title: string } | null>(null);
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  // The page's one entry: the head's action, the plus on the phone, `?new=1` (quick add) and a shared title
  // (`/todos?new=1&title=…`, from the share page) all open the same small dialog.
  const [adding, setAdding] = useState<{ title: string } | null>(null);
  // T1: the task just added here – marked for a moment and brought into view (cleared after the mark).
  const [fresh, setFresh] = useState<string | null>(null);
  const freshTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const addedCheckTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [editing, setEditing] = useState<StoredTask | null>(null);
  // L6: opened from the plan's „Ganz öffnen“, the first close returns to that day's room.
  const { back: backToPlan } = useBackToPlan();
  useOpenParam((id) => taskRepo.get(id), setEditing);
  const [listTarget, setListTarget] = useState<Stored<TodoList> | 'new' | null>(null);
  // Master–detail (layout `split`): on a wide page a task opens in the panel beside the list, below that width
  // in its dialog (a sheet on the phone). The board has no panel: its four columns take the page.
  const wide = useSplitView();
  const [picked, setPicked] = useState<{ id: string } | 'closed' | null>(null);
  const [sorting, setSorting] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const advancedItem = useAdvancedMenuItem('todos');
  const advanced = advancedItem.checked === true;
  const writeAvailable = useWriteAvailable('todos');
  const writeLabel = useWriteLabel();
  const openWrite = useUiStore((s) => s.openWritePalette);
  const toast = useUiStore((s) => s.toast);
  // The AI entry lives in the page's "⋯" menu.
  usePageChrome({ writeInMenu: true });

  useEffect(() => {
    if (lists && lists.length === 0) void ensureInbox(tTodos.inbox);
  }, [lists]);

  // `?new=1` (Quick-Add) opens the dialog; derived from the URL, as the calendar does it.
  const fromUrl = params.get('new') ? { title: params.get('title') ?? '' } : null;
  const addTarget = adding ?? fromUrl;
  const closeAdd = () => {
    setAdding(null);
    if (params.get('new')) {
      const next = new URLSearchParams(params);
      next.delete('new');
      next.delete('title');
      setParams(next, { replace: true });
    }
  };

  const day = today();
  const rawView = params.get('view');
  const pageView: PageView = PAGE_VIEWS.includes(rawView as PageView)
    ? (rawView as PageView)
    : 'list';
  const tag = params.get('tag') ?? '';
  const selected = params.get('list') ?? ALL;
  const currentList = lists?.find((l) => l.id === selected);
  // Without a chosen list a new ToDo lands in the inbox (sorted later), not in whichever list is first.
  const targetListId =
    currentList?.id ?? lists?.find((l) => l.id === INBOX_ID)?.id ?? lists?.[0]?.id;
  const showDone =
    ((prefs as { showDone?: boolean } | undefined)?.showDone ?? true) &&
    selected !== ALL &&
    selected !== SOMEDAY;

  const forPerson = usePersonFilter();
  const people = usePeople();
  // „fest“ and „Nicht planen“ live in the planner: read from its rows like the „Im Plan“ entries of other modules.
  const openIds = useMemo(
    () =>
      (tasks ?? [])
        .filter((x) => !x.done && !x.someday && !x.parentId)
        .map((x) => x.id)
        .sort()
        .join(','),
    [tasks],
  );
  const facts = useLiveQuery(
    () => (plannerOn ? planFacts('todos', openIds ? openIds.split(',') : []) : undefined),
    [plannerOn, openIds],
  );
  // The mark „Im Plan · Mi“ of every open top-level task, read from the planner in one go (package 10b).
  const markThings = useMemo(
    () => (openIds ? openIds.split(',').map((id) => ({ id })) : []),
    [openIds],
  );
  const marks = usePlanMarks('todos', markThings);
  // Z6: everything below the day's card waits until what a row says is read (lists, people, the plan's marks,
  // the page's settings), so the rows arrive once at their final height instead of growing under the reader. A
  // query that never answers holds nothing back for long (SETTLE_CAP_MS).
  // Both plan queries keep their last answer while the open ids change (the first one is for no task at all):
  // an answer counts once it is not the one from before the ids last changed.
  // (Kept in state and adjusted while rendering, like `selecting` below.)
  const [plan, setPlan] = useState<{
    ids: string;
    facts: unknown;
    marks: unknown;
    staleFacts: unknown;
    staleMarks: unknown;
  }>({ ids: '', facts: undefined, marks: undefined, staleFacts: undefined, staleMarks: undefined });
  let seen = plan;
  if (plan.ids !== openIds || plan.facts !== facts || plan.marks !== marks) {
    seen =
      plan.ids !== openIds
        ? { ids: openIds, facts, marks, staleFacts: plan.facts, staleMarks: plan.marks }
        : { ...plan, facts, marks };
    setPlan(seen);
  }
  const factsFresh = facts !== undefined && facts !== seen.staleFacts;
  const marksFresh = marks !== undefined && marks !== seen.staleMarks;
  const settledNow =
    tasks !== undefined &&
    lists !== undefined &&
    prefs !== undefined &&
    moduleStates !== undefined &&
    people !== undefined &&
    (!plannerOn || (factsFresh && marksFresh));
  const [waitedOut, setWaitedOut] = useState(false);
  useEffect(() => {
    if (settledNow) return;
    const id = setTimeout(() => setWaitedOut(true), SETTLE_CAP_MS);
    return () => clearTimeout(id);
  }, [settledNow]);
  // Once shown, the list stays (a later re-read, e.g. a new task id for the marks, never hides it again).
  const [shown, setShown] = useState(false);
  const settled = shown || settledNow || waitedOut;
  if (settled && !shown) setShown(true);
  // read when the "added" check fires, not when the task was added (the list may come in between)
  const settledRef = useRef(settled);
  useEffect(() => {
    settledRef.current = settled;
  });
  const planOf = useMemo(
    () =>
      (x: StoredTask): PlanState =>
        // While „fest“ / „Nicht planen“ load, no mark yet (a „Nicht planen“ never flashes as „noch nicht im Plan“).
        plannerOn && facts ? planStateOf(x, day, facts.get(x.id)) : { kind: 'none' },
    [plannerOn, day, facts],
  );
  const scoped = useMemo(() => {
    const all = tasks ?? [];
    const matches = (x: StoredTask) =>
      (!forPerson || x.personId === forPerson) && (!tag || !!x.tags?.includes(tag));
    if (pageView === 'list') {
      const inScope =
        selected === SOMEDAY
          ? all.filter((x) => x.someday)
          : all.filter(
              (x) =>
                isActionable(x) &&
                // Not started yet = under "Demnächst", not in the plain list.
                !(x.startDate && x.startDate > day && !x.parentId) &&
                (selected === ALL || x.listId === selected),
            );
      return inScope.filter((x) => (showDone || !x.done) && matches(x));
    }
    // A view picks top-level tasks by their dates; their subtasks and checklist ride along.
    const inList = (x: StoredTask) =>
      selected === ALL || selected === SOMEDAY || x.listId === selected;
    const tops = all.filter(
      (x) =>
        !x.parentId &&
        inList(x) &&
        matches(x) &&
        (pageView === 'board' || viewOf(x, day, plannerOn) === pageView),
    );
    if (pageView === 'board') return tops;
    const ids = new Set(tops.map((x) => x.id));
    return [...tops, ...all.filter((x) => x.parentId && ids.has(x.parentId))];
  }, [tasks, selected, showDone, forPerson, tag, pageView, day, plannerOn]);
  // The plan filter picks top-level tasks; their subtasks ride along (only the main task is a thing of the plan).
  const visible = useMemo(() => {
    if (planFilter === 'all') return scoped;
    const kept = new Set(
      scoped.filter((x) => !x.parentId && passesPlanFilter(planOf(x), planFilter)).map((x) => x.id),
    );
    return scoped.filter((x) => (x.parentId ? kept.has(x.parentId) : kept.has(x.id)));
  }, [scoped, planFilter, planOf]);
  // The number at „Noch nicht im Plan“: what that filter shows in this view, list, tag and person.
  const unplannedCount = useMemo(
    () => scoped.filter((x) => !x.parentId && planOf(x).kind === 'unplanned').length,
    [scoped, planOf],
  );
  const { top, children } = useMemo(() => groupTasks(visible), [visible]);
  const tagList = useMemo(() => tagCounts(tasks ?? []), [tasks]);
  const project = useMemo(() => {
    if (currentList?.kind !== 'project') return null;
    const own = (tasks ?? []).filter((x) => x.listId === currentList.id && !x.parentId);
    return { done: own.filter((x) => x.done).length, total: own.length };
  }, [tasks, currentList]);
  const listName = (id: string) => lists?.find((l) => l.id === id)?.name ?? '';
  const editingSubs = editing
    ? ((tasks ?? []).filter((x) => x.parentId === editing.id) as StoredTask[])
    : [];
  const editingLive = editing ? ((tasks ?? []).find((x) => x.id === editing.id) ?? null) : null;

  async function add(title: string) {
    if (!title.trim() || !targetListId) return;
    const typed = readQuickAdd(title, new Date(now()));
    // One line of feedback; Ctrl+Z still takes it back (no second "Rückgängig" next to the next action's).
    const { result: created } = await undoable(tTodos.added, () =>
      taskRepo.create({
        listId: targetListId,
        title: typed.title,
        done: false,
        priority: typed.priority ?? 0,
        order: 0,
        ...(typed.dueDate ? { dueDate: typed.dueDate } : {}),
        ...(typed.dueDate && typed.dueTime ? { dueTime: typed.dueTime } : {}),
        ...(typed.estimateMin ? { estimateMin: typed.estimateMin } : {}),
        ...(typed.note ? { note: typed.note } : {}),
        ...((selected === SOMEDAY || pageView === 'someday') && !typed.dueDate
          ? { someday: true }
          : {}),
        ...(pageView === 'today' && !typed.dueDate ? userPlannedFor({}, day) : {}),
      }),
    );
    // T1: the new row says it itself (marked, in view); the line „ToDo hinzugefügt.“ only when this view does not
    // show it (another list, a filter, a view it does not belong to) – never a toast over the row it announces.
    clearTimeout(freshTimer.current);
    setFresh(created.id);
    freshTimer.current = setTimeout(() => setFresh(null), FRESH_MS);
    // A newer notice (the task ticked within the wait, which also takes its row away) is never replaced by this one.
    clearTimeout(addedCheckTimer.current);
    const seen = latestToastId();
    addedCheckTimer.current = setTimeout(() => {
      // before the list is shown (Z6) no row can say it yet: no notice then
      if (latestToastId() !== seen || !settledRef.current) return;
      if (!document.querySelector(`[data-row-key="todos:${CSS.escape(created.id)}"]`))
        toast(tTodos.added);
    }, FRESH_CHECK_MS);
  }

  function setParam(key: 'view' | 'tag', value: string | null) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  function select(id: string) {
    const next = new URLSearchParams(params);
    if (id === ALL) next.delete('list');
    else next.set('list', id);
    setParams(next, { replace: true });
  }

  const split = wide && pageView !== 'board';
  // The panel shows the picked task, else the first row as the list shows it (open tasks by time, then done ones).
  const firstShown = useMemo(() => {
    const open = top.filter((x) => !x.done);
    const byTime = groupByTime(open, (x) => listDate(x, day, plannerOn), day);
    const first = byTime.find((g) => g.id === 'today') ?? byTime[0];
    return first?.items[0] ?? top.find((x) => x.done);
  }, [top, day, plannerOn]);
  const detail = !split
    ? undefined
    : picked === 'closed'
      ? undefined
      : ((picked ? visible.find((x) => x.id === picked.id) : undefined) ?? firstShown);
  // beside the list from a content width of 1100 px (the page container's width, kept by its ResizeObserver)
  const lakeBeside = usePageWidthAtLeastPx(1100) !== false;
  const openRow = (task: StoredTask) => (split ? setPicked({ id: task.id }) : setEditing(task));

  const streaks = useMemo(
    () => (focus.streaks && tasks ? streaksOf(tasks, day) : undefined),
    [focus.streaks, tasks, day],
  );
  // „Auswählen“ (todos-plan-state): several tasks into the plan at once. Only things of the plan can be ticked; the
  // order is the list's, so Shift-click takes the range between.
  const pickable = useMemo(
    () => top.filter((x) => planOf(x).kind !== 'none').map((x) => x.id),
    [top, planOf],
  );
  const selection = useSelection(pickable);
  const chosen = selection.ids;
  const stopSelecting = () => {
    setSelecting(false);
    selection.clear();
  };
  // The planner switched off, or nothing left to tick: the mode ends by itself (adjusted while rendering).
  if (selecting && (!plannerOn || pickable.length === 0)) {
    setSelecting(false);
    selection.clear();
  }
  function showInPlanner(mark: PlanMarkState) {
    void navigate(planMarkPath(mark));
  }
  function intoPlan(ids: readonly string[], date: string | null) {
    stopSelecting();
    void requestManyIntoPlan(
      ids.map((id) => ({ module: 'todos', id })),
      date,
    );
  }
  const groups = useMemo(() => {
    const open = top.filter((x) => !x.done);
    const row = (task: StoredTask) => (
      <TaskRow
        key={task.id}
        task={task}
        subs={children.get(task.id) ?? []}
        allSubs={(tasks ?? []).filter((x) => x.parentId === task.id)}
        day={day}
        list={
          selected === ALL || selected === SOMEDAY
            ? { id: task.listId, name: listName(task.listId) }
            : undefined
        }
        person={personName(people, task.personId)}
        calm={focus.calmAttention}
        quickTomorrow={pageView === 'today'}
        plan={planOf(task)}
        mark={marks?.get(task.id)}
        onPlanShow={showInPlanner}
        onPlanChoose={(x) => setPlanFor({ ids: [x.id], title: tTodos.plan.title(x.title) })}
        selectable={selecting && planOf(task).kind !== 'none'}
        selected={selection.isSelected(task.id)}
        onSelectChange={(x, extend) => selection.toggle(x.id, extend)}
        streaks={streaks}
        fresh={fresh === task.id}
        plannerOn={plannerOn}
        onToggle={toggle}
        onOpen={openRow}
        currentId={detail?.id}
        onEdit={split ? setEditing : undefined}
      />
    );
    // Ü6/T3: „Heute“ is what the head counts (`isToday`) – since QA 8 H1 the passed deadlines too; T2: it comes first.
    // A group of passed dates is left only for what is not on today's list (kept back as „Irgendwann“, not started
    // yet): folded below a „Heute“ while calm.
    const byTime = groupByTime(open, (x) => listDate(x, day, plannerOn), day);
    const hasToday = byTime.some((g) => g.id === 'today');
    const timed = [
      ...byTime.filter((g) => g.id === 'today'),
      ...byTime.filter((g) => g.id !== 'today'),
    ].map((g) => ({
      id: g.id,
      // „Wartet noch“, never „Überfällig“ (FOCUS-GUIDELINES); the red tone stays the switch's
      label:
        g.id === 'overdue' ? t.groups.waiting : (t.groups[g.id as keyof typeof t.groups] as string),
      count: g.items.length,
      tone: g.id === 'overdue' && !focus.calmAttention ? ('overdue' as const) : undefined,
      // folded only below a „Heute“ that leads the page: alone it is the work at hand, never hidden
      defaultClosed: g.id === 'overdue' && focus.calmAttention && hasToday,
      children: <ItemList>{g.items.map(row)}</ItemList>,
    }));
    const done = top.filter((x) => x.done);
    return done.length > 0
      ? [
          ...timed,
          {
            id: 'done',
            label: t.groups.done,
            count: done.length,
            tone: undefined,
            children: <ItemList>{done.map(row)}</ItemList>,
          },
        ]
      : timed;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `row` otherwise reads stable setters, the module-level `toggle` and `selection`/`listName`, which follow `selection.selected`, `planOf` and `lists`
  }, [
    top,
    children,
    tasks,
    day,
    selected,
    focus.calmAttention,
    lists,
    people,
    streaks,
    pageView,
    plannerOn,
    split,
    detail?.id,
    planOf,
    marks,
    selecting,
    selection.selected,
    fresh,
  ]);
  // T1: the new row into view once it is drawn (smooth only without reduced motion; `nearest` never jumps a visible row).
  // Once per new task: a later regroup during the mark never pulls back someone who scrolled away.
  const scrolled = useRef<string | null>(null);
  useEffect(() => {
    if (!fresh || scrolled.current === fresh) return;
    const row = document.querySelector(`[data-row-key="todos:${CSS.escape(fresh)}"]`);
    if (!row) return;
    scrolled.current = fresh;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    row.scrollIntoView?.({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
  }, [fresh, groups, settled]);
  useEffect(
    () => () => {
      clearTimeout(freshTimer.current);
      clearTimeout(addedCheckTimer.current);
    },
    [],
  );
  const inboxOpen = useMemo(
    () =>
      ((tasks ?? []) as StoredTask[])
        .filter(
          (x) => x.listId === INBOX_ID && !x.done && !x.someday && !x.parentId && !x.plannedFor,
        )
        .sort((a, b) => a.createdAt - b.createdAt),
    [tasks],
  );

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
    await beginFocus(task, focus.focusMinutes);
    void navigate(focusPath(id));
  }

  const hasWaiting = useMemo(
    () => waitingTasks((tasks ?? []) as unknown as PickTask[], day).length > 0,
    [tasks, day],
  );
  function replanNow() {
    const moves = replan((tasks ?? []) as unknown as PickTask[], day, focus.planLimit);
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

  // The plan filter emptied the view: a plain line, never the empty state of a page without tasks (the filter stays).
  const filteredOut = planFilter !== 'all' && top.length === 0 && scoped.some((x) => !x.parentId);
  const isEmpty = !!tasks && top.length === 0 && !filteredOut && pageView !== 'board';
  // The lake's place: above the open ToDo; with the detail closed beside the list (≥ 1100 px) or a strip after „Als
  // Nächstes“. None on the board and none on a page without any ToDo (the still lake comes with the first one); a
  // view that is empty for now keeps it – everything ticked off is the day the boats are there.
  const lakePlace: LakePlace | null =
    !tasks || !tasks.some((x) => !x.parentId) || pageView === 'board'
      ? null
      : split && detail
        ? 'aside'
        : split && lakeBeside
          ? 'beside'
          : 'strip';
  const doneSearch = new URLSearchParams(params);
  // the page's filters stay; what only opens something once (quick add, an editor) does not
  for (const k of ['new', 'title', 'open']) doneSearch.delete(k);
  doneSearch.set('view', 'done');
  const lake = (place: LakePlace) => (
    <LakePicture
      place={place}
      tasks={tasks}
      doneHref={pageView === 'done' ? undefined : `?${doneSearch.toString()}`}
    />
  );
  const startItems = useStartDataItems('todos');
  const pageMenu: RowMenuItem[] = [
    {
      id: 'list-all',
      group: tTodos.listGroup,
      label: tTodos.allOpen,
      checked: selected === ALL,
      onSelect: () => select(ALL),
    },
    {
      id: 'list-someday',
      group: tTodos.listGroup,
      label: tTodos.someday,
      checked: selected === SOMEDAY,
      onSelect: () => select(SOMEDAY),
    },
    ...(lists ?? []).map((l) => ({
      id: `list-${l.id}`,
      group: tTodos.listGroup,
      label: l.name,
      checked: selected === l.id,
      onSelect: () => select(l.id),
    })),
    {
      id: 'new-list',
      group: tTodos.moreOptions,
      label: tTodos.newList,
      onSelect: () => setListTarget('new'),
    },
    ...(currentList
      ? [
          {
            id: 'rename-list',
            group: tTodos.moreOptions,
            label: tTodos.renameList,
            onSelect: () => setListTarget(currentList),
          },
        ]
      : []),
    // „Neu planen“ spreads the passed deadlines over the next days (planner off: with it the planner distributes). Since
    // QA 8 H1 they stand in „Heute“, so the way to spread them is one menu entry, not a button on the list.
    ...(!plannerOn && hasWaiting
      ? [
          {
            id: 'replan',
            group: tTodos.moreOptions,
            label: tFocus.waiting.replan,
            onSelect: replanNow,
          },
        ]
      : []),
    { ...advancedItem, group: tTodos.moreOptions },
    ...(writeAvailable
      ? [
          {
            id: 'write',
            group: tTodos.moreOptions,
            label: writeLabel.label,
            onSelect: openWrite,
          },
        ]
      : []),
    // C23: import and setup live here, not in the empty state.
    ...startItems.map((i) => ({ ...i, group: tTodos.moreOptions })),
  ];

  return (
    <>
      <PageHeader
        title={tTodos.title}
        views={
          <Tabs
            label={tTodos.views.label}
            value={pageView}
            options={PAGE_VIEWS.map((v) => ({
              value: v,
              label: v === 'list' ? tTodos.views.all : tTodos.views[v],
            }))}
            onChange={(v) => setParam('view', v === 'list' ? null : v)}
          />
        }
        besideContent
      >
        {/* While nothing is there the empty state owns the filled button of the view. */}
        <PageAction
          short={tTodos.addShort}
          variant={isEmpty ? 'secondary' : 'primary'}
          disabled={!targetListId}
          onClick={() => setAdding({ title: '' })}
        >
          <Icon name="plus" size={18} />
          {tTodos.newTask}
        </PageAction>
        <RowMenu
          label={tTodos.moreOptions}
          open={menuOpen}
          onOpenChange={setMenuOpen}
          items={pageMenu}
        />
      </PageHeader>

      {/* The first row of the page: what is next today. On the phone the page's "⋯" menu lies beside it
          (`besideContent`), so the row is always there and keeps its height while the tasks load. An empty view
          says "nothing" once, in its empty state: the row then keeps only its room (`quiet`). */}
      <TodayCard
        tasks={tasks}
        day={day}
        focusMinutes={focus.focusMinutes}
        planner={plannerOn}
        quiet={isEmpty}
        onStart={(x) => void startFocus(x.id)}
        onLater={(x) => {
          const full = tasks?.find((y) => y.id === x.id);
          if (full) postpone(full, day);
        }}
        onOpen={(x) => {
          const full = tasks?.find((y) => y.id === x.id);
          if (full) openRow(full);
        }}
        onDone={(x) => {
          const full = tasks?.find((y) => y.id === x.id);
          if (full) toggle(full, true);
        }}
      />
      {settled ? (
        <>
          {lakePlace === 'strip' ? <div className={styles.lakeStrip}>{lake('strip')}</div> : null}

          {selected !== ALL ? (
            <p className={styles.filterNote} data-testid="todos-filter">
              {tTodos.showingList(
                selected === SOMEDAY ? tTodos.someday : (currentList?.name ?? tTodos.allOpen),
              )}{' '}
              <button type="button" className={styles.filterReset} onClick={() => select(ALL)}>
                {tTodos.allOpen}
              </button>
            </p>
          ) : null}

          <PersonFilter usedIds={(tasks ?? []).flatMap((x) => (x.personId ? [x.personId] : []))} />
          <div className={styles.layout}>
            <div className={styles.main}>
              {plannerOn && !isEmpty ? (
                <div className={styles.planBar}>
                  {/* One select (T1): „Alle · Noch nicht im Plan · Im Plan“, remembered per device as before. */}
                  <SelectField
                    label={tTodos.plan.filter}
                    labelHidden
                    className={styles.planSelect}
                    value={planFilter}
                    onChange={(e) => {
                      const v = e.target.value;
                      if ((PLAN_FILTERS as readonly string[]).includes(v))
                        pickPlanFilter(v as PlanFilter);
                    }}
                    data-testid="plan-filter"
                  >
                    {PLAN_FILTERS.map((f) => (
                      <option key={f} value={f}>
                        {f === 'unplanned'
                          ? `${tTodos.plan.filters[f]} · ${unplannedCount}`
                          : tTodos.plan.filters[f]}
                      </option>
                    ))}
                  </SelectField>
                  {pageView !== 'board' && pickable.length > 0 ? (
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-pressed={selecting}
                      onClick={() => (selecting ? stopSelecting() : setSelecting(true))}
                      data-testid="todos-select"
                    >
                      {tTodos.plan.select}
                    </Button>
                  ) : null}
                </div>
              ) : null}
              {selecting ? (
                <SelectionBar count={chosen.length} onCancel={stopSelecting}>
                  <Button
                    variant="primary"
                    onClick={() =>
                      setPlanFor({ ids: chosen, title: tTodos.plan.titleMany(chosen.length) })
                    }
                    data-testid="todos-to-plan"
                  >
                    {tTodos.plan.action}
                  </Button>
                  {chosen.length < pickable.length ? (
                    <Button variant="ghost" onClick={selection.selectAll}>
                      {tTodos.plan.selectAll}
                    </Button>
                  ) : null}
                </SelectionBar>
              ) : null}
              {/* Tags are an advanced feature: the chips show in "Mehr Felder" mode or while a tag filters. */}
              {tagList.length > 0 && (advanced || tag) ? (
                <div className={styles.tagBar} role="group" aria-label={tTodos.tags.filter}>
                  <button
                    type="button"
                    className={styles.tagChip}
                    aria-pressed={tag === ''}
                    onClick={() => setParam('tag', null)}
                  >
                    {tTodos.tags.all}
                  </button>
                  {tagList.map(([name, n]) => (
                    <button
                      key={name}
                      type="button"
                      className={styles.tagChip}
                      aria-pressed={tag === name}
                      onClick={() => setParam('tag', tag === name ? null : name)}
                    >
                      {`#${name} · ${n}`}
                    </button>
                  ))}
                </div>
              ) : null}
              {project ? (
                <div className={styles.projectBar} data-testid="project-bar">
                  <div
                    className={styles.projectTrack}
                    role="progressbar"
                    aria-label={currentList?.name}
                    aria-valuemin={0}
                    aria-valuemax={project.total}
                    aria-valuenow={project.done}
                  >
                    <div
                      className={styles.projectFill}
                      style={{
                        width: `${project.total ? (project.done / project.total) * 100 : 0}%`,
                      }}
                    />
                  </div>
                  <span>{tTodos.projectProgress(project.done, project.total)}</span>
                </div>
              ) : null}

              {inboxOpen.length > 0 && (selected === ALL || selected === INBOX_ID) ? (
                <div className={styles.waiting} data-testid="todos-inbox">
                  <span className={styles.waitingText}>
                    <strong>{tTodos.sort.hint(inboxOpen.length)}</strong>
                  </span>
                  <Button onClick={() => setSorting(true)}>{tTodos.sort.title}</Button>
                </div>
              ) : null}

              <SplitView
                enabled={split && detail !== undefined}
                asideLabel={tTodos.detail.label}
                aside={
                  detail ? (
                    // the lake stays in view while a ToDo is open: above its detail, in the same column
                    <div className={styles.asideStack}>
                      {lakePlace === 'aside' ? lake('aside') : null}
                      <TaskDetail
                        task={detail}
                        listName={listName(detail.listId)}
                        person={personName(people, detail.personId)}
                        subtasks={(tasks ?? []).filter((x) => x.parentId === detail.id)}
                        day={day}
                        onEdit={() => setEditing(detail)}
                        onFocus={
                          detail.done || detail.parentId
                            ? undefined
                            : () => void startFocus(detail.id)
                        }
                        streak={
                          !detail.done && detail.recurrence
                            ? streaks?.get(seriesKey(detail.id))
                            : undefined
                        }
                        onClose={() => setPicked('closed')}
                      />
                    </div>
                  ) : null
                }
              >
                {pageView === 'board' ? (
                  <BoardView
                    tasks={top}
                    day={day}
                    onOpen={setEditing}
                    onMove={moveTo}
                    onTomorrow={(x) => postpone(x, day)}
                    planner={plannerOn}
                    listName={listName}
                    all={tasks ?? []}
                  />
                ) : null}
                {pageView !== 'board' ? (
                  // the habits page's `.today`: the list (or the view's empty state) and, beside it (detail closed,
                  // ≥ 1100 px), the lake as a 340 × 250 panel; the wrapper stays in every place so the list is never
                  // remounted when the lake moves
                  <div className={styles.withLake}>
                    <div className={styles.lakeMain}>
                      {isEmpty ? (
                        <EmptyState
                          title={tTodos.empty}
                          testId="todos-empty"
                          motif={<SignatureMark id="todayCard" size={64} />}
                        >
                          {/* B6: the motif, one sentence, one verb. */}
                          <Button
                            variant="primary"
                            onClick={() => setAdding({ title: '' })}
                            data-testid="todos-empty-add"
                          >
                            {tTodos.emptyAction}
                          </Button>
                        </EmptyState>
                      ) : null}
                      {filteredOut ? (
                        <p className={styles.planHint} data-testid="plan-filter-empty">
                          {tTodos.plan.filterEmpty}
                        </p>
                      ) : null}
                      {top.length > 0 ? <SwipeHint /> : null}
                      {top.length > 0 ? (
                        <GroupedList
                          listId={`todos-${selected}`}
                          groups={groups}
                          label={tTodos.title}
                        />
                      ) : null}
                    </div>
                    {lakePlace === 'beside' ? lake('beside') : null}
                  </div>
                ) : null}
              </SplitView>
            </div>
          </div>
        </>
      ) : null}

      {planFor ? (
        <PlanDayDialog
          open
          title={planFor.title}
          day={day}
          onPick={(date) => intoPlan(planFor.ids, date)}
          onClose={() => setPlanFor(null)}
        />
      ) : null}
      <AddTaskDialog
        open={addTarget !== null}
        initialTitle={addTarget?.title}
        ready={!!targetListId}
        onAdd={add}
        onClose={closeAdd}
      />
      <InboxSorter
        open={sorting}
        tasks={inboxOpen}
        lists={(lists ?? []) as Stored<TodoList>[]}
        onClose={() => setSorting(false)}
      />
      <TaskEditor
        task={editingLive}
        subtasks={editingSubs}
        lists={(lists ?? []) as Stored<TodoList>[]}
        onClose={() => {
          setEditing(null);
          backToPlan();
        }}
      />
      <ListEditor
        target={listTarget}
        nextOrder={(lists?.length ?? 0) + 1}
        onClose={(createdId) => {
          setListTarget(null);
          if (createdId) select(createdId);
          else if (
            listTarget !== 'new' &&
            listTarget &&
            !lists?.some((l) => l.id === listTarget.id)
          )
            select(ALL);
        }}
      />
    </>
  );
}

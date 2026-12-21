import { useLiveQuery } from 'dexie-react-hooks';
import { useBackToPlan } from '@/core/entitylinks/returnTo';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import type { Stored } from '@/core/db/types';
import { usePageChrome } from '@/core/shell/pageChrome';
import { useModuleStates } from '@/core/modules/activation';
import { planMarkPath, type PlanMarkState } from '@/core/entitylinks/planMarkRead';
import { requestManyIntoPlan } from '@/core/entitylinks/planRow';
import { useFocusSettings } from '@/core/settings/focus';
import { useSettings } from '@/core/settings/settings';
import { today } from '@/core/time/dates';
import { groupByTime } from '@/core/time/groups';
import { SplitView, useAdvancedMenuItem, useOpenParam, useSplitView } from '@/ui';
import { AddTaskDialog } from '../components/AddTaskDialog';
import { DetailAside } from '../components/DetailAside';
import { TodosHeader } from '../components/TodosHeader';
import { TodosEditors } from '../components/TodosEditors';
import { ListFilterNote } from '../components/ListFilterNote';
import { InboxHint } from '../components/InboxHint';
import { BoardView } from '../components/BoardView';
import { TodayCard } from '../components/TodayCard';
import { PlanDayDialog } from '../components/PlanDayDialog';
import { PlanBar } from '../components/PlanBar';
import { PlanSelectionBar } from '../components/PlanSelectionBar';
import { TagBar } from '../components/TagBar';
import { ProjectBar } from '../components/ProjectBar';
import { TaskListArea } from '../components/TaskListArea';
import { streaksOf } from '../progress';
import { PersonFilter, usePersonFilter } from '@/core/people/PersonFilter';
import { personName, usePeople } from '@/core/people/people';
import { tagCounts } from '../tags';
import { listDate } from '../views';
import { ensureInbox, INBOX_ID, listRepo, taskRepo } from '../repo';
import type { Task, TodoList } from '../schema';
import { settings } from '../settings';
import { ALL, PAGE_VIEWS, SOMEDAY, type PageView } from '../pageViews';
import { useTodoActions } from '../useTodoActions';
import { useLake } from '../useLake';
import { postpone, toggle } from '../taskActions';
import { useSettledRows } from '../useSettledRows';
import { useScopedTasks } from '../useScopedTasks';
import { useAddTask, useScrollToFresh } from '../useAddTask';
import { usePlanFilter, useTaskSelection } from '../useTaskSelection';
import { useTaskGroups } from '../useTaskGroups';
import { usePageMenu } from '../usePageMenu';
import styles from './todos.module.css';
import { tTodos } from '@/strings.todos';

type StoredTask = Stored<Task>;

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
  const { planFilter, pickPlanFilter } = usePlanFilter(plannerOn);
  const [planFor, setPlanFor] = useState<{ ids: string[]; title: string } | null>(null);
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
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
  // The AI entry lives in the page's "⋯" menu.
  usePageChrome({ writeInMenu: true });

  useEffect(() => {
    if (lists && lists.length === 0) void ensureInbox(tTodos.inbox);
  }, [lists]);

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
  const { marks, settled, settledRef, planOf } = useSettledRows({
    tasks,
    loaded: [lists, prefs, moduleStates, people],
    plannerOn,
    day,
  });
  const { addTarget, setAdding, closeAdd, add, fresh } = useAddTask({
    params,
    setParams,
    targetListId,
    selected,
    pageView,
    day,
    settledRef,
  });
  const { scoped, visible, unplannedCount, top, children } = useScopedTasks({
    tasks,
    selected,
    showDone,
    forPerson,
    tag,
    pageView,
    day,
    plannerOn,
    planFilter,
    planOf,
  });
  const tagList = useMemo(() => tagCounts(tasks ?? []), [tasks]);
  const project = useMemo(() => {
    if (currentList?.kind !== 'project') return null;
    const own = (tasks ?? []).filter((x) => x.listId === currentList.id && !x.parentId);
    return { done: own.filter((x) => x.done).length, total: own.length };
  }, [tasks, currentList]);
  const listName = (id: string) => lists?.find((l) => l.id === id)?.name ?? '';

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
  const openRow = (task: StoredTask) => (split ? setPicked({ id: task.id }) : setEditing(task));

  const streaks = useMemo(
    () => (focus.streaks && tasks ? streaksOf(tasks, day) : undefined),
    [focus.streaks, tasks, day],
  );
  const { selecting, setSelecting, pickable, selection, stopSelecting } = useTaskSelection(
    top,
    planOf,
    plannerOn,
  );
  const chosen = selection.ids;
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
  const groups = useTaskGroups({
    top,
    children,
    tasks,
    day,
    selected,
    calm: focus.calmAttention,
    lists,
    listName,
    people,
    streaks,
    pageView,
    plannerOn,
    split,
    detailId: detail?.id,
    planOf,
    marks,
    selecting,
    selection,
    fresh,
    onPlanShow: showInPlanner,
    onPlanChoose: (x) => setPlanFor({ ids: [x.id], title: tTodos.plan.title(x.title) }),
    onOpen: openRow,
    onEdit: setEditing,
  });
  useScrollToFresh(fresh, groups, settled);
  const inboxOpen = useMemo(
    () =>
      ((tasks ?? []) as StoredTask[])
        .filter(
          (x) => x.listId === INBOX_ID && !x.done && !x.someday && !x.parentId && !x.plannedFor,
        )
        .sort((a, b) => a.createdAt - b.createdAt),
    [tasks],
  );

  const { moveTo, startFocus, hasWaiting, replanNow } = useTodoActions({
    tasks,
    day,
    focusMinutes: focus.focusMinutes,
    planLimit: focus.planLimit,
  });

  // The plan filter emptied the view: a plain line, never the empty state of a page without tasks (the filter stays).
  const filteredOut = planFilter !== 'all' && top.length === 0 && scoped.some((x) => !x.parentId);
  const isEmpty = !!tasks && top.length === 0 && !filteredOut && pageView !== 'board';
  const { lakePlace, lake } = useLake({
    tasks,
    pageView,
    split,
    hasDetail: !!detail,
    params,
  });
  const pageMenu = usePageMenu({
    lists,
    selected,
    currentList,
    select,
    onListTarget: setListTarget,
    plannerOn,
    hasWaiting,
    onReplan: replanNow,
    advancedItem,
  });
  const byId = (x: { id: string }) => tasks?.find((y) => y.id === x.id);

  return (
    <>
      <TodosHeader
        pageView={pageView}
        onView={(v) => setParam('view', v === 'list' ? null : v)}
        isEmpty={isEmpty}
        canAdd={!!targetListId}
        onAdd={() => setAdding({ title: '' })}
        menu={pageMenu}
        menuOpen={menuOpen}
        onMenuOpenChange={setMenuOpen}
      />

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
          const full = byId(x);
          if (full) postpone(full, day);
        }}
        onOpen={(x) => {
          const full = byId(x);
          if (full) openRow(full);
        }}
        onDone={(x) => {
          const full = byId(x);
          if (full) toggle(full, true);
        }}
      />
      {settled ? (
        <>
          {lakePlace === 'strip' ? <div className={styles.lakeStrip}>{lake('strip')}</div> : null}

          {selected !== ALL ? (
            <ListFilterNote
              name={selected === SOMEDAY ? tTodos.someday : (currentList?.name ?? tTodos.allOpen)}
              onReset={() => select(ALL)}
            />
          ) : null}

          <PersonFilter usedIds={(tasks ?? []).flatMap((x) => (x.personId ? [x.personId] : []))} />
          <div className={styles.layout}>
            <div className={styles.main}>
              {plannerOn && !isEmpty ? (
                <PlanBar
                  planFilter={planFilter}
                  onPlanFilter={pickPlanFilter}
                  unplannedCount={unplannedCount}
                  canSelect={pageView !== 'board' && pickable.length > 0}
                  selecting={selecting}
                  onSelectingToggle={() => (selecting ? stopSelecting() : setSelecting(true))}
                />
              ) : null}
              {selecting ? (
                <PlanSelectionBar
                  count={chosen.length}
                  total={pickable.length}
                  onCancel={stopSelecting}
                  onPlan={() =>
                    setPlanFor({ ids: chosen, title: tTodos.plan.titleMany(chosen.length) })
                  }
                  onSelectAll={selection.selectAll}
                />
              ) : null}
              {/* Tags are an advanced feature: the chips show in "Mehr Felder" mode or while a tag filters. */}
              {tagList.length > 0 && (advanced || tag) ? (
                <TagBar tags={tagList} tag={tag} onTag={(name) => setParam('tag', name)} />
              ) : null}
              {project ? (
                <ProjectBar name={currentList?.name} done={project.done} total={project.total} />
              ) : null}

              {inboxOpen.length > 0 && (selected === ALL || selected === INBOX_ID) ? (
                <InboxHint count={inboxOpen.length} onSort={() => setSorting(true)} />
              ) : null}

              <SplitView
                enabled={split && detail !== undefined}
                asideLabel={tTodos.detail.label}
                aside={
                  detail ? (
                    <DetailAside
                      detail={detail}
                      lake={lakePlace === 'aside' ? lake('aside') : null}
                      listName={listName(detail.listId)}
                      person={personName(people, detail.personId)}
                      tasks={tasks}
                      day={day}
                      streaks={streaks}
                      onEdit={() => setEditing(detail)}
                      onFocus={() => void startFocus(detail.id)}
                      onClose={() => setPicked('closed')}
                    />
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
                  <TaskListArea
                    isEmpty={isEmpty}
                    filteredOut={filteredOut}
                    rows={top.length}
                    listId={`todos-${selected}`}
                    groups={groups}
                    lakeBeside={lakePlace === 'beside' ? lake('beside') : null}
                    onAdd={() => setAdding({ title: '' })}
                  />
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
      <TodosEditors
        lists={lists}
        tasks={tasks}
        sorting={sorting}
        inboxOpen={inboxOpen}
        onSortClose={() => setSorting(false)}
        editing={editing}
        onEditClose={() => {
          setEditing(null);
          backToPlan();
        }}
        listTarget={listTarget}
        onListTargetClear={() => setListTarget(null)}
        onSelectList={select}
      />
    </>
  );
}

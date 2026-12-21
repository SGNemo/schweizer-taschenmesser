import { useMemo } from 'react';
import type { Stored } from '@/core/db/types';
import type { PlanMarkState } from '@/core/entitylinks/planMarkRead';
import { personName, type usePeople } from '@/core/people/people';
import { groupByTime } from '@/core/time/groups';
import { t } from '@/strings';
import { ItemList, type useSelection } from '@/ui';
import { TaskRow } from './components/TaskRow';
import { ALL, SOMEDAY, type PageView } from './pageViews';
import type { PlanState } from './planState';
import type { Streak } from './progress';
import type { Task, TodoList } from './schema';
import { toggle } from './taskActions';
import { listDate } from './views';

type StoredTask = Stored<Task>;

interface Inputs {
  top: StoredTask[];
  children: Map<string, StoredTask[]>;
  tasks: StoredTask[] | undefined;
  day: string;
  selected: string;
  calm: boolean;
  lists: Stored<TodoList>[] | undefined;
  listName: (id: string) => string;
  people: ReturnType<typeof usePeople>;
  streaks: Map<string, Streak> | undefined;
  pageView: PageView;
  plannerOn: boolean;
  split: boolean;
  detailId: string | undefined;
  planOf: (x: StoredTask) => PlanState;
  marks: Map<string, PlanMarkState> | undefined;
  selecting: boolean;
  selection: ReturnType<typeof useSelection>;
  fresh: string | null;
  onPlanShow: (mark: PlanMarkState) => void;
  onPlanChoose: (task: StoredTask) => void;
  onOpen: (task: StoredTask) => void;
  onEdit: (task: StoredTask) => void;
}

/** The grouped list's groups: „Heute“ first, then by time, the done ones last – each a list of task rows. */
export function useTaskGroups({
  top,
  children,
  tasks,
  day,
  selected,
  calm,
  lists,
  listName,
  people,
  streaks,
  pageView,
  plannerOn,
  split,
  detailId,
  planOf,
  marks,
  selecting,
  selection,
  fresh,
  onPlanShow,
  onPlanChoose,
  onOpen,
  onEdit,
}: Inputs) {
  return useMemo(() => {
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
        calm={calm}
        quickTomorrow={pageView === 'today'}
        plan={planOf(task)}
        mark={marks?.get(task.id)}
        onPlanShow={onPlanShow}
        onPlanChoose={onPlanChoose}
        selectable={selecting && planOf(task).kind !== 'none'}
        selected={selection.isSelected(task.id)}
        onSelectChange={(x, extend) => selection.toggle(x.id, extend)}
        streaks={streaks}
        fresh={fresh === task.id}
        plannerOn={plannerOn}
        onToggle={toggle}
        onOpen={onOpen}
        currentId={detailId}
        onEdit={split ? onEdit : undefined}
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
      tone: g.id === 'overdue' && !calm ? ('overdue' as const) : undefined,
      // folded only below a „Heute“ that leads the page: alone it is the work at hand, never hidden
      defaultClosed: g.id === 'overdue' && calm && hasToday,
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `row` otherwise reads the page's handlers (stable setters, the module-level `toggle`, `navigate`) and `selection`/`listName`, which follow `selection.selected`, `planOf` and `lists`
  }, [
    top,
    children,
    tasks,
    day,
    selected,
    calm,
    lists,
    people,
    streaks,
    pageView,
    plannerOn,
    split,
    detailId,
    planOf,
    marks,
    selecting,
    selection.selected,
    fresh,
  ]);
}

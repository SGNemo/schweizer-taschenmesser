import { useMemo } from 'react';
import type { Stored } from '@/core/db/types';
import { groupTasks, isActionable } from './logic';
import { ALL, SOMEDAY, type PageView } from './pageViews';
import { passesPlanFilter, type PlanFilter, type PlanState } from './planState';
import type { Task } from './schema';
import { viewOf } from './views';

type StoredTask = Stored<Task>;

interface Inputs {
  tasks: StoredTask[] | undefined;
  selected: string;
  showDone: boolean;
  forPerson: string | null | undefined;
  tag: string;
  pageView: PageView;
  day: string;
  plannerOn: boolean;
  planFilter: PlanFilter;
  planOf: (x: StoredTask) => PlanState;
}

/** What the page shows: the tasks of the list, view, tag and person, then the plan filter, grouped by parent. */
export function useScopedTasks({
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
}: Inputs) {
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
  return { scoped, visible, unplannedCount, top, children };
}

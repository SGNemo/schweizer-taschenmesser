import { useMemo, useState } from 'react';
import type { Stored } from '@/core/db/types';
import { useSelection } from '@/ui';
import { readPlanFilter, writePlanFilter, type PlanFilter, type PlanState } from './planState';
import type { Task } from './schema';

type StoredTask = Stored<Task>;

/** „Alle · Noch nicht im Plan · Im Plan“ (todos-plan-state): remembered per device; without the planner there is none. */
export function usePlanFilter(plannerOn: boolean) {
  const [planFilterPick, setPlanFilterPick] = useState<PlanFilter>(readPlanFilter);
  const planFilter: PlanFilter = plannerOn ? planFilterPick : 'all';
  const pickPlanFilter = (f: PlanFilter) => {
    setPlanFilterPick(f);
    writePlanFilter(f);
  };
  return { planFilter, pickPlanFilter };
}

/**
 * „Auswählen“ (todos-plan-state): several tasks into the plan at once. Only things of the plan can be ticked; the
 * order is the list's, so Shift-click takes the range between.
 */
export function useTaskSelection(
  top: StoredTask[],
  planOf: (x: StoredTask) => PlanState,
  plannerOn: boolean,
) {
  const [selecting, setSelecting] = useState(false);
  const pickable = useMemo(
    () => top.filter((x) => planOf(x).kind !== 'none').map((x) => x.id),
    [top, planOf],
  );
  const selection = useSelection(pickable);
  const stopSelecting = () => {
    setSelecting(false);
    selection.clear();
  };
  // The planner switched off, or nothing left to tick: the mode ends by itself (adjusted while rendering).
  if (selecting && (!plannerOn || pickable.length === 0)) {
    setSelecting(false);
    selection.clear();
  }
  return { selecting, setSelecting, pickable, selection, stopSelecting };
}

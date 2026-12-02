/**
 * The ToDo row's one way into the plan (QA 7 T9, planner ways W6): while the planner is on a row offers exactly one plan
 * entry by its state – „Im Planer zeigen“ once the planner shows the mark „Im Plan · …“, else „In den Plan …“ (its
 * dialog's first choice is today). Without the planner (no mark, plan state `none`) there is none. Pure.
 */
import type { PlanMarkState } from '@/core/entitylinks/planMarkRead';
import { t } from '@/strings';
import type { RowMenuItem } from '@/ui';
import type { PlanState } from './planState';

export function rowPlanEntry({
  mark,
  plan,
  onPlanShow,
  onPlanChoose,
}: {
  mark?: PlanMarkState;
  plan?: PlanState;
  onPlanShow?: (mark: PlanMarkState) => void;
  onPlanChoose?: () => void;
}): RowMenuItem[] {
  if (mark && onPlanShow)
    return [{ id: 'in-planner', label: t.todos.plan.showIn, onSelect: () => onPlanShow(mark) }];
  if (plan && plan.kind !== 'none' && onPlanChoose)
    return [{ id: 'to-plan', label: t.todos.plan.action, onSelect: onPlanChoose }];
  return [];
}

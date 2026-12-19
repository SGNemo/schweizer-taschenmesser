import { tTodos } from '@/strings.todos';
import { Button, SelectionBar } from '@/ui';

interface Props {
  /** How many tasks are ticked. */
  count: number;
  /** How many could be ticked. */
  total: number;
  onCancel: () => void;
  onPlan: () => void;
  onSelectAll: () => void;
}

/** „Auswählen“ running: the ticked tasks into the plan at once, or all of them ticked. */
export function PlanSelectionBar({ count, total, onCancel, onPlan, onSelectAll }: Props) {
  return (
    <SelectionBar count={count} onCancel={onCancel}>
      <Button variant="primary" onClick={onPlan} data-testid="todos-to-plan">
        {tTodos.plan.action}
      </Button>
      {count < total ? (
        <Button variant="ghost" onClick={onSelectAll}>
          {tTodos.plan.selectAll}
        </Button>
      ) : null}
    </SelectionBar>
  );
}

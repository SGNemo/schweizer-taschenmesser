import { tTodos } from '@/strings.todos';
import { Button, SelectField } from '@/ui';
import { PLAN_FILTERS, type PlanFilter } from '../planState';
import styles from '../routes/todos.module.css';

interface Props {
  planFilter: PlanFilter;
  onPlanFilter: (f: PlanFilter) => void;
  /** The number at „Noch nicht im Plan“. */
  unplannedCount: number;
  /** „Auswählen“ is offered (not on the board, and something can be ticked). */
  canSelect: boolean;
  selecting: boolean;
  onSelectingToggle: () => void;
}

/** While the planner is on: the plan filter and „Auswählen“ above the list (todos-plan-state). */
export function PlanBar({
  planFilter,
  onPlanFilter,
  unplannedCount,
  canSelect,
  selecting,
  onSelectingToggle,
}: Props) {
  return (
    <div className={styles.planBar}>
      {/* One select (T1): „Alle · Noch nicht im Plan · Im Plan“, remembered per device as before. */}
      <SelectField
        label={tTodos.plan.filter}
        labelHidden
        className={styles.planSelect}
        value={planFilter}
        onChange={(e) => {
          const v = e.target.value;
          if ((PLAN_FILTERS as readonly string[]).includes(v)) onPlanFilter(v as PlanFilter);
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
      {canSelect ? (
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={selecting}
          onClick={onSelectingToggle}
          data-testid="todos-select"
        >
          {tTodos.plan.select}
        </Button>
      ) : null}
    </div>
  );
}

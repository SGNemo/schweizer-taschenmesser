import type { ComponentProps, ReactNode } from 'react';
import { tTodos } from '@/strings.todos';
import { Button, EmptyState, GroupedList } from '@/ui';
import { SignatureMark } from '@/ui/identity';
import { SwipeHint } from './SwipeHint';
import styles from '../routes/todos.module.css';

interface Props {
  isEmpty: boolean;
  /** The plan filter emptied the view. */
  filteredOut: boolean;
  /** How many top-level rows the list shows. */
  rows: number;
  listId: string;
  groups: ComponentProps<typeof GroupedList>['groups'];
  /** The lake as a panel beside the list (detail closed, ≥ 1100 px), else nothing. */
  lakeBeside: ReactNode;
  onAdd: () => void;
}

/** The list view (not the board): the grouped rows or the view's empty state, and the lake beside it. */
export function TaskListArea({
  isEmpty,
  filteredOut,
  rows,
  listId,
  groups,
  lakeBeside,
  onAdd,
}: Props) {
  return (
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
            <Button variant="primary" onClick={onAdd} data-testid="todos-empty-add">
              {tTodos.emptyAction}
            </Button>
          </EmptyState>
        ) : null}
        {filteredOut ? (
          <p className={styles.planHint} data-testid="plan-filter-empty">
            {tTodos.plan.filterEmpty}
          </p>
        ) : null}
        {rows > 0 ? <SwipeHint /> : null}
        {rows > 0 ? <GroupedList listId={listId} groups={groups} label={tTodos.title} /> : null}
      </div>
      {lakeBeside}
    </div>
  );
}

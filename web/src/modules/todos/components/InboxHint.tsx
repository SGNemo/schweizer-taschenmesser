import { tTodos } from '@/strings.todos';
import { Button } from '@/ui';
import styles from '../routes/todos.module.css';

interface Props {
  /** How many open tasks wait in the inbox. */
  count: number;
  onSort: () => void;
}

/** The inbox has open tasks: the hint and the way into the sorter. */
export function InboxHint({ count, onSort }: Props) {
  return (
    <div className={styles.waiting} data-testid="todos-inbox">
      <span className={styles.waitingText}>
        <strong>{tTodos.sort.hint(count)}</strong>
      </span>
      <Button onClick={onSort}>{tTodos.sort.title}</Button>
    </div>
  );
}

import { tTodos } from '@/strings.todos';
import styles from '../routes/todos.module.css';

interface Props {
  /** The name of the list (or „Irgendwann“) the page shows. */
  name: string;
  onReset: () => void;
}

/** A chosen list says so above the rows, with the way back to all open tasks. */
export function ListFilterNote({ name, onReset }: Props) {
  return (
    <p className={styles.filterNote} data-testid="todos-filter">
      {tTodos.showingList(name)}{' '}
      <button type="button" className={styles.filterReset} onClick={onReset}>
        {tTodos.allOpen}
      </button>
    </p>
  );
}

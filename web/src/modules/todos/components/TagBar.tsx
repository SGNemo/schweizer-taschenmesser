import { tTodos } from '@/strings.todos';
import styles from '../routes/todos.module.css';

interface Props {
  /** Each tag with its count. */
  tags: readonly (readonly [string, number])[];
  /** The tag that filters, `''` for none. */
  tag: string;
  onTag: (tag: string | null) => void;
}

/** The tag chips: „Alle“ and one per tag, a second press on the active one clears the filter. */
export function TagBar({ tags, tag, onTag }: Props) {
  return (
    <div className={styles.tagBar} role="group" aria-label={tTodos.tags.filter}>
      <button
        type="button"
        className={styles.tagChip}
        aria-pressed={tag === ''}
        onClick={() => onTag(null)}
      >
        {tTodos.tags.all}
      </button>
      {tags.map(([name, n]) => (
        <button
          key={name}
          type="button"
          className={styles.tagChip}
          aria-pressed={tag === name}
          onClick={() => onTag(tag === name ? null : name)}
        >
          {`#${name} · ${n}`}
        </button>
      ))}
    </div>
  );
}

import { tTodos } from '@/strings.todos';
import styles from '../routes/todos.module.css';

interface Props {
  /** The project list's name (the bar's label). */
  name: string | undefined;
  done: number;
  total: number;
}

/** A project list's progress: its top-level tasks done of all. */
export function ProjectBar({ name, done, total }: Props) {
  return (
    <div className={styles.projectBar} data-testid="project-bar">
      <div
        className={styles.projectTrack}
        role="progressbar"
        aria-label={name}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
      >
        <div
          className={styles.projectFill}
          style={{
            width: `${total ? (done / total) * 100 : 0}%`,
          }}
        />
      </div>
      <span>{tTodos.projectProgress(done, total)}</span>
    </div>
  );
}

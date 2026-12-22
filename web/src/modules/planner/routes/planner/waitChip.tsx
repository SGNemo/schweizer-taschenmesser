/** The one chip of a thing „Noch ohne Tag“: a proposed day, or the date it has in ToDos. */
import { dayName } from '@/core/plan/explain';
import { formatDay } from '@/core/time/dates';
import { tPlanner } from '@/strings.planner';
import { layHere } from '../../actions';
import type { Board } from '../../board';
import styles from '../planner.module.css';

export function waitChip(
  w: Board['waiting'][number],
  proposed: string | undefined,
  today: string | undefined,
  titles: Record<string, string>,
) {
  const e = w.entry;
  if (!e) return undefined;
  if (proposed)
    return (
      <span className={styles.hintRow} data-testid="proposal-chip">
        <span>
          {w.hardDue
            ? tPlanner.chips.proposalDue(dayName(proposed), dayName(w.hardDue))
            : tPlanner.chips.proposal(dayName(proposed))}
        </span>
        <button
          type="button"
          className={styles.textLink}
          aria-label={tPlanner.chips.takeName(w.title, dayName(proposed))}
          onClick={() => void layHere(e, proposed, titles)}
        >
          {tPlanner.chips.take}
        </button>
      </span>
    );
  if (w.todoDate) {
    const when = `${dayName(w.todoDate)} ${formatDay(w.todoDate, 'd.')}`;
    const ahead = today !== undefined && w.todoDate >= today;
    return (
      <span className={styles.hintRow} data-testid="todo-chip">
        <span>{tPlanner.chips.inTodos(when)}</span>
        {ahead ? (
          <button
            type="button"
            className={styles.textLink}
            aria-label={tPlanner.chips.placeName(w.title, when)}
            onClick={() => void layHere(e, w.todoDate!, titles)}
          >
            {tPlanner.chips.place}
          </button>
        ) : null}
      </span>
    );
  }
  return undefined;
}

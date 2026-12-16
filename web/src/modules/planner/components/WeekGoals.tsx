import { daysBetween } from '@/core/time/dates';
import { Icon } from '@/ui';
import type { WeekGoal } from '../board';
import styles from './WeekGoals.module.css';
import { tPlanner } from '@/strings.planner';

/**
 * „Diese Woche“ (Wochenziele, package C): under the week band, every weekly goal of today with this week's count –
 * „McFit 1 von 3“ – and how many days the week has left. Calm by design (FOCUS-GUIDELINES): no red, no streak, nothing
 * about a goal that cannot be reached any more; „heute dran“ only when every day left is needed, „geschafft“ with a
 * tick once the count is reached. Text only: the turn itself stands in the day's routines group.
 */
export function WeekGoals({ goals, today }: { goals: readonly WeekGoal[]; today: string }) {
  const w = tPlanner.weekGoals;
  if (goals.length === 0) return null;
  const until = goals.find((g) => g.until)?.until;
  // Today counts: on the week's last day one day is left.
  const left = until && until >= today ? daysBetween(today, until) + 1 : undefined;
  return (
    <section className={styles.line} aria-label={w.title} data-testid="week-goals">
      <span className={styles.head} aria-hidden="true">
        {w.title}
      </span>
      <ul className={styles.list}>
        {goals.map((g) => {
          const rest = g.of - g.done;
          const reached = rest <= 0;
          const due = !reached && !g.doneToday && left !== undefined && rest === left;
          return (
            <li key={g.itemKey} className={styles.goal}>
              {reached ? <Icon name="check" size={14} /> : null}
              <span>{g.title}</span>
              <span className={styles.count}>
                {reached ? w.reached : w.count(Math.min(g.done, g.of), g.of)}
              </span>
              {due ? <span className={styles.due}>{w.due}</span> : null}
            </li>
          );
        })}
      </ul>
      {left !== undefined ? <p className={styles.left}>{w.left(left)}</p> : null}
    </section>
  );
}

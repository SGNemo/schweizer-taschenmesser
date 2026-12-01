import type { ReactNode } from 'react';
import type { DueTone } from '@/core/time/due';
import { IconButton } from '../Button';
import { Icon } from '../icons';
import { useWidgetSize, rowsFor } from './size';
import { StateBadge } from './StateBadge';
import { WidgetBody, type WidgetEmpty } from './WidgetBody';
import styles from './Widgets.module.css';

export interface DueEntry {
  key: string;
  title: string;
  /** State from `dueState()`: label on the right plus tone. */
  tone: DueTone;
  label: string;
  /** Optional amount shown before the state ("12,99 €"); a node, so a money card can pass `<Amount>`. */
  amount?: ReactNode;
  /** One-tap action on the row ("bezahlt", "erledigt"); the label names the entry for screen readers. */
  action?: { label: string; run: () => void };
}

/**
 * Due list: summary line on top ("897,89 € offen · 2 überfällig"), rows with the state on the right.
 * Overdue rows come with icon + "war am Di. fällig" (the day, never a count) and stand out; later rows are muted. 3 / 5 / 8 rows.
 */
export function DueList({
  loading,
  summary,
  entries,
  moreLabel,
  foot,
  ...emptyProps
}: WidgetEmpty & {
  loading: boolean;
  /** A node, so a money card can pass a `SensitiveValue` (its reveal) for "Werte ausblenden". */
  summary?: ReactNode;
  entries: DueEntry[];
  /** "+ 4 weitere" style text builder for hidden rows. */
  moreLabel?: (n: number) => string;
  /** Extra text for the last line, after the "+ 4 weitere" part (joined with " · "), or alone when nothing is hidden. */
  foot?: string;
}) {
  const size = useWidgetSize();
  const limit = rowsFor(size, [3, 5, 8]);
  const shown = entries.slice(0, limit);
  const rest = entries.length - shown.length;
  const last = [rest > 0 && moreLabel ? moreLabel(rest) : '', foot ?? '']
    .filter(Boolean)
    .join(' · ');
  return (
    <WidgetBody loading={loading} isEmpty={entries.length === 0} {...emptyProps}>
      {/* A node may hold a block (the note of a `SensitiveValue`): a `div` then, never a `p` inside a `p`. */}
      {typeof summary === 'string' ? (
        <p className={styles.summary}>{summary}</p>
      ) : summary ? (
        <div className={styles.summary}>{summary}</div>
      ) : null}
      <ul className={styles.rows}>
        {shown.map((e) => (
          <li key={e.key} className={styles.dueRow} data-tone={e.tone}>
            <span className={styles.rowTitle}>{e.title}</span>
            {/* Amount, state and action stay one group: on a narrow card it moves under the name as a whole. */}
            <span className={styles.dueTail}>
              {e.amount ? <span className={styles.rowAmount}>{e.amount}</span> : null}
              <StateBadge tone={e.tone} label={e.label} />
              {e.action ? (
                <IconButton label={e.action.label} onClick={e.action.run}>
                  <Icon name="check" size={18} />
                </IconButton>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
      {last ? <p className={styles.sub}>{last}</p> : null}
    </WidgetBody>
  );
}

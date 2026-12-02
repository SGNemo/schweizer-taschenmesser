import type { ReactNode } from 'react';
import { Icon } from '../icons';
import { Progress } from '../Patterns';
import { Ring } from './Ring';
import { useWidgetSize, rowsFor } from './size';
import styles from './Widgets.module.css';
import own from './Bodies.module.css';

export interface FortschrittEntry {
  key: string;
  title: string;
  value: number;
  /** Target of the bar; 0 = no target: the row shows its words only, no bar. */
  max: number;
  /** Right-hand text: "60 % von 400 €", "3 von 5". */
  detail: string;
  /** Set for an overrun, e.g. "27,50 € drüber": danger colour + icon + this text. */
  overText?: string;
  /**
   * Rings only: one small control right under this ring ("+1" of the next open habit, QA round 7 Ü10); under the
   * rings when the card's size leaves this ring out.
   */
  action?: ReactNode;
}

/**
 * The `fortschritt` widget shape (identity v3.1, F05): one row per item as a ring (`kind="rings"`: habits,
 * drives) or a bar (`kind="bars"`: budgets, downloads), filled in the module hue; an overrun is said in words
 * and coloured danger. 2 / 4 / 6 rows by size; rings sit side by side.
 */
export function FortschrittBody({
  kind,
  entries,
  summary,
}: {
  kind: 'rings' | 'bars';
  entries: readonly FortschrittEntry[];
  /** One line above the rows ("2 von 3 geschafft"), the shared widget summary. */
  summary?: string;
}) {
  const size = useWidgetSize();
  const shown = entries.slice(0, rowsFor(size, [2, 4, 6]));
  const pct = (e: FortschrittEntry) => (e.max > 0 ? (100 * e.value) / e.max : 0);
  const head = summary ? <p className={styles.summary}>{summary}</p> : null;
  // an action whose ring the card has no room for stands under the rings, so the one tap never goes missing
  // (with the habit's name beside it, so the tap says what it counts)
  const rest = entries.slice(shown.length).find((e) => e.action);
  if (kind === 'rings')
    return (
      <>
        {head}
        <ul className={own.rings} data-body="fortschritt" data-kind="rings">
          {shown.map((e) => (
            <li key={e.key} className={own.ringItem}>
              {/* The ring's label carries title and detail once; the visible words are the same text. */}
              <Ring
                percent={Math.min(100, pct(e))}
                level={e.overText ? 'full' : 'ok'}
                size={size === 's' ? 'sm' : 'md'}
                label={`${e.title} · ${e.overText ?? e.detail}`}
              />
              <span className={styles.rowTitle} aria-hidden="true">
                {e.title}
              </span>
              {e.overText ? (
                <span className={styles.over} aria-hidden="true">
                  <Icon name="alert" size={14} />
                  {e.overText}
                </span>
              ) : (
                <span className={styles.sub} aria-hidden="true">
                  {e.detail}
                </span>
              )}
              {e.action}
            </li>
          ))}
        </ul>
        {rest ? (
          <p className={own.ringRest}>
            <span>{rest.title}</span>
            {rest.action}
          </p>
        ) : null}
      </>
    );
  return (
    <>
      {head}
      <ul className={styles.rows} data-body="fortschritt" data-kind="bars">
        {shown.map((e) => (
          <li key={e.key} className={styles.progressRow}>
            <div className={styles.progressHead}>
              <span className={styles.rowTitle}>{e.title}</span>
              {e.overText ? (
                <span className={styles.over}>
                  <Icon name="alert" size={14} />
                  {e.overText}
                </span>
              ) : (
                <span className={styles.rowAmount}>{e.detail}</span>
              )}
            </div>
            {/* No target (max 0): the row says the number in words, an empty bar would read as „0 % done“. */}
            {e.max > 0 ? (
              <Progress value={e.value} max={e.max} label={e.title} over={Boolean(e.overText)} />
            ) : null}
          </li>
        ))}
      </ul>
    </>
  );
}

import type { ReactNode } from 'react';
import { t } from '@/strings';
import { Icon, type IconName } from './icons';
import styles from './MetaChips.module.css';

export interface MetaChip {
  icon: IconName;
  /** The fact in words („Fr., 12. Dez.“, „Monatlich“): the icon only names its kind. */
  label: string;
}

/** The most chips a row shows (CONCEPT ui-ideas-2026-12 P5); the rest is counted as "+n". */
export const META_CHIPS_MAX = 2;

/** Splits the facts of a row into the chips it shows and the count that waits in the detail panel. */
export function splitMeta(items: readonly MetaChip[]): { shown: MetaChip[]; more: number } {
  return {
    shown: items.slice(0, META_CHIPS_MAX),
    more: Math.max(0, items.length - META_CHIPS_MAX),
  };
}

/**
 * The meta line of a row as at most two icon chips plus one state chip (P5), instead of "A · B · C · D". Facts past
 * the second are counted as "+n"; they stand in the detail panel the row opens, so the count is text, never a button
 * (the line sits inside the row's own button). Inline elements only, so it fits `ItemRow meta`.
 *
 * `lead` (a list's hue dot) stays on one line with the first fact, so it never stands alone when the line wraps.
 * `count` adds facts the caller already left out to the "+n"; `children` (a step bar) flow on in the same line.
 */
export function MetaChips({
  items,
  state,
  lead,
  count = 0,
  children,
}: {
  items: readonly MetaChip[];
  state?: ReactNode;
  lead?: ReactNode;
  count?: number;
  children?: ReactNode;
}) {
  const { shown, more: over } = splitMeta(items);
  const more = over + count;
  const facts = shown.map((item, i) => (
    <span key={i} className={styles.chip}>
      <Icon name={item.icon} size={14} />
      <span>{item.label}</span>
    </span>
  ));
  if (state)
    facts.push(
      <span key="state" className={styles.state}>
        {state}
      </span>,
    );
  if (!lead && !facts.length && more === 0 && !children) return null;
  return (
    <span className={styles.line}>
      {lead ? (
        <span className={styles.lead}>
          {lead}
          {facts[0]}
        </span>
      ) : (
        facts[0]
      )}
      {facts.slice(1)}
      {more > 0 ? (
        <span className={styles.more}>
          <span aria-hidden="true">{t.ui.rowPieces.more(more)}</span>
          <span className="sr-only">{t.ui.rowPieces.moreLabel(more)}</span>
        </span>
      ) : null}
      {children}
    </span>
  );
}

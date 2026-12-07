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
 */
export function MetaChips({ items, state }: { items: readonly MetaChip[]; state?: ReactNode }) {
  const { shown, more } = splitMeta(items);
  return (
    <span className={styles.line}>
      {shown.map((item) => (
        <span key={`${item.icon}-${item.label}`} className={styles.chip}>
          <Icon name={item.icon} size={14} />
          <span>{item.label}</span>
        </span>
      ))}
      {state ? <span className={styles.state}>{state}</span> : null}
      {more > 0 ? (
        <span className={styles.more}>
          <span aria-hidden="true">{t.ui.rowPieces.more(more)}</span>
          <span className="sr-only">{t.ui.rowPieces.moreLabel(more)}</span>
        </span>
      ) : null}
    </span>
  );
}

import type { ReactNode } from 'react';
import { Chip, Icon, ListSurface } from '@/ui';
import styles from './Measures.module.css';
import { tDisk } from '@/strings.disk';

/**
 * One group of "Alle Maßnahmen" (`#start`, `#energie`, `#ruhiger`): a header with its disclosure
 * (FOCUS item 1; the fold is remembered device-local by the tab) and the rows on one surface.
 */
export function MeasureGroup({
  id,
  name,
  note,
  open,
  onToggle,
  busy,
  children,
}: {
  /** Anchor of the group (`/disk?tab=optimize#ruhiger`). */
  id: string;
  name: string;
  note?: string;
  open: boolean;
  onToggle: (open: boolean) => void;
  busy?: boolean;
  children: ReactNode;
}) {
  const g = tDisk.opt.group;
  const panel = `disk-opt-group-${id}`;
  const head = `${panel}-head`;
  return (
    <div className={styles.group} id={id} role="group" aria-labelledby={head}>
      <div className={styles.groupHead}>
        <h3 id={head} className={styles.groupTitle}>
          {name}
        </h3>
        <button
          type="button"
          className={styles.fold}
          aria-expanded={open}
          aria-controls={panel}
          aria-label={open ? g.fold(name) : g.unfold(name)}
          data-fold={id}
          onClick={() => onToggle(!open)}
        >
          <Icon name={open ? 'chevronUp' : 'chevronDown'} size={20} />
        </button>
      </div>
      <div id={panel} hidden={!open} className={styles.groupBody}>
        {note ? <p className={styles.groupNote}>{note}</p> : null}
        <ListSurface aria-busy={busy}>{children}</ListSurface>
      </div>
    </div>
  );
}

/** "Bringt:", "Kostet:" and the "Für:" chip of a row (words, never colour). */
export function MeasureFacts({
  gain,
  cost,
  forText,
}: {
  gain?: string;
  cost?: string;
  forText?: string;
}) {
  const l = tDisk.opt.label;
  return (
    <>
      {gain ? (
        <p className={styles.fact}>
          <span className={styles.factLabel}>{l.gain}</span> {gain}
        </p>
      ) : null}
      {cost ? (
        <p className={styles.fact}>
          <span className={styles.factLabel}>{l.cost}</span> {cost}
        </p>
      ) : null}
      {forText ? (
        <span className={styles.forRow}>
          <Chip label={`${l.for} ${forText}`} />
        </span>
      ) : null}
    </>
  );
}

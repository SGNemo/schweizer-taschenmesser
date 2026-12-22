import { useId } from 'react';
import { formatList } from '@/core/i18n/format';
import { Button, Icon, ListSurface, type IconName, SectionTitle } from '@/ui';
import type { Befund as BefundData, BefundLine } from '../logic/optimize';
import styles from './OptimizeTab.module.css';
import { tDisk } from '@/strings.disk';

export interface BefundActions {
  /** A1: opens the autostart block and moves the focus to its disclosure. */
  onAutostart: () => void;
  /** F1: the tab Aufräumen. */
  onTidy: () => void;
  /** D1: Windows' advanced display page; absent when this Windows does not list it. */
  onRefresh?: () => void;
  /** P1: the Balanced plan. */
  onBalanced: (plan: string) => void;
}

interface Shown {
  icon: IconName;
  text: string;
  sub: string;
  action?: { label: string; run: () => void; external?: boolean };
}

function shown(line: BefundLine, a: BefundActions): Shown {
  const b = tDisk.opt.befund;
  switch (line.id) {
    case 'autostart':
      return {
        icon: 'timer',
        text: b.autostart(line.count),
        sub: b.autostartSub,
        action: { label: b.autostartAction, run: a.onAutostart },
      };
    case 'drive':
      return {
        icon: 'gauge',
        text: b.driveFull(line.drive, line.pct),
        sub: line.ssd ? b.driveSubSsd : b.driveSub,
        action: { label: b.driveAction, run: a.onTidy },
      };
    case 'refresh': {
      const open = a.onRefresh;
      return {
        icon: 'monitor',
        text: b.refresh(line.nowHz, line.maxHz),
        sub: b.refreshSub(line.maxHz),
        ...(open ? { action: { label: b.refreshAction, run: open, external: true } } : {}),
      };
    }
    case 'saver': {
      const plan = line.balanced;
      return {
        icon: 'power',
        text: b.saver,
        sub: b.saverSub,
        ...(plan ? { action: { label: b.saverAction, run: () => a.onBalanced(plan) } } : {}),
      };
    }
  }
}

/**
 * Section "Befund" (CONCEPT §2.1): at most four lines, each with one way on; the button of the
 * first line that has one is the tab's one primary action. A closing line names what was read
 * and is fine. The section folds (device-local); "Nachsehen" reads again, and only then a polite
 * status says when.
 */
export function Befund({
  befund,
  readAt,
  announce,
  onCheck,
  ids,
  open,
  onToggle,
  actions,
}: {
  befund: BefundData;
  /** Formatted time of the last read. */
  readAt: string | null;
  /** The last read was a "Nachsehen": say the time once. */
  announce: boolean;
  onCheck: () => void;
  /** Element ids of "Nachsehen" and the heading, so the tab can move the focus there. */
  ids: { check: string; title: string };
  open: boolean;
  onToggle: (open: boolean) => void;
  actions: BefundActions;
}) {
  const b = tDisk.opt.befund;
  const id = useId();
  const title = ids.title;
  const body = `${id}-body`;
  const fine = befund.fine.map((f) => b.fineItem[f] ?? f);
  const shownLines = befund.lines.map((line) => shown(line, actions));
  // The tab's one primary action: the first line that has one.
  const primary = shownLines.findIndex((s) => s.action !== undefined);
  return (
    <section className={styles.section} aria-labelledby={title}>
      <div className={styles.head}>
        <div className={styles.headText}>
          <span className={styles.eyebrow}>{b.eyebrow}</span>
          <SectionTitle id={title} tabIndex={-1}>
            {b.title}
          </SectionTitle>
        </div>
        <div className={styles.meta}>
          {readAt ? <span>{b.readAt(readAt)}</span> : null}
          {readAt ? <span aria-hidden="true">·</span> : null}
          <Button id={ids.check} variant="ghost" size="sm" onClick={onCheck}>
            {tDisk.opt.check}
          </Button>
          <button
            type="button"
            className={styles.fold}
            aria-expanded={open}
            aria-controls={body}
            aria-label={open ? b.fold : b.unfold}
            onClick={() => onToggle(!open)}
          >
            <Icon name={open ? 'chevronUp' : 'chevronDown'} size={20} />
          </button>
        </div>
      </div>
      <span className="sr-only" role="status" aria-live="polite">
        {announce && readAt ? b.readAt(readAt) : ''}
      </span>
      <div id={body} className={styles.body} hidden={!open}>
        {befund.lines.length > 0 ? (
          <ListSurface label={b.title}>
            {befund.lines.map((line, i) => {
              const s = shownLines[i]!;
              const sentence = `${id}-${line.id}`;
              return (
                <li key={line.id} className={styles.line} data-befund={line.id}>
                  <span className={styles.icon}>
                    <Icon name={s.icon} size={20} />
                  </span>
                  <div className={styles.lineText}>
                    <p id={sentence} className={styles.lineTitle}>
                      {s.text}
                    </p>
                    <p className={styles.lineSub}>{s.sub}</p>
                  </div>
                  {s.action ? (
                    <span className={styles.action}>
                      <Button
                        size="sm"
                        variant={i === primary ? 'primary' : 'secondary'}
                        aria-describedby={sentence}
                        onClick={s.action.run}
                      >
                        {s.action.label}
                        {s.action.external ? <Icon name="external" size={16} /> : null}
                      </Button>
                    </span>
                  ) : null}
                </li>
              );
            })}
          </ListSurface>
        ) : (
          <p className={styles.note}>{b.allFine}</p>
        )}
        {fine.length > 0 ? (
          <p className={styles.fine}>
            <span className={styles.fineIcon}>
              <Icon name="check" size={16} />
            </span>
            {b.fine(formatList(fine))}
          </p>
        ) : null}
      </div>
    </section>
  );
}

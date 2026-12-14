import { useId, useRef, useState } from 'react';
import { dateTimeFormat } from '@/core/i18n/format';
import type { ClockState } from '@/core/platform/optimize';
import { parseDate } from '@/core/time/dates';
import { Button } from '@/ui';
import type { AnsehenRow } from '../logic/optimize';
import { MeasureGroup } from './MeasureGroup';
import { stateText } from './ProfilePreview';
import styles from './Measures.module.css';
import { tDisk } from '@/strings.disk';

type Fold = [boolean, (open: boolean) => void];

/** A driver date `YYYY-MM-DD` in the UI's words ("12. Oktober 2026"). */
const longDate = (date: string): string =>
  dateTimeFormat({ dateStyle: 'long' }).format(parseDate(date));

/** The sentence of a read-only row (never a control, never a rating). */
function rowText(r: AnsehenRow): string | null {
  const row = tDisk.opt.row;
  switch (r.id) {
    case 'vbs':
      if (r.state.kind === 'read' && (r.state.value === 'on' || r.state.value === 'off'))
        return row.vbs.text(r.state.value === 'on');
      return stateText(r.state, false);
    case 'ram':
      return r.kind === 'slower' ? row.ram.slower(r.now, r.rated) : row.ram.equal(r.now);
    case 'driver':
      return r.date
        ? row.driver.text(r.version, longDate(r.date))
        : row.driver.versionOnly(r.version);
    case 'clock':
      return null;
  }
}

/** R4: "Nachsehen" reads the clock once (about a second); before that the row says how. */
function ClockRow({ onRead }: { onRead: () => Promise<ClockState | null> }) {
  const o = tDisk.opt;
  const id = useId();
  const [state, setState] = useState<'idle' | 'checking' | ClockState | 'failed'>('idle');
  const running = useRef(false);
  const read = () => {
    if (running.current) return;
    running.current = true;
    setState('checking');
    void onRead()
      .then((c) => setState(c ?? 'failed'))
      .catch(() => setState('failed'))
      .finally(() => {
        running.current = false;
      });
  };
  const text =
    state === 'idle'
      ? o.row.clock.idle
      : state === 'checking'
        ? o.guide.checking
        : state === 'failed'
          ? o.state.cannotCheck
          : o.row.clock[state];
  return (
    <li className={styles.row} data-testid="ansehen-clock">
      <div className={styles.rowHead}>
        <div className={styles.rowText}>
          <h4 id={`${id}-title`} className={styles.rowTitle}>
            {o.row.clock.title}
          </h4>
          <p className={styles.plain} role="status">
            {text}
          </p>
        </div>
        <div className={styles.actions}>
          <Button
            size="sm"
            aria-label={o.checkLabel(o.row.clock.title)}
            disabled={state === 'checking'}
            onClick={read}
          >
            {o.check}
          </Button>
        </div>
      </div>
    </li>
  );
}

/**
 * Group "Nur zum Ansehen" (CONCEPT §3 G6, D2, R1, R4): facts to look at. Memory integrity is
 * shown and never offered to turn off – its row has no control at all; the memory speed only from
 * a verified read; the driver's version and date; the processor clock only on "Nachsehen".
 */
export function AnsehenGroup({
  rows,
  fold,
  onReadClock,
}: {
  rows: AnsehenRow[];
  fold: Fold;
  onReadClock: () => Promise<ClockState | null>;
}) {
  const o = tDisk.opt;
  if (rows.length === 0) return null;
  return (
    <MeasureGroup id="ansehen" name={o.group.ansehen} open={fold[0]} onToggle={fold[1]}>
      {rows.map((r) =>
        r.id === 'clock' ? (
          <ClockRow key={r.id} onRead={onReadClock} />
        ) : (
          <li key={r.id} className={styles.row} data-testid={`ansehen-${r.id}`}>
            <div className={styles.rowText}>
              <h4 className={styles.rowTitle}>{o.row[r.id].title}</h4>
              <p className={styles.plain}>{rowText(r)}</p>
            </div>
          </li>
        ),
      )}
    </MeasureGroup>
  );
}

import { useId } from 'react';
import { formatNumber } from '@/core/i18n/format';
import { Icon, ListSurface } from '@/ui';
import type { SinceRow } from '../logic/optimize';
import { useFold } from '../optimizeFolds';
import styles from './OptimizeTab.module.css';
import { tDisk } from '@/strings.disk';

/**
 * Section "Seit deiner ersten Änderung" (CONCEPT §2.3): before / now, from the history alone.
 * Shown only while a change is open; open on the first visit, folded from then on unless the
 * person opens it again (device-local).
 */
export function Since({ rows }: { rows: SinceRow[] }) {
  const s = tDisk.opt.since;
  const [open, setOpen] = useFold('since', { thenClosed: true });
  const id = useId();
  const title = `${id}-title`;
  const body = `${id}-body`;
  const value = (row: SinceRow, which: 'before' | 'now') =>
    row.id === 'autostart' ? formatNumber(row[which]) : row[which];
  return (
    <section className={styles.section} aria-labelledby={title}>
      <div className={styles.head}>
        <div className={styles.headText}>
          <h2 id={title} className={styles.title}>
            {s.title}
          </h2>
        </div>
        <div className={styles.meta}>
          <span>{s.note}</span>
          <button
            type="button"
            className={styles.fold}
            aria-expanded={open}
            aria-controls={body}
            aria-label={open ? s.fold : s.unfold}
            onClick={() => setOpen(!open)}
          >
            <Icon name={open ? 'chevronUp' : 'chevronDown'} size={20} />
          </button>
        </div>
      </div>
      <div id={body} className={styles.body} hidden={!open}>
        <ListSurface as="div" className={styles.tableWrap}>
          <table className={styles.table}>
            <caption className="sr-only">{s.title}</caption>
            <thead>
              <tr>
                <th scope="col">
                  <span className="sr-only">{s.what}</span>
                </th>
                <th scope="col">{s.before}</th>
                <th scope="col">{s.now}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id}>
                  <th scope="row">{row.id === 'autostart' ? s.autostart : s.plan}</th>
                  <td>{value(row, 'before')}</td>
                  <td>{value(row, 'now')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </ListSurface>
        <p className={styles.note}>{s.noBoot}</p>
      </div>
    </section>
  );
}

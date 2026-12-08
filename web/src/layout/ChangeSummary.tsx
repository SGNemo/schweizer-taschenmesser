import type { ChangeSummary, SummaryItem } from '@/core/changelog/summary';
import { t } from '@/strings';
import styles from './ReleaseNotes.module.css';

/** "Build 640 bis 687" for a summary that has build numbers; nothing otherwise. */
export function SummaryRange({ summary }: { summary: ChangeSummary }) {
  if (summary.from === undefined || summary.to === undefined) return null;
  return (
    <p className={styles.range} data-testid="summary-range">
      {t.about.changes.range(summary.from, summary.to)}
    </p>
  );
}

/** A few notes as rows with their area in front ("Kalender: …"): the top of the update banner. */
export function SummaryItems({ items }: { items: readonly SummaryItem[] }) {
  const c = t.about.changes;
  return (
    <ul className={styles.list} data-testid="summary-top">
      {items.map((i, n) => (
        <li key={n} className={styles.item}>
          {i.kind === 'breaking' ? (
            <span className={styles.warningTag}>{c.kinds.breaking} · </span>
          ) : null}
          <strong className={styles.lead}>{i.areaLabel || c.general}:</strong> {i.text}
        </li>
      ))}
    </ul>
  );
}

/**
 * The folded list of many builds: one heading per kind (breaking first), inside it one group per area (active
 * modules first), several small fixes per area and the builds without a visible change each behind one line.
 */
export function ChangeSummaryView({ summary }: { summary: ChangeSummary }) {
  const c = t.about.changes;
  return (
    <div className={styles.notes} data-testid="change-summary">
      {summary.sections.map((s) => (
        <section key={s.kind} className={styles.block} data-testid={`summary-${s.kind}`}>
          <h4
            className={[styles.heading, s.kind === 'breaking' ? styles.warning : ''].join(' ')}
          >
            {c.kinds[s.kind]}
          </h4>
          {s.groups.map((g) => (
            <div key={g.area} className={styles.group}>
              <p className={styles.groupLabel}>{g.areaLabel || c.general}</p>
              {g.items.length > 0 ? (
                <ul className={styles.list}>
                  {g.items.map((i, n) => (
                    <li key={n} className={styles.item}>
                      {i.text}
                    </li>
                  ))}
                </ul>
              ) : null}
              {g.small.length > 0 ? (
                <details className={styles.fold} data-testid="summary-small">
                  <summary>
                    {s.kind === 'performance'
                      ? c.smallSpeedups(g.small.length)
                      : c.smallFixes(g.small.length)}
                  </summary>
                  <ul className={styles.list}>
                    {g.small.map((i, n) => (
                      <li key={n} className={styles.item}>
                        {i.text}
                      </li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </div>
          ))}
        </section>
      ))}
      {summary.quietBuilds.length > 0 ? (
        <details className={styles.fold} data-testid="summary-quiet">
          <summary>{c.quietBuilds(summary.quietBuilds.length)}</summary>
          <p className={styles.quietList}>
            {summary.quietBuilds.map((b) => c.build(b)).join(', ')}
          </p>
        </details>
      ) : null}
    </div>
  );
}

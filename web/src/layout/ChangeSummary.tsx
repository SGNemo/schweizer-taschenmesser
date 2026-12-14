/**
 * The patch notes by calendar week (Settings → Updates, "Über Nemo", the update pop-up): per week the relevant
 * changes, a few at a time, and the minor ones behind one count. Little text at once (FOCUS-GUIDELINES).
 */
import { useState, type ReactNode } from 'react';
import type { ChangeSummary, SummaryItem } from '@/core/changelog/summary';
import type { CalendarWeek, WeekGroup } from '@/core/changelog/weeks';
import { dateTimeFormat } from '@/core/i18n/format';
import { today } from '@/core/time/now';
import { t } from '@/strings';
import { Badge, Button } from '@/ui';
import styles from './ReleaseNotes.module.css';

/** Weeks shown at first and per "show earlier weeks". */
export const WEEK_PAGE = 8;

const localDate = (d: string) => {
  const [y, m, day] = d.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, day);
};

/** „KW 51 · 14.–20. Dez.“ / "Week 51 · Dec 14–20"; the year only when it is not this year. */
export function weekTitle(week: CalendarWeek, now = today()): string {
  const year = now.slice(0, 4);
  const otherYear = !week.start.startsWith(year) || !week.end.startsWith(year);
  const range = dateTimeFormat({
    day: 'numeric',
    month: 'short',
    ...(otherYear ? { year: 'numeric' } : {}),
  }).formatRange(localDate(week.start), localDate(week.end));
  return t.about.changes.week(week.week, range);
}

/** True for the week that holds today. */
export const isThisWeek = (week: CalendarWeek, now = today()): boolean =>
  week.start <= now && now <= week.end;

/** "Build 640 bis 687" for a summary that has build numbers; nothing otherwise. */
export function SummaryRange({ summary, after }: { summary: ChangeSummary; after?: ReactNode }) {
  if (summary.from === undefined || summary.to === undefined) return null;
  return (
    <p className={styles.range} data-testid="summary-range">
      {t.about.changes.range(summary.from, summary.to)}
      {after ? <> {after}</> : null}
    </p>
  );
}

/** Changes as rows with their area in front ("Kalender: …"); what breaks carries its warning first. */
export function SummaryItems({ items }: { items: readonly SummaryItem[] }) {
  const c = t.about.changes;
  return (
    <ul className={styles.list} data-testid="summary-top">
      {items.map((i, n) => (
        <li key={n} className={styles.item}>
          {i.kind === 'breaking' ? <span className={styles.warningTag}>{c.breaking}</span> : null}
          <strong className={styles.lead}>{i.areaLabel || c.general}:</strong> {i.text}
        </li>
      ))}
    </ul>
  );
}

/** The minor changes of a week: one closed line with their count, inside grouped by area. */
export function MinorChanges({ week }: { week: WeekGroup }) {
  const c = t.about.changes;
  if (week.minorCount === 0) return null;
  return (
    <details className={styles.fold} data-testid="week-minor">
      <summary>{c.minor(week.minorCount)}</summary>
      {week.minor.map((g) => (
        <div key={g.area} className={styles.group}>
          <p className={styles.groupLabel}>{g.areaLabel || c.general}</p>
          <ul className={styles.list}>
            {g.items.map((i, n) => (
              <li key={n} className={styles.item}>
                {i.text}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </details>
  );
}

/** One week's changes: the first `limit` relevant ones, the rest on request, then the minor ones folded. */
export function WeekChanges({ week, limit }: { week: WeekGroup; limit: number }) {
  const [all, setAll] = useState(false);
  const shown = all ? week.relevant : week.relevant.slice(0, limit);
  const rest = week.relevant.length - shown.length;
  return (
    <div className={styles.week}>
      {shown.length > 0 ? <SummaryItems items={shown} /> : null}
      {rest > 0 ? (
        <div>
          <Button variant="ghost" onClick={() => setAll(true)}>
            {t.about.changes.more(rest)}
          </Button>
        </div>
      ) : null}
      <MinorChanges week={week} />
    </div>
  );
}

/**
 * Settings: the newest week open, older weeks one closed row each (title and count), `WEEK_PAGE` weeks at first.
 * `mark` sits behind the newest week's title (the quiet "Neu").
 */
export function WeekList({
  weeks,
  limit = 5,
  mark,
}: {
  weeks: readonly WeekGroup[];
  limit?: number;
  mark?: ReactNode;
}) {
  const [pages, setPages] = useState(1);
  const c = t.about.changes;
  const now = today();
  const shown = weeks.slice(0, pages * WEEK_PAGE);
  return (
    <div className={styles.weeks} data-testid="changelog-weeks">
      {shown.map((w, i) => (
        <details
          key={w.key}
          className={styles.weekRow}
          open={i === 0 || undefined}
          data-testid={`week-${w.key}`}
        >
          <summary>
            <span className={styles.weekTitle}>{weekTitle(w, now)}</span>
            {isThisWeek(w, now) ? <Badge>{c.thisWeek}</Badge> : null}
            {i === 0 ? mark : null}
            <span className={styles.weekCount}>{c.count(w.count)}</span>
          </summary>
          <WeekChanges week={w} limit={limit} />
        </details>
      ))}
      {weeks.length > shown.length ? (
        <div>
          <Button onClick={() => setPages((p) => p + 1)} data-testid="changelog-older-weeks">
            {c.olderWeeks}
          </Button>
        </div>
      ) : null}
    </div>
  );
}

/** The update pop-up: every week of the range open under a small heading, a few changes each. */
export function WeekSections({ weeks, limit }: { weeks: readonly WeekGroup[]; limit: number }) {
  const now = today();
  return (
    <div className={styles.weeks} data-testid="update-weeks">
      {weeks.map((w) => (
        <section key={w.key} className={styles.block} data-testid={`week-${w.key}`}>
          <h4 className={styles.weekHeading}>
            {weekTitle(w, now)}
            {isThisWeek(w, now) ? <> · {t.about.changes.thisWeek}</> : null}
          </h4>
          <WeekChanges week={w} limit={limit} />
        </section>
      ))}
    </div>
  );
}

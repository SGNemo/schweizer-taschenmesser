import { useMemo, useState } from 'react';
import type { Stored } from '@/core/db/types';
import type { CSSProperties } from 'react';
import { dateTimeFormat, formatMinutes } from '@/core/i18n/format';
import { formatMoney } from '@/core/money';
import { getPlatform } from '@/core/platform';
import { weekdayShort } from '@/core/recurrence/describe';
import { useWeekStart } from '@/core/settings/core';
import { addDaysStr, isoWeekday, today } from '@/core/time/dates';
import { now } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { Button, Icon, Progress, categoryColor } from '@/ui';
import { HeroFigure, HeroSlot } from '@/ui/identity';
import { rangeOf, report, sessionMinutes, shiftPeriod, toCsv, type Period } from '../logic';
import type { Client, Job, Session } from '../schema';
import { duration } from './format';
import styles from '../timetrack.module.css';
import { tTimetrack } from '@/strings.timetrack';

/** One project's share of a day in the week bars; `tone` is absent for time without a project. */
export interface WeekPart {
  key: string;
  tone?: number;
  minutes: number;
}
export interface WeekColumn {
  date: string;
  minutes: number;
  parts: WeekPart[];
}

/**
 * The seven days from `from` (the week's first day) with the worked minutes per project, in the projects' order
 * (time without a project last). A running session counts up to `nowMs`.
 */
export function weekColumns(
  sessions: readonly Pick<
    Session,
    'jobId' | 'date' | 'startTime' | 'endDate' | 'endTime' | 'breakMin' | 'pausedDate' | 'pausedAt'
  >[],
  jobs: ReadonlyMap<string, Pick<Job, 'tone' | 'order'>>,
  from: string,
  nowMs: number,
): WeekColumn[] {
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDaysStr(from, i);
    const byJob = new Map<string, WeekPart>();
    for (const s of sessions) {
      if (s.date !== date) continue;
      const minutes = sessionMinutes(s, nowMs);
      if (minutes <= 0) continue;
      const job = s.jobId ? jobs.get(s.jobId) : undefined;
      const key = job ? s.jobId! : '';
      const part = byJob.get(key) ?? { key, ...(job ? { tone: job.tone } : {}), minutes: 0 };
      part.minutes += minutes;
      byJob.set(key, part);
    }
    const order = (p: WeekPart) => (p.key ? (jobs.get(p.key)?.order ?? 0) : Infinity);
    const parts = [...byJob.values()].sort((a, b) => order(a) - order(b));
    return { date, minutes: parts.reduce((sum, p) => sum + p.minutes, 0), parts };
  });
}

/**
 * Week bars on "Heute" (P6): Mo–So, each day a bar stacked by project in the project's colour, the day's name and
 * its total in words below (the bars are the picture of those words, so they are hidden from a screen reader). Under
 * "Bilder: Aufgeräumt" the bars go and the day names with their totals stay.
 */
export function WeekBars({
  sessions,
  jobs,
  day,
  nowMs,
}: {
  sessions: readonly Stored<Session>[];
  jobs: ReadonlyMap<string, Stored<Job>>;
  day: string;
  nowMs: number;
}) {
  const weekStart = useWeekStart();
  const tidy = useUiStore((s) => s.pictures === 'tidy');
  const { from } = rangeOf('week', day, weekStart === 7 ? 7 : 1);
  const columns = weekColumns(sessions, jobs, from, nowMs);
  const total = columns.reduce((sum, c) => sum + c.minutes, 0);
  // A full bar is a long working day; a longer day fills the bar and the others scale with it.
  const top = Math.max(DAY_FULL, ...columns.map((c) => c.minutes));
  return (
    <section className={styles.week} aria-labelledby="timetrack-week" data-testid="week-bars">
      <h2 className={styles.weekHead}>
        <span id="timetrack-week">{tTimetrack.week.title}</span>
        <span className={styles.weekTotal}>{duration(total)}</span>
      </h2>
      <ol className={styles.weekCols} data-tidy={tidy ? '' : undefined}>
        {columns.map((c) => (
          <li
            key={c.date}
            className={styles.weekCol}
            aria-current={c.date === day ? 'date' : undefined}
          >
            {tidy ? null : (
              <span className={styles.weekBar} aria-hidden="true">
                {c.parts.map((p) => (
                  <i
                    key={p.key}
                    data-nojob={p.tone === undefined ? '' : undefined}
                    style={
                      {
                        '--share': p.minutes / top,
                        ...(p.tone !== undefined ? { '--c': categoryColor(p.tone) } : {}),
                      } as CSSProperties
                    }
                  />
                ))}
              </span>
            )}
            <span className={styles.weekDay}>{weekdayShort(isoWeekday(c.date))}</span>
            <span className={styles.weekMinutes}>
              {c.minutes > 0 ? (
                formatMinutes(c.minutes, { compact: true })
              ) : (
                <>
                  <span aria-hidden="true">–</span>
                  <span className="sr-only">{tTimetrack.week.none}</span>
                </>
              )}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Minutes of a full week bar (a long working day). */
const DAY_FULL = 9 * 60;

/** Week / month: totals, bars per project and client, amount, CSV. The head's figure is the shown period's total. */
export function Report({
  sessions,
  jobs,
  clients,
}: {
  sessions: readonly Stored<Session>[];
  jobs: readonly Stored<Job>[];
  clients: readonly Stored<Client>[];
}) {
  const weekStart = useWeekStart();
  const [period, setPeriod] = useState<Period>('week');
  const [anchor, setAnchor] = useState(today());
  const { from, to } = rangeOf(period, anchor, weekStart === 7 ? 7 : 1);
  const nowMs = now();
  const jobMap = useMemo(() => new Map(jobs.map((j) => [j.id, j])), [jobs]);
  const clientMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const labels = { noJob: tTimetrack.noJob, noClient: tTimetrack.noClient };
  const r = report(sessions, jobMap, clientMap, from, to, nowMs, labels);
  const fmt = dateTimeFormat({ day: 'numeric', month: 'short' });
  const range = `${fmt.format(new Date(`${from}T12:00`))} – ${fmt.format(new Date(`${to}T12:00`))}`;
  const hasRates = r.cents > 0;

  async function exportCsv() {
    const rows = sessions
      .filter((s) => s.date >= from && s.date <= to)
      .sort((a, b) => (a.date + a.startTime).localeCompare(b.date + b.startTime))
      .map((s) => {
        const job = s.jobId ? jobMap.get(s.jobId) : undefined;
        const minutes = sessionMinutes(s, nowMs);
        return {
          date: s.date,
          start: s.startTime,
          end: s.endTime ?? '',
          breakMin: s.breakMin,
          minutes,
          project: job?.name ?? '',
          client: job?.clientId ? (clientMap.get(job.clientId)?.name ?? '') : '',
          billable: job?.billable !== false,
          ratePerHour: job?.rateCents,
          cents: job?.billable && job.rateCents ? Math.round((minutes * job.rateCents) / 60) : 0,
          note: s.note ?? '',
        };
      });
    const res = await getPlatform().saveFile({
      fileName: `timetrack-${from}_${to}.csv`,
      data: toCsv(rows),
      mime: 'text/csv',
    });
    if (res === 'saved') useUiStore.getState().toast(tTimetrack.report.csvDone);
  }

  const list = (title: string, lines: typeof r.byJob) => (
    <>
      <h2 className={styles.section}>{title}</h2>
      <ul className={styles.bars}>
        {lines.map((l) => (
          <li key={l.key}>
            <div className={styles.barHead}>
              <span>{l.name}</span>
              <span>
                {duration(l.minutes)}
                {l.cents > 0 ? ` · ${formatMoney(l.cents)}` : ''}
              </span>
            </div>
            <Progress value={l.minutes} max={r.minutes} label={l.name} />
          </li>
        ))}
      </ul>
    </>
  );

  return (
    <div data-testid="report">
      {/* "Auswertung" without the timer (Z1): the head shows what the page is about, the period's total. */}
      <HeroSlot area="figure">
        <HeroFigure
          type="mono"
          testId="timetrack-figure"
          label={tTimetrack.report.total}
          value={formatMinutes(r.minutes, { compact: true })}
          detail={`${tTimetrack.report[period]} · ${range}`}
        />
      </HeroSlot>
      <div className={styles.periodBar} role="group" aria-label={tTimetrack.report.period}>
        {(['week', 'month'] as const).map((p) => (
          <button
            key={p}
            type="button"
            className={styles.chip}
            aria-pressed={period === p}
            onClick={() => setPeriod(p)}
          >
            {tTimetrack.report[p]}
          </button>
        ))}
        {/* One group that never breaks: the arrow after the range must not land on a line of its own. */}
        <span className={styles.rangeStep}>
          <Button
            variant="secondary"
            size="sm"
            aria-label={tTimetrack.report.prev}
            onClick={() => setAnchor((a) => shiftPeriod(period, a, -1))}
          >
            <Icon name="chevronLeft" size={18} />
          </Button>
          <span>{range}</span>
          <Button
            variant="secondary"
            size="sm"
            aria-label={tTimetrack.report.next}
            onClick={() => setAnchor((a) => shiftPeriod(period, a, 1))}
          >
            <Icon name="chevronRight" size={18} />
          </Button>
        </span>
      </div>
      {r.minutes === 0 ? (
        <p>{tTimetrack.report.none}</p>
      ) : (
        <>
          <ul className={styles.totals}>
            <li>
              <span className={styles.meta}>{tTimetrack.report.total}</span>
              <strong data-testid="report-total">{duration(r.minutes)}</strong>
            </li>
            <li>
              <span className={styles.meta}>{tTimetrack.report.billable}</span>
              <strong>{duration(r.billableMinutes)}</strong>
            </li>
            {hasRates ? (
              <li>
                <span className={styles.meta}>{tTimetrack.report.amount}</span>
                <strong data-testid="report-amount">{formatMoney(r.cents)}</strong>
              </li>
            ) : null}
          </ul>
          {list(tTimetrack.report.byJob, r.byJob)}
          {r.byClient.length > 1 || r.byClient[0]?.key
            ? list(tTimetrack.report.byClient, r.byClient)
            : null}
          {hasRates ? <p className={styles.meta}>{tTimetrack.report.roundNote}</p> : null}
          <Button variant="secondary" onClick={() => void exportCsv()}>
            <Icon name="download" size={18} />
            {tTimetrack.report.csv}
          </Button>
        </>
      )}
    </div>
  );
}

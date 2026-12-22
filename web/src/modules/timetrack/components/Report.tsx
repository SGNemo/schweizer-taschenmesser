import { useMemo, useState, type CSSProperties } from 'react';
import type { Stored } from '@/core/db/types';
import { dateTimeFormat } from '@/core/i18n/format';
import { formatMoney } from '@/core/money';
import { getPlatform } from '@/core/platform';
import { useWeekStart } from '@/core/settings/core';
import { addDaysStr, today } from '@/core/time/dates';
import { now } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { Button, Icon, IconButton, Progress, Segmented, categoryColor, SectionTitle } from '@/ui';
import { rangeOf, report, sessionMinutes, shiftPeriod, toCsv, type Period } from '../logic';
import type { Client, Job, Session } from '../schema';
import { duration, durationWords } from './format';
import styles from '../timetrack.module.css';
import { tTimetrack } from '@/strings.timetrack';

/** A day's bar is full at this many minutes, or at the week's longest day when that is longer. */
const WEEK_DAY_FULL = 8 * 60;

export interface WeekDay {
  date: string;
  minutes: number;
  /** Minutes per project (`''` = without a project), largest first: the stack from the bottom. */
  parts: { key: string; minutes: number }[];
}

/** The seven days of the week around `day` with their minutes per project. Pure. */
export function weekDays(
  sessions: readonly Pick<
    Session,
    'jobId' | 'date' | 'startTime' | 'endDate' | 'endTime' | 'breakMin' | 'pausedDate' | 'pausedAt'
  >[],
  day: string,
  weekStart: 1 | 7,
  nowMs: number,
): WeekDay[] {
  const { from } = rangeOf('week', day, weekStart);
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDaysStr(from, i);
    const byJob = new Map<string, number>();
    for (const s of sessions)
      if (s.date === date)
        byJob.set(s.jobId ?? '', (byJob.get(s.jobId ?? '') ?? 0) + sessionMinutes(s, nowMs));
    const parts = [...byJob]
      .map(([key, minutes]) => ({ key, minutes }))
      .filter((p) => p.minutes > 0)
      .sort((a, b) => b.minutes - a.minutes || a.key.localeCompare(b.key));
    return { date, minutes: parts.reduce((sum, p) => sum + p.minutes, 0), parts };
  });
}

/**
 * This week on "Heute" (P6): Mo–So as bars stacked in the projects' colours, today marked, each day's time as a
 * figure under its bar. Under "Bilder: Aufgeräumt" the bars go and the days stay as figures.
 */
export function WeekBars({
  sessions,
  jobs,
  nowMs,
  tidy = false,
}: {
  sessions: readonly Stored<Session>[];
  jobs: ReadonlyMap<string, Pick<Job, 'name' | 'tone'>>;
  nowMs: number;
  tidy?: boolean;
}) {
  const weekStart = useWeekStart();
  const day = today();
  const days = weekDays(sessions, day, weekStart === 7 ? 7 : 1, nowMs);
  const total = days.reduce((sum, d) => sum + d.minutes, 0);
  const full = Math.max(WEEK_DAY_FULL, ...days.map((d) => d.minutes));
  const short = dateTimeFormat({ weekday: 'short' });
  const long = dateTimeFormat({ weekday: 'long' });
  const at = (date: string) => new Date(`${date}T12:00`);
  return (
    <section className={styles.week} aria-labelledby="timetrack-week" data-testid="week-bars">
      <div className={styles.weekHead}>
        <SectionTitle id="timetrack-week" className={styles.section}>
          {tTimetrack.week.title}
        </SectionTitle>
        <span className={styles.weekTotal}>{duration(total)}</span>
      </div>
      <ol className={styles.weekDays} data-tidy={tidy ? 'true' : undefined}>
        {days.map((d) => (
          <li
            key={d.date}
            aria-current={d.date === day ? 'date' : undefined}
            data-future={d.date > day ? 'true' : undefined}
          >
            {tidy ? null : (
              <span className={styles.weekBar} aria-hidden="true">
                {d.parts.map((p) => (
                  <i
                    key={p.key}
                    style={
                      {
                        height: `${((p.minutes / full) * 100).toFixed(2)}%`,
                        '--job': categoryColor((p.key && jobs.get(p.key)?.tone) || 0),
                      } as CSSProperties
                    }
                  />
                ))}
              </span>
            )}
            <span className={styles.weekDay} aria-hidden="true">
              {short.format(at(d.date))}
            </span>
            <span className={styles.weekValue} aria-hidden="true">
              {d.minutes > 0 ? duration(d.minutes) : '–'}
            </span>
            <span className="sr-only">
              {tTimetrack.week.dayLabel(
                long.format(at(d.date)),
                d.minutes > 0 ? durationWords(d.minutes) : tTimetrack.week.nothing,
              )}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Week / month: totals, bars per project and client, amount, CSV. */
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
          billable: !!job && job.billable !== false,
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
    <section className={styles.reportCard}>
      <SectionTitle className={styles.section}>{title}</SectionTitle>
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
    </section>
  );

  return (
    <div data-testid="report">
      <div className={styles.periodBar}>
        <Segmented<Period>
          label={tTimetrack.report.period}
          value={period}
          options={(['week', 'month'] as const).map((p) => ({
            value: p,
            label: tTimetrack.report[p],
          }))}
          onChange={setPeriod}
        />
        {/* One group that never breaks: the arrow after the range must not land on a line of its own. */}
        <span className={styles.rangeStep}>
          <IconButton
            label={tTimetrack.report.prev}
            onClick={() => setAnchor((a) => shiftPeriod(period, a, -1))}
          >
            <Icon name="chevronLeft" size={20} />
          </IconButton>
          <span>{range}</span>
          <IconButton
            label={tTimetrack.report.next}
            onClick={() => setAnchor((a) => shiftPeriod(period, a, 1))}
          >
            <Icon name="chevronRight" size={20} />
          </IconButton>
        </span>
      </div>
      {r.minutes === 0 ? (
        <p>{tTimetrack.report.none}</p>
      ) : (
        <>
          <ul className={`${styles.totals} ${styles.reportCard}`}>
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
          <div className={styles.reportGrid}>
            {list(tTimetrack.report.byJob, r.byJob)}
            {r.byClient.length > 1 || r.byClient[0]?.key
              ? list(tTimetrack.report.byClient, r.byClient)
              : null}
          </div>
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

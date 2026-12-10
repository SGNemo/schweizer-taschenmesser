import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useNow } from '@/core/focus/useNow';
import type { CSSProperties } from 'react';
import { formatMinutes } from '@/core/i18n/format';
import { formatMoney } from '@/core/money';
import { useWeekStart } from '@/core/settings/core';
import { addDaysStr, formatDay, today } from '@/core/time/dates';
import { changeWithUndo } from '@/core/undo/withToast';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import {
  Button,
  DetailPanel,
  EmptyState,
  Icon,
  IconButton,
  ItemList,
  ItemRow,
  MetaChips,
  PageAction,
  PageHeader,
  SplitView,
  Tabs,
  categoryColor,
  useMediaQuery,
  useOpenParam,
  useAdvancedMenuItem,
  useSplitView,
} from '@/ui';
import { StartDataMenu } from '@/core/importer/StartDataMenu';
import { HeroFigure, HeroSlot, SignatureMark } from '@/ui/identity';
import { IdlePrompt } from '../components/IdlePrompt';
import { JobEditor, type JobTarget } from '../components/JobEditor';
import { Report, WeekBars } from '../components/Report';
import { DayTimeline, TimerHead } from '../components/TimerHead';
import { RunningCard } from '../components/RunningCard';
import { SessionEditor, type SessionTarget } from '../components/SessionEditor';
import { SessionSourceLink, useSessionSource } from '../components/SessionSource';
import { duration } from '../components/format';
import { useClients, useJobs, useSessions } from '../data';
import { rangeOf, runningSeconds, runningSession, sessionMinutes, stopwatch } from '../logic';
import { jobRepo, sessionRepo, startSession } from '../repo';
import styles from '../timetrack.module.css';
import { tTimetrack } from '@/strings.timetrack';

const VIEWS = ['today', 'report', 'jobs'] as const;
type View = (typeof VIEWS)[number];

export default function TimetrackPage() {
  const [params, setParams] = useSearchParams();
  const raw = params.get('view');
  const view: View = (VIEWS as readonly string[]).includes(raw ?? '') ? (raw as View) : 'today';
  const jobs = useJobs(false);
  const archived = useJobs(true);
  const clients = useClients();
  const day = today();
  const sessions = useSessions(addDaysStr(day, -70));
  const [session, setSession] = useState<SessionTarget>(null);
  const [job, setJob] = useState<JobTarget>(null);
  const wide = useSplitView();
  const advancedItem = useAdvancedMenuItem('timetrack');
  const [picked, setPicked] = useState<string | 'closed' | null>(null);
  useOpenParam(
    (id) => sessionRepo.get(id),
    (s) => setSession(s),
  );

  // Z6: the day's blocks wait until projects and entries are read, so they arrive in one piece (the stage, the
  // tiles and the list do not first stand on an empty page and then push each other down).
  const loaded = jobs !== undefined && archived !== undefined && sessions !== undefined;
  const running = runningSession(sessions ?? []);
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)');
  // A running entry ticks every second (every 30 s with reduced motion); otherwise the day bar's "now" line moves
  // once a minute.
  const ticking = Boolean(running) && !running?.pausedAt;
  const nowMs = useNow(ticking ? (reduced ? 30_000 : 1000) : 60_000, ticking || view === 'today');
  const jobMap = useMemo(
    () => new Map((jobs ?? []).concat(archived ?? []).map((j) => [j.id, j])),
    [jobs, archived],
  );
  const todays = (sessions ?? []).filter((s) => s.date === day);
  const todayMinutes = todays.reduce((sum, s) => sum + sessionMinutes(s, nowMs), 0);
  const tidy = useUiStore((s) => s.pictures === 'tidy');
  const weekStart = useWeekStart();
  // Today's and this week's minutes per project, for the start tiles.
  const weekFrom = rangeOf('week', day, weekStart === 7 ? 7 : 1).from;
  const perJob = (from: string) => {
    const sums = new Map<string, number>();
    for (const s of sessions ?? [])
      if (s.jobId && s.date >= from && s.date <= day)
        sums.set(s.jobId, (sums.get(s.jobId) ?? 0) + sessionMinutes(s, nowMs));
    return sums;
  };
  const jobToday = perJob(day);
  const jobWeek = perJob(weekFrom);

  // `?new=1` (Quick-Add) opens the manual entry; closing it drops the parameter.
  const openSession: SessionTarget = session ?? (params.get('new') ? 'new' : null);
  const closeSession = () => {
    setSession(null);
    if (params.get('new')) {
      const next = new URLSearchParams(params);
      next.delete('new');
      setParams(next, { replace: true });
    }
  };
  const setView = (v: View) => {
    const next = new URLSearchParams(params);
    if (v === 'today') next.delete('view');
    else next.set('view', v);
    setParams(next, { replace: true });
  };

  async function start(id: string, name: string) {
    await startSession(id);
    useUiStore.getState().toast(tTimetrack.startedToast(name));
  }

  // Master–detail (layout `split`): on a wide page the picked entry of today lies in the panel beside the list,
  // below that width a row opens the dialog.
  const detail =
    !wide || picked === 'closed' || view !== 'today'
      ? undefined
      : (todays.find((s) => s.id === picked) ?? todays[0]);
  // „Für: <title>“ in the panel: what the session was started for, read through that module (TT1).
  const detailSource = useSessionSource(detail?.ref);

  // A click in a gap of the day bar adds that stretch for the project worked on just before (else the first one),
  // with "Rückgängig"; on a wide page the new entry opens in the panel.
  async function addGap(start: string, end: string) {
    const before = todays
      .filter((s) => s.endTime && s.endTime <= start)
      .sort((a, b) => (b.endTime ?? '').localeCompare(a.endTime ?? ''))[0];
    const jobId = before?.jobId ?? jobs?.[0]?.id;
    const created = await changeWithUndo(
      () =>
        sessionRepo.create({
          ...(jobId ? { jobId } : {}),
          date: day,
          startTime: start,
          endTime: end,
          breakMin: 0,
        }),
      tTimetrack.day.added(start, end),
    );
    if (wide) setPicked(created.id);
  }

  // U10: without a project the page says one thing (the empty state); idle line and day list follow the first project.
  const noJobs = !!jobs && jobs.length === 0;
  const runJob = running?.jobId ? jobMap.get(running.jobId) : undefined;
  // On "Heute" the running entry has its own large clock on the stage: the head then says the day's total.
  const headRuns = running && view !== 'today';
  const figure = headRuns
    ? stopwatch(runningSeconds(running, nowMs), !reduced)
    : stopwatch(todayMinutes * 60, false);

  const timeline = (
    <DayTimeline
      sessions={todays}
      day={day}
      nowMs={nowMs}
      jobs={jobMap}
      tidy={tidy}
      picked={detail?.id}
      onPick={(id) => {
        const s = todays.find((x) => x.id === id);
        if (wide) setPicked(id);
        else if (s) setSession(s);
      }}
      onGap={(start, end) => void addGap(start, end)}
    />
  );

  return (
    <>
      <PageHeader
        title={tTimetrack.title}
        // Phone: the "⋯" menu lies beside the report's range, not on a row of its own. The stage on "Heute" and the
        // project rows reach the right edge: there the menu keeps its row.
        besideContent={view === 'report'}
        views={
          <Tabs
            label={tTimetrack.tabs.label}
            value={view}
            options={VIEWS.map((v) => ({ value: v, label: tTimetrack.tabs[v] }))}
            onChange={setView}
          />
        }
      >
        {/* C29: Start/Stopp is the page's one filled action; adding a past entry is the page's entry (the plus on
            the phone), not filled. */}
        {/* One entry per view: "Projekte" adds a project, the two others a past entry. */}
        {view === 'jobs' ? (
          <PageAction
            short={tTimetrack.job.short}
            variant="secondary"
            onClick={() => setJob('new')}
          >
            <Icon name="plus" size={18} />
            {tTimetrack.job.add}
          </PageAction>
        ) : (
          <PageAction
            short={tTimetrack.entryShort}
            variant="secondary"
            onClick={() => setSession('new')}
          >
            <Icon name="plus" size={18} />
            {tTimetrack.add}
          </PageAction>
        )}
        <StartDataMenu moduleId="timetrack" items={[advancedItem]} />
      </PageHeader>
      <HeroSlot area="figure">
        <HeroFigure
          type="mono"
          testId="timetrack-figure"
          label={
            headRuns
              ? (runJob?.name ?? tTimetrack.running)
              : running
                ? tTimetrack.today
                : tTimetrack.head.idle
          }
          value={figure}
          detail={
            headRuns
              ? `${running.pausedAt ? `${tTimetrack.paused} · ` : ''}${tTimetrack.since(running.startTime)}`
              : tTimetrack.todayTotal(duration(todayMinutes))
          }
        />
      </HeroSlot>

      {running ? <IdlePrompt session={running} /> : null}

      {/* "Auswertung" reads the past: no dial and no Start/Stopp on top of it (the head figure still runs). */}
      {view === 'report' ? null : (
        <TimerHead
          sessions={todays}
          running={running}
          firstJob={(jobs ?? [])[0]}
          showStop={view !== 'today'}
        />
      )}

      {view === 'today' && loaded ? (
        <>
          {/* A timer can run without an active project (started from the calendar, project archived): it keeps its
              stage and its Stopp, also above the empty state. */}
          {running ? (
            <RunningCard session={running} job={runJob} jobs={jobs ?? []} nowMs={nowMs} tidy={tidy}>
              {timeline}
            </RunningCard>
          ) : noJobs ? null : (
            <section className={styles.stage} aria-label={tTimetrack.day.label}>
              <p className={styles.stageLine}>
                <span>{tTimetrack.idleNow}</span>
                {todayMinutes > 0 ? (
                  <span className={styles.meta}>
                    {tTimetrack.todayTotal(duration(todayMinutes))}
                  </span>
                ) : null}
              </p>
              {timeline}
            </section>
          )}
          {noJobs ? (
            <EmptyState
              title={tTimetrack.emptyJobs}
              testId="timetrack-empty"
              motif={<SignatureMark id="stopwatch" size={64} />}
            >
              <Button variant="primary" onClick={() => setJob('new')}>
                {tTimetrack.widgetText.addJob}
              </Button>
            </EmptyState>
          ) : (
            // Wide: the tiles and this week side by side, so the week is on the first screen.
            <div className={styles.overview}>
              <ul className={styles.starts} aria-label={tTimetrack.tiles.label}>
                {(jobs ?? []).map((j) => {
                  const runs = running?.jobId === j.id;
                  return (
                    <li
                      key={j.id}
                      className={styles.tile}
                      data-running={runs ? 'true' : undefined}
                      data-tidy={tidy ? 'true' : undefined}
                      style={{ '--job': categoryColor(j.tone) } as CSSProperties}
                    >
                      {/* The whole tile is the start button (its hit area covers the tile); the running one is not. */}
                      {runs ? (
                        <span className={styles.tileHead}>
                          <span className={styles.plate} aria-hidden="true">
                            <Icon name="timer" size={18} />
                          </span>
                          <span className={styles.tileName}>{j.name}</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          className={styles.tileHead}
                          aria-label={tTimetrack.startFor(j.name)}
                          onClick={() => void start(j.id, j.name)}
                        >
                          <span className={styles.plate} aria-hidden="true">
                            <Icon name="play" size={18} />
                          </span>
                          <span className={styles.tileName}>{j.name}</span>
                        </button>
                      )}
                      <MetaChips
                        items={[
                          {
                            icon: 'clock',
                            label: tTimetrack.tiles.today(
                              formatMinutes(jobToday.get(j.id) ?? 0, { compact: true }),
                            ),
                          },
                          {
                            icon: 'calendarDays',
                            label: tTimetrack.tiles.week(
                              formatMinutes(jobWeek.get(j.id) ?? 0, { compact: true }),
                            ),
                          },
                        ]}
                        state={runs ? tTimetrack.running : undefined}
                      />
                    </li>
                  );
                })}
              </ul>
              <WeekBars sessions={sessions ?? []} jobs={jobMap} nowMs={nowMs} tidy={tidy} />
            </div>
          )}
          {todays.length === 0 ? (
            noJobs ? null : (
              <p>{tTimetrack.noSessions}</p>
            )
          ) : (
            <SplitView
              enabled={detail !== undefined}
              asideLabel={tTimetrack.detail.label}
              aside={
                detail ? (
                  <DetailPanel
                    testId="session-detail"
                    eyebrow={formatDay(detail.date, 'EEEE, d. MMMM')}
                    title={
                      (detail.jobId ? jobMap.get(detail.jobId)?.name : undefined) ??
                      detail.note ??
                      tTimetrack.noJob
                    }
                    facts={[
                      {
                        label: tTimetrack.detail.time,
                        value: `${detail.startTime} – ${detail.endTime ?? tTimetrack.running}`,
                      },
                      ...(detailSource
                        ? [
                            {
                              label: tTimetrack.source.label,
                              value: <SessionSourceLink source={detailSource} />,
                            },
                          ]
                        : []),
                      ...(detail.breakMin
                        ? [
                            {
                              label: tTimetrack.detail.breakTime,
                              value: duration(detail.breakMin),
                            },
                          ]
                        : []),
                      // The row says how long this entry was; the panel adds what the project took today.
                      ...(detail.jobId && jobMap.has(detail.jobId)
                        ? [
                            {
                              label: tTimetrack.detail.jobToday,
                              value: duration(
                                todays
                                  .filter((s) => s.jobId === detail.jobId)
                                  .reduce((sum, s) => sum + sessionMinutes(s, nowMs), 0),
                              ),
                            },
                          ]
                        : []),
                      ...(detail.jobId && jobMap.has(detail.jobId) && detail.note
                        ? [{ label: t.form.note, value: detail.note }]
                        : []),
                    ]}
                    onClose={() => setPicked('closed')}
                    actions={
                      <Button onClick={() => setSession(detail)} data-row-edit>
                        {t.actions.edit}
                      </Button>
                    }
                  />
                ) : null
              }
            >
              <ItemList label={tTimetrack.tabs.today}>
                {todays.map((s) => {
                  const j = s.jobId ? jobMap.get(s.jobId) : undefined;
                  return (
                    <ItemRow
                      key={s.id}
                      title={j?.name ?? s.note ?? tTimetrack.noJob}
                      meta={`${s.startTime} – ${s.endTime ?? '…'} · ${duration(sessionMinutes(s, nowMs))}`}
                      lead={
                        <span
                          className={styles.dot}
                          style={{ background: categoryColor(j?.tone ?? 0) }}
                          aria-hidden="true"
                        />
                      }
                      current={detail?.id === s.id}
                      onOpen={() => (wide ? setPicked(s.id) : setSession(s))}
                      // Beside the panel a row only picks: correcting an entry stays one click (and the E key).
                      actions={
                        wide ? (
                          <IconButton
                            label={`${tTimetrack.edit}: ${j?.name ?? s.note ?? tTimetrack.noJob}`}
                            data-row-edit
                            onClick={() => setSession(s)}
                          >
                            <Icon name="edit" size={16} />
                          </IconButton>
                        ) : undefined
                      }
                    />
                  );
                })}
              </ItemList>
            </SplitView>
          )}
        </>
      ) : null}

      {view === 'report' ? (
        <Report
          sessions={sessions ?? []}
          jobs={[...(jobs ?? []), ...(archived ?? [])]}
          clients={clients ?? []}
        />
      ) : null}

      {view === 'jobs' ? (
        <>
          <ItemList>
            {[...(jobs ?? []), ...(archived ?? [])].map((j) => {
              const client = (clients ?? []).find((c) => c.id === j.clientId);
              const bits = [
                client?.name,
                j.rateCents && j.billable
                  ? tTimetrack.job.rateLine(formatMoney(j.rateCents))
                  : undefined,
                !j.billable ? tTimetrack.job.notBillable : undefined,
                j.archived ? tTimetrack.job.archived : undefined,
              ].filter(Boolean);
              return (
                <ItemRow
                  key={j.id}
                  title={j.name}
                  meta={bits.join(' · ')}
                  lead={
                    <span
                      className={styles.dot}
                      style={{ background: categoryColor(j.tone) }}
                      aria-hidden="true"
                    />
                  }
                  onOpen={() => setJob(j)}
                  end={
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() =>
                        void changeWithUndo(
                          () => jobRepo.update(j.id, { archived: j.archived ? undefined : true }),
                          j.archived ? undefined : tTimetrack.job.archived,
                        )
                      }
                    >
                      {j.archived ? tTimetrack.job.restore : tTimetrack.job.archive}
                    </Button>
                  }
                />
              );
            })}
          </ItemList>
        </>
      ) : null}

      <SessionEditor target={jobs ? openSession : null} jobs={jobs ?? []} onClose={closeSession} />
      <JobEditor
        target={job}
        clients={clients ?? []}
        nextOrder={(jobs?.length ?? 0) + 1}
        onClose={() => setJob(null)}
      />
    </>
  );
}

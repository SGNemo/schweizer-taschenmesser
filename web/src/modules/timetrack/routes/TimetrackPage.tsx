import { useMemo, useState, type CSSProperties } from 'react';
import { useSearchParams } from 'react-router';
import { useNow } from '@/core/focus/useNow';
import { formatMoney } from '@/core/money';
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
  LeadPlate,
  MetaChips,
  PageAction,
  PageHeader,
  SplitView,
  Tabs,
  categoryColor,
  useOpenParam,
  useAdvancedMenuItem,
  useSplitView,
} from '@/ui';
import { StartDataMenu } from '@/core/importer/StartDataMenu';
import { useWeekStart } from '@/core/settings/core';
import { HeroFigure, HeroSlot, SignatureMark } from '@/ui/identity';
import { IdlePrompt } from '../components/IdlePrompt';
import { JobEditor, type JobTarget } from '../components/JobEditor';
import { Report, WeekBars } from '../components/Report';
import { DayLine, TimerHead } from '../components/TimerHead';
import { RunningCard } from '../components/RunningCard';
import { SessionEditor, type SessionTarget } from '../components/SessionEditor';
import { SessionSourceLink, useSessionSource } from '../components/SessionSource';
import { duration } from '../components/format';
import { useClients, useJobs, useSessions } from '../data';
import { rangeOf, runningSession, sessionMinutes, stopwatch } from '../logic';
import { jobRepo, sessionRepo, startSession } from '../repo';
import styles from '../timetrack.module.css';
import { tTimetrack } from '@/strings.timetrack';
import type { Stored } from '@/core/db/types';
import type { Job, Session } from '../schema';

/** The project's colour as the hue of the plates inside (`LeadPlate` reads `--module-color`). */
const jobHue = (tone: number | undefined): CSSProperties | undefined =>
  tone === undefined ? undefined : ({ '--module-color': categoryColor(tone) } as CSSProperties);

/** Minutes per project in `sessions` (time without a project under ''). */
function minutesByJob(sessions: readonly Stored<Session>[], nowMs: number): Map<string, number> {
  const by = new Map<string, number>();
  for (const s of sessions) {
    const key = s.jobId ?? '';
    by.set(key, (by.get(key) ?? 0) + sessionMinutes(s, nowMs));
  }
  return by;
}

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

  const running = runningSession(sessions ?? []);
  // Minutes are enough for the totals and the day line; the hero ticks its seconds itself.
  const nowMs = useNow(30_000, Boolean(running) && !running?.pausedAt);
  const jobMap = useMemo(
    () => new Map((jobs ?? []).concat(archived ?? []).map((j) => [j.id, j])),
    [jobs, archived],
  );
  const todays = (sessions ?? []).filter((s) => s.date === day);
  const todayMinutes = todays.reduce((sum, s) => sum + sessionMinutes(s, nowMs), 0);
  const weekStart = useWeekStart();
  const week = rangeOf('week', day, weekStart === 7 ? 7 : 1);
  const weeks = (sessions ?? []).filter((s) => s.date >= week.from && s.date <= week.to);
  const todayBy = minutesByJob(todays, nowMs);
  const weekBy = minutesByJob(weeks, nowMs);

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

  // U10: without a project the page says one thing (the empty state); idle line and day list follow the first project.
  const noJobs = !!jobs && jobs.length === 0;
  const runJob = running?.jobId ? jobMap.get(running.jobId) : undefined;
  const runName = runJob?.name ?? running?.note ?? tTimetrack.noJob;

  return (
    <>
      <PageHeader
        title={tTimetrack.title}
        // Phone: the "⋯" menu lies beside the status line or the report's range, not on a row of its own. A running
        // card and the project rows reach the right edge: there the menu keeps its row.
        besideContent={!running && view !== 'jobs'}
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
      {/* Z1: the running time is the stage's hero, so the head holds today's total; "Auswertung" has no timer and
          its head shows the period's total (`Report`). */}
      {view === 'report' ? null : (
        <>
          <HeroSlot area="figure">
            <HeroFigure
              type="mono"
              testId="timetrack-figure"
              label={tTimetrack.today}
              value={stopwatch(todayMinutes * 60, false)}
              detail={
                running
                  ? running.pausedAt
                    ? tTimetrack.head.todayPaused(runName)
                    : tTimetrack.head.todayRunning(runName)
                  : tTimetrack.widgetText.idle
              }
            />
          </HeroSlot>
          <TimerHead
            sessions={todays}
            running={running}
            firstJob={(jobs ?? [])[0]}
            showStop={view !== 'today'}
          />
        </>
      )}

      {running ? <IdlePrompt session={running} /> : null}

      {view === 'today' ? (
        <>
          {noJobs ? null : running ? (
            <RunningCard session={running} job={runJob} jobs={jobs ?? []}>
              <DayLine sessions={todays} jobs={jobMap} nowMs={nowMs} />
            </RunningCard>
          ) : (
            <section
              className={styles.stage}
              aria-label={tTimetrack.stage.label}
              data-testid="timetrack-stage"
            >
              <p className={styles.meta}>{tTimetrack.idleNow}</p>
              <DayLine sessions={todays} jobs={jobMap} nowMs={nowMs} />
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
            <>
              <ul className={styles.tiles} aria-label={tTimetrack.start}>
                {(jobs ?? []).map((j) => (
                  <JobTile
                    key={j.id}
                    job={j}
                    running={running?.jobId === j.id}
                    today={todayBy.get(j.id) ?? 0}
                    week={weekBy.get(j.id) ?? 0}
                    onStart={() => void start(j.id, j.name)}
                  />
                ))}
              </ul>
              <WeekBars sessions={weeks} jobs={jobMap} day={day} nowMs={nowMs} />
            </>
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
                      meta={
                        <MetaChips
                          items={[{ icon: 'clock', label: `${s.startTime} – ${s.endTime ?? '…'}` }]}
                          state={duration(sessionMinutes(s, nowMs))}
                        />
                      }
                      lead={
                        <span className={styles.lead} style={jobHue(j?.tone)}>
                          <LeadPlate name={j?.name ?? s.note ?? tTimetrack.noJob} />
                        </span>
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
              const chips = [
                ...(client ? [{ icon: 'users' as const, label: client.name }] : []),
                ...(j.rateCents && j.billable
                  ? [
                      {
                        icon: 'coins' as const,
                        label: tTimetrack.job.rateLine(formatMoney(j.rateCents)),
                      },
                    ]
                  : []),
              ];
              const state = j.archived
                ? tTimetrack.job.archived
                : !j.billable
                  ? tTimetrack.job.notBillable
                  : undefined;
              return (
                <ItemRow
                  key={j.id}
                  title={j.name}
                  meta={
                    chips.length || state ? <MetaChips items={chips} state={state} /> : undefined
                  }
                  lead={
                    <span className={styles.lead} style={jobHue(j.tone)}>
                      <LeadPlate name={j.name} />
                    </span>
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

/**
 * A project tile (Z1, P3): the project's plate and name with today's and the week's time; one tap starts it (and
 * stops whatever runs). The start button is the name; it stretches over the whole tile, so the tile is the target
 * while the button's name stays „<Projekt> starten“. The running project's tile says so and starts nothing.
 */
function JobTile({
  job,
  running,
  today,
  week,
  onStart,
}: {
  job: Stored<Job>;
  running: boolean;
  today: number;
  week: number;
  onStart: () => void;
}) {
  return (
    <li
      className={styles.tile}
      style={jobHue(job.tone)}
      data-running={running ? '' : undefined}
      data-testid="job-tile"
    >
      <LeadPlate icon={running ? 'timer' : 'play'} />
      <span className={styles.tileText}>
        {running ? (
          <span className={styles.tileName}>{job.name}</span>
        ) : (
          <button
            type="button"
            className={styles.tileStart}
            aria-label={tTimetrack.startFor(job.name)}
            onClick={onStart}
          >
            {job.name}
          </button>
        )}
        <MetaChips
          items={[
            { icon: 'clock', label: tTimetrack.tiles.today(duration(today)) },
            { icon: 'calendarDays', label: tTimetrack.tiles.week(duration(week)) },
          ]}
          state={running ? tTimetrack.running : undefined}
        />
      </span>
    </li>
  );
}

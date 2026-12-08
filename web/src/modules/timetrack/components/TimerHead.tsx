import type { CSSProperties } from 'react';
import type { Stored } from '@/core/db/types';
import { formatList } from '@/core/i18n/format';
import { now } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { Button, Icon, categoryColor } from '@/ui';
import { HeroSlot, Stopwatch } from '@/ui/identity';
import { endEpoch, hhmm, sessionMinutes, startEpoch } from '../logic';
import { startSession, stopSession } from '../repo';
import type { Job, Session } from '../schema';
import { duration } from './format';
import styles from '../timetrack.module.css';
import { tTimetrack } from '@/strings.timetrack';

/** A working day for the dial: the arc is full after eight tracked hours (shape only; the figure says the time). */
const DAY_MINUTES = 8 * 60;

/**
 * The signature slot of the time head: a stopwatch dial whose arc is today's tracked time (C25: a round shape of its
 * own, not the calendar's hour strip), and Start/Stopp as the one main action of the page (C29; Start = the first
 * project, the tiles below pick another). Pause stays on the running card.
 */
export function TimerHead({
  sessions,
  running,
  firstJob,
  showStop = true,
}: {
  sessions: readonly Stored<Session>[];
  running?: Stored<Session>;
  firstJob?: Stored<Job>;
  /** False while the running card (with its own Stopp) is on the page. */
  showStop?: boolean;
}) {
  const at = now();
  const tracked = sessions.reduce((sum, s) => sum + sessionMinutes(s, at), 0);
  return (
    <HeroSlot area="signature">
      <div className={styles.timerHead} data-testid="timer-head">
        <Stopwatch fill={tracked / DAY_MINUTES} running={!!running && !running.pausedAt} />
        {running ? (
          showStop ? (
            <Button
              variant="primary"
              onClick={() => {
                const minutes = sessionMinutes(running, now());
                void stopSession(running).then(() =>
                  useUiStore.getState().toast(tTimetrack.stoppedToast(minutes)),
                );
              }}
            >
              <Icon name="close" size={18} />
              {tTimetrack.stop}
            </Button>
          ) : null
        ) : firstJob ? (
          <Button
            variant="primary"
            aria-label={`${tTimetrack.start}: ${firstJob.name}`}
            onClick={() =>
              void startSession(firstJob.id).then(() =>
                useUiStore.getState().toast(tTimetrack.startedToast(firstJob.name)),
              )
            }
          >
            <Icon name="play" size={18} />
            {tTimetrack.start}
          </Button>
        ) : null}
      </div>
    </HeroSlot>
  );
}

/** One entry of today on the day line, in minutes since the day's midnight. */
export interface DayBlock {
  id: string;
  /** Minutes since midnight. */
  start: number;
  /** Minutes since midnight; a session that runs past midnight ends at 24:00 here. */
  end: number;
  /** The project's colour index; absent = without a project (a neutral block). */
  tone?: number;
  name: string;
  running: boolean;
  startTime: string;
  /** `HH:mm` of the end; absent while it runs. */
  endTime?: string;
}

const DAY = 24 * 60;
const clampDay = (m: number) => Math.max(0, Math.min(DAY, m));

/** Today's sessions as blocks on the day line, by start; a running one ends now (a paused one where it paused). */
export function dayBlocks(
  sessions: readonly Stored<Session>[],
  jobs: ReadonlyMap<string, Pick<Job, 'name' | 'tone'>>,
  nowMs: number,
  noJob: string,
): DayBlock[] {
  return sessions
    .map((s) => {
      const midnight = startEpoch({ ...s, startTime: '00:00' });
      const job = s.jobId ? jobs.get(s.jobId) : undefined;
      const start = clampDay(Math.round((startEpoch(s) - midnight) / 60_000));
      const end = clampDay(Math.round((endEpoch(s, nowMs) - midnight) / 60_000));
      return {
        id: s.id,
        start,
        end: Math.max(start, end),
        ...(job ? { tone: job.tone } : {}),
        name: job?.name ?? s.note ?? noJob,
        running: !s.endTime,
        startTime: s.startTime,
        ...(s.endTime ? { endTime: s.endTime } : {}),
      };
    })
    .sort((a, b) => a.start - b.start);
}

/**
 * The hours the day line spans: the working hours 8–18, widened to the first start, the last end and now, so a
 * block or the "now" mark never falls off the line.
 */
export function dayRange(
  blocks: readonly DayBlock[],
  nowMin: number,
): { from: number; to: number } {
  const first = Math.min(8 * 60, ...blocks.map((b) => b.start));
  const last = Math.max(18 * 60, nowMin, ...blocks.map((b) => b.end));
  return { from: Math.floor(first / 60), to: Math.min(24, Math.ceil(last / 60)) };
}

/** The sentence of the day line: what a screen reader hears and what "Bilder: Aufgeräumt" shows instead. */
export function daySentence(blocks: readonly DayBlock[], totalMinutes: number): string {
  if (blocks.length === 0) return tTimetrack.noSessions;
  const parts = blocks.map((b) =>
    b.endTime
      ? tTimetrack.stage.part(b.name, b.startTime, b.endTime)
      : tTimetrack.stage.partRunning(b.name, b.startTime),
  );
  return tTimetrack.stage.day(duration(totalMinutes), formatList(parts));
}

/**
 * The day line, the stage of "Heute" (Z1, P1): one bar over the working hours with a block per entry in its
 * project's colour; the running block grows with the time, a mark stands at now. A picture of the list below it, so
 * it is one `img` with the day's sentence (the projects' names travel with their colour in that sentence, on the
 * project tiles and in the list). Under "Bilder: Aufgeräumt" the sentence is the line.
 */
export function DayLine({
  sessions,
  jobs,
  nowMs,
}: {
  sessions: readonly Stored<Session>[];
  jobs: ReadonlyMap<string, Stored<Job>>;
  nowMs: number;
}) {
  const tidy = useUiStore((s) => s.pictures === 'tidy');
  const blocks = dayBlocks(sessions, jobs, nowMs, tTimetrack.noJob);
  const total = sessions.reduce((sum, s) => sum + sessionMinutes(s, nowMs), 0);
  const sentence = daySentence(blocks, total);
  if (tidy)
    return (
      <p className={styles.dayText} data-testid="day-line">
        {sentence}
      </p>
    );
  const [h, m] = hhmm(nowMs).split(':').map(Number) as [number, number];
  const nowMin = h * 60 + m;
  const { from, to } = dayRange(blocks, nowMin);
  const span = (to - from) * 60;
  const at = (min: number) => (min - from * 60) / span;
  // An hour mark per hour on a short day, every second hour on a long one, so the numbers never crowd.
  const step = to - from > 10 ? 2 : 1;
  const hours = Array.from({ length: to - from + 1 }, (_, i) => from + i).filter(
    (hour) => (hour - from) % step === 0,
  );
  return (
    <div className={styles.day} role="img" aria-label={sentence} data-testid="day-line">
      <div className={styles.dayTrack} aria-hidden="true">
        {blocks.map((b) => (
          <i
            key={b.id}
            className={styles.dayBlock}
            data-running={b.running ? '' : undefined}
            data-nojob={b.tone === undefined ? '' : undefined}
            style={
              {
                '--x': at(b.start),
                '--w': (b.end - b.start) / span,
                ...(b.tone !== undefined ? { '--c': categoryColor(b.tone) } : {}),
              } as CSSProperties
            }
          />
        ))}
        <i className={styles.dayNow} style={{ '--x': at(nowMin) } as CSSProperties} />
      </div>
      <div className={styles.dayHours} aria-hidden="true">
        {hours.map((hour) => (
          <span key={hour} style={{ '--x': at(hour * 60) } as CSSProperties}>
            {hour}
          </span>
        ))}
      </div>
    </div>
  );
}

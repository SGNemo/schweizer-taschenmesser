import type { CSSProperties, MouseEvent } from 'react';
import type { Stored } from '@/core/db/types';
import { toDateString, toEpoch } from '@/core/time/dates';
import { now } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { Button, Icon, categoryColor } from '@/ui';
import { HeroSlot, Stopwatch } from '@/ui/identity';
import { endEpoch, sessionMinutes } from '../logic';
import { startSession, stopSession } from '../repo';
import type { Job, Session } from '../schema';
import styles from '../timetrack.module.css';
import { tTimetrack } from '@/strings.timetrack';

/** The day bar always spans at least these working hours; earlier or later entries widen it. */
const DAY_FROM = 8;
const DAY_TO = 18;
/** A click in a gap adds at most this much (and never past the next entry or "now"). */
const GAP_ADD_MIN = 60;
/** Gaps shorter than this take no click: too thin to hit, too short to be worth an entry. */
const GAP_MIN = 15;

type DaySession = Pick<
  Session,
  | 'jobId'
  | 'date'
  | 'startTime'
  | 'endDate'
  | 'endTime'
  | 'breakMin'
  | 'pausedDate'
  | 'pausedAt'
  | 'note'
> & { id: string };

export interface DayBlock {
  id: string;
  /** Minutes after midnight of the day (clamped to the day). */
  start: number;
  end: number;
  running: boolean;
  jobId?: string;
}
export interface DayGap {
  start: number;
  end: number;
}
export interface DayLayout {
  /** First and last hour the bar shows. */
  from: number;
  to: number;
  blocks: DayBlock[];
  /** Free stretches between the start of the bar and "now" that a click can fill. */
  gaps: DayGap[];
  /** "Now" in minutes after midnight, when it falls on this day. */
  now?: number;
}

/**
 * Where today's sessions lie on the day bar: one block per session (a running one ends "now", a night shift ends at
 * midnight), the hours the bar spans (08–18 at least) and the gaps before "now" a click may fill. Pure.
 */
export function dayLayout(sessions: readonly DaySession[], day: string, nowMs: number): DayLayout {
  // By the clock on the wall, not by the time since midnight: a day of the clock change has 23 or 25 hours.
  const onClock = (ms: number): number => {
    const d = new Date(ms);
    const date = toDateString(d);
    if (date !== day) return date < day ? 0 : 24 * 60;
    return d.getHours() * 60 + d.getMinutes();
  };
  const toMin = (ms: number) => onClock(Math.round(ms / 60_000) * 60_000);
  // "Now" rounds down, so a gap (and the entry it adds) never ends in the future.
  const nowMin = toDateString(new Date(nowMs)) === day ? onClock(nowMs) : undefined;
  const blocks = sessions
    .filter((s) => s.date === day)
    .map((s) => ({
      id: s.id,
      start: toMin(toEpoch(s.date, s.startTime)),
      end: toMin(endEpoch(s, nowMs)),
      running: !s.endTime,
      ...(s.jobId ? { jobId: s.jobId } : {}),
    }))
    // The hour the clock repeats in autumn could end a block before its start.
    .map((b) => ({ ...b, end: Math.max(b.start, b.end) }))
    .sort((a, b) => a.start - b.start);
  const first = Math.min(DAY_FROM * 60, ...blocks.map((b) => b.start));
  const last = Math.max(DAY_TO * 60, ...blocks.map((b) => b.end), (nowMin ?? 0) + 30);
  const from = Math.floor(first / 60);
  const to = Math.min(24, Math.ceil(last / 60));
  const gaps: DayGap[] = [];
  const limit = nowMin ?? to * 60;
  let cursor = from * 60;
  for (const b of blocks) {
    if (b.start - cursor >= GAP_MIN && cursor < limit)
      gaps.push({ start: cursor, end: Math.min(b.start, limit) });
    // A running entry (paused too) owns the day up to "now": no gap after it.
    cursor = b.running ? limit : Math.max(cursor, b.end);
  }
  if (limit - cursor >= GAP_MIN) gaps.push({ start: cursor, end: limit });
  return { from, to, blocks, gaps: gaps.filter((g) => g.end - g.start >= GAP_MIN), now: nowMin };
}

/**
 * What a click at `at` (minutes after midnight) in `gap` adds: from the quarter hour at or before the click (never
 * before the gap) for at most an hour, never past the gap's end. Pure.
 */
export function gapPick(gap: DayGap, at: number): DayGap {
  const start = Math.max(gap.start, Math.min(Math.floor(at / 15) * 15, gap.end - GAP_MIN));
  return { start, end: Math.min(gap.end, start + GAP_ADD_MIN) };
}

const clock = (min: number) =>
  `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

/**
 * The stage's picture of the day (P1, P2): one bar over the working hours, a block per entry in its project's colour,
 * the running block growing up to the "now" line. A click on a block picks the entry; a click in a gap before "now"
 * adds time there. A pointer shortcut only: the list below holds every entry as a row, "Zeit eintragen" adds one, and
 * the bar's name is the same day as a sentence. Under "Bilder: Aufgeräumt" the sentence is all that shows.
 */
export function DayTimeline({
  sessions,
  day,
  nowMs,
  jobs,
  tidy = false,
  picked,
  onPick,
  onGap,
}: {
  sessions: readonly DaySession[];
  day: string;
  nowMs: number;
  jobs: ReadonlyMap<string, Pick<Job, 'name' | 'tone'>>;
  tidy?: boolean;
  picked?: string;
  onPick?: (id: string) => void;
  onGap?: (start: string, end: string) => void;
}) {
  const layout = dayLayout(sessions, day, nowMs);
  const span = (layout.to - layout.from) * 60;
  const pct = (min: number) => `${((min / span) * 100).toFixed(3)}%`;
  const pos = (min: number) => pct(min - layout.from * 60);
  const nameOf = (b: DayBlock) =>
    (b.jobId ? jobs.get(b.jobId)?.name : undefined) ??
    sessions.find((s) => s.id === b.id)?.note ??
    tTimetrack.noJob;
  const sentence =
    layout.blocks.length === 0
      ? tTimetrack.day.none
      : tTimetrack.day.sentence(
          layout.blocks.map((b) =>
            tTimetrack.day.part(
              clock(b.start),
              b.running ? tTimetrack.day.now : clock(b.end),
              nameOf(b),
            ),
          ),
        );
  if (tidy)
    return (
      <p className={styles.daySentence} data-testid="day-timeline">
        {sentence}
      </p>
    );

  // Hour labels: every hour while they fit, every second hour on a long day.
  const step = layout.to - layout.from > 12 ? 2 : 1;
  const hours = Array.from(
    { length: layout.to - layout.from + 1 },
    (_, i) => layout.from + i,
  ).filter((h) => (h - layout.from) % step === 0);

  function gapClick(e: MouseEvent<HTMLElement>, gap: DayGap) {
    const track = e.currentTarget.parentElement!.getBoundingClientRect();
    const at = layout.from * 60 + ((e.clientX - track.left) / track.width) * span;
    const pick = gapPick(gap, Math.round(at));
    onGap?.(clock(pick.start), clock(pick.end));
  }

  return (
    <div className={styles.day} data-testid="day-timeline">
      <div className={styles.dayTrack} role="img" aria-label={sentence}>
        {onGap
          ? layout.gaps.map((g) => (
              <span
                key={`gap-${g.start}`}
                className={styles.dayGap}
                style={{ left: pos(g.start), width: pct(g.end - g.start) }}
                title={tTimetrack.day.addHere}
                onClick={(e) => gapClick(e, g)}
              >
                <Icon name="plus" size={16} />
              </span>
            ))
          : null}
        {layout.blocks.map((b) => {
          const job = b.jobId ? jobs.get(b.jobId) : undefined;
          return (
            <span
              key={b.id}
              className={styles.dayBlock}
              data-running={b.running ? 'true' : undefined}
              data-picked={picked === b.id ? 'true' : undefined}
              style={
                {
                  left: pos(b.start),
                  width: `max(4px, ${pct(b.end - b.start)})`,
                  '--job': categoryColor(job?.tone ?? 0),
                } as CSSProperties
              }
              title={`${clock(b.start)} – ${b.running ? tTimetrack.day.now : clock(b.end)} · ${nameOf(b)}`}
              onClick={onPick ? () => onPick(b.id) : undefined}
            />
          );
        })}
        {layout.now !== undefined && layout.now <= layout.to * 60 ? (
          <span className={styles.dayNow} style={{ left: pos(layout.now) }} />
        ) : null}
      </div>
      <div className={styles.dayHours} aria-hidden="true">
        {hours.map((h) => (
          <span key={h} style={{ left: pos(h * 60) }}>
            {h}
          </span>
        ))}
      </div>
    </div>
  );
}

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

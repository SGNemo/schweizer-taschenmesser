import { useState, type CSSProperties, type ReactNode } from 'react';
import type { Stored } from '@/core/db/types';
import { useNow } from '@/core/focus/useNow';
import { now } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { changeWithUndo } from '@/core/undo/withToast';
import { Button, Dialog, Icon, IconButton, categoryColor, useMediaQuery } from '@/ui';
import { pauseSession, resumeSession, startSession, stopSession } from '../repo';
import { runningSeconds, sessionMinutes, stopwatch } from '../logic';
import type { Job, Session } from '../schema';
import { duration } from './format';
import styles from '../timetrack.module.css';
import { tTimetrack } from '@/strings.timetrack';

/**
 * The running timer as the page's stage (CONCEPT ui-ideas-2026-12 §2, the music player's shape): the project's name
 * and its colour as the surface, the running time large, Pause/Weiter and "Wechseln" as icons and "Stopp" as the one
 * labelled main action. `children` is the day bar under it. "Wechseln" opens the other projects; picking one stops
 * this entry and starts that one. Under "Bilder: Aufgeräumt" the surface stays neutral (the dot keeps the colour).
 */
export function RunningCard({
  session,
  job,
  jobs = [],
  nowMs: givenNow,
  tidy = false,
  children,
}: {
  session: Stored<Session>;
  job?: Stored<Job>;
  /** Projects to switch to (the running one is left out). */
  jobs?: readonly Stored<Job>[];
  /** The page's clock (ticks every second while it runs); without it the card keeps its own, slower one. */
  nowMs?: number;
  tidy?: boolean;
  children?: ReactNode;
}) {
  const ownNow = useNow(30_000, givenNow === undefined);
  const nowMs = givenNow ?? ownNow;
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [switching, setSwitching] = useState(false);
  const name = job?.name ?? session.note ?? tTimetrack.noJob;
  const paused = Boolean(session.pausedAt);
  const others = jobs.filter((j) => j.id !== session.jobId);
  // Seconds only while it runs and motion is welcome; paused or calm, the minutes are enough.
  const time = stopwatch(runningSeconds(session, nowMs), !reduced && !paused);

  return (
    <section
      className={styles.running}
      data-tidy={tidy ? 'true' : undefined}
      data-paused={paused ? 'true' : undefined}
      style={{ '--job': categoryColor(job?.tone ?? 0) } as CSSProperties}
      aria-label={tTimetrack.running}
      data-testid="running-card"
    >
      <div className={styles.runningTop}>
        <p className={styles.runningName}>
          <span className={styles.dot} aria-hidden="true" />
          {name}
        </p>
        <span className={styles.runningState}>
          <Icon name={paused ? 'pause' : 'timer'} size={14} />
          {paused ? tTimetrack.paused : tTimetrack.running}
        </span>
      </div>
      <div className={styles.runningMain}>
        <div>
          <p className={styles.runningTime} data-testid="running-time">
            {time}
          </p>
          <p className={styles.meta}>
            {tTimetrack.since(session.startTime)}
            {session.breakMin > 0
              ? ` · ${tTimetrack.detail.breakTime} ${duration(session.breakMin)}`
              : ''}
          </p>
        </div>
        <div className={styles.controls}>
          {others.length > 0 ? (
            <IconButton label={tTimetrack.hero.switch} onClick={() => setSwitching(true)}>
              <Icon name="swap" size={20} />
            </IconButton>
          ) : null}
          {paused ? (
            <IconButton
              label={tTimetrack.resume}
              variant="secondary"
              className={styles.round}
              onClick={() => void changeWithUndo(() => resumeSession(session))}
            >
              <Icon name="play" size={22} />
            </IconButton>
          ) : (
            <IconButton
              label={tTimetrack.pause}
              variant="secondary"
              className={styles.round}
              onClick={() => void changeWithUndo(() => pauseSession(session))}
            >
              <Icon name="pause" size={22} />
            </IconButton>
          )}
          <Button
            variant="primary"
            onClick={() => {
              const minutes = sessionMinutes(session, now());
              void stopSession(session).then(() =>
                useUiStore.getState().toast(tTimetrack.stoppedToast(minutes)),
              );
            }}
          >
            <span className={styles.stopGlyph} aria-hidden="true" />
            {tTimetrack.stop}
          </Button>
        </div>
      </div>
      {children}
      <Dialog
        open={switching}
        onClose={() => setSwitching(false)}
        title={tTimetrack.hero.switchTitle}
      >
        <ul className={styles.switchList}>
          {others.map((j) => (
            <li key={j.id}>
              <button
                type="button"
                className={styles.switchItem}
                data-autofocus={j === others[0] ? true : undefined}
                onClick={() => {
                  setSwitching(false);
                  void startSession(j.id).then(() =>
                    useUiStore.getState().toast(tTimetrack.startedToast(j.name)),
                  );
                }}
              >
                <span
                  className={styles.plate}
                  style={{ '--job': categoryColor(j.tone) } as CSSProperties}
                  aria-hidden="true"
                >
                  <Icon name="play" size={18} />
                </span>
                {j.name}
              </button>
            </li>
          ))}
        </ul>
      </Dialog>
    </section>
  );
}

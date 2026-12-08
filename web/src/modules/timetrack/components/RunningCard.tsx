import { useId, useState, type CSSProperties, type ReactNode } from 'react';
import type { Stored } from '@/core/db/types';
import { useNow } from '@/core/focus/useNow';
import { now } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { changeWithUndo } from '@/core/undo/withToast';
import { Button, Icon, IconButton, LeadPlate, categoryColor, useMediaQuery } from '@/ui';
import { pauseSession, resumeSession, startSession, stopSession } from '../repo';
import { runningSeconds, sessionMinutes, stopwatch } from '../logic';
import type { Job, Session } from '../schema';
import styles from '../timetrack.module.css';
import { tTimetrack } from '@/strings.timetrack';

/**
 * The running timer as the hero of the stage (Z1, the music player's shape): the project's plate and name, since
 * when, the time large, and icon controls around one labelled main action – Pause/Weiter, Stopp, Wechseln. The
 * surface takes the project's colour as a light tint; the name says which project it is. `children` (the day line)
 * close the stage.
 */
export function RunningCard({
  session,
  job,
  jobs = [],
  children,
}: {
  session: Stored<Session>;
  job?: Stored<Job>;
  /** The projects to switch to (the running one is left out). */
  jobs?: readonly Stored<Job>[];
  children?: ReactNode;
}) {
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)');
  const paused = Boolean(session.pausedAt);
  // Seconds tick while it runs; with reduced motion (or paused) the minutes are enough.
  const nowMs = useNow(reduced ? 30_000 : 1000, !paused);
  const [switching, setSwitching] = useState(false);
  const listId = useId();
  const name = job?.name ?? session.note ?? tTimetrack.noJob;
  const others = jobs.filter((j) => j.id !== session.jobId);

  function stop() {
    const minutes = sessionMinutes(session, now());
    void stopSession(session).then(() =>
      useUiStore.getState().toast(tTimetrack.stoppedToast(minutes)),
    );
  }
  function switchTo(next: Stored<Job>) {
    setSwitching(false);
    void startSession(next.id).then(() =>
      useUiStore.getState().toast(tTimetrack.startedToast(next.name)),
    );
  }

  return (
    <section
      className={`${styles.stage} ${styles.hero}`}
      style={job ? ({ '--module-color': categoryColor(job.tone) } as CSSProperties) : undefined}
      aria-label={tTimetrack.running}
      data-testid="running-card"
      data-paused={paused ? '' : undefined}
    >
      <div className={styles.heroHead}>
        <LeadPlate icon={paused ? 'pause' : 'timer'} />
        <div className={styles.heroText}>
          <p className={styles.runningName}>{name}</p>
          <p className={styles.meta}>
            {paused ? `${tTimetrack.paused} · ` : ''}
            {tTimetrack.since(session.startTime)}
          </p>
        </div>
      </div>
      <p className={styles.heroTime} data-testid="running-time">
        {stopwatch(runningSeconds(session, nowMs), !reduced)}
      </p>
      <div className={styles.heroControls}>
        {paused ? (
          <IconButton
            variant="secondary"
            label={tTimetrack.resume}
            onClick={() => void changeWithUndo(() => resumeSession(session))}
          >
            <Icon name="play" size={20} />
          </IconButton>
        ) : (
          <IconButton
            variant="secondary"
            label={tTimetrack.pause}
            onClick={() => void changeWithUndo(() => pauseSession(session))}
          >
            <Icon name="pause" size={20} />
          </IconButton>
        )}
        <Button variant="primary" onClick={stop}>
          <Icon name="close" size={18} />
          {tTimetrack.stop}
        </Button>
        {others.length > 0 ? (
          <IconButton
            variant="secondary"
            label={tTimetrack.hero.switch}
            aria-expanded={switching}
            aria-controls={listId}
            onClick={() => setSwitching((v) => !v)}
          >
            <Icon name="swap" size={20} />
          </IconButton>
        ) : null}
      </div>
      {switching ? (
        <ul id={listId} className={styles.switchList} aria-label={tTimetrack.hero.switchList}>
          {others.map((j) => (
            <li key={j.id}>
              <button
                type="button"
                className={styles.switchTo}
                style={{ '--module-color': categoryColor(j.tone) } as CSSProperties}
                aria-label={tTimetrack.hero.switchTo(j.name)}
                onClick={() => switchTo(j)}
              >
                <LeadPlate name={j.name} />
                <span>{j.name}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {children}
    </section>
  );
}

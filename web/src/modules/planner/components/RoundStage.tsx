import { useEffect, useRef } from 'react';
import type { PlannableEntry } from '@/core/modules/contributions';
import { onFocusEnd } from '@/core/focus/music';
import {
  clock,
  extend,
  isOver,
  isRunning,
  pause,
  progress,
  resume,
  timeLeft,
  type FocusSession,
} from '@/core/focus/session';
import { clearFocusSession, getFocusSession, saveFocusSession } from '@/core/focus/state';
import { useNow } from '@/core/focus/useNow';
import { now } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { Button } from '@/ui';
import { markDone } from '../actions';
import { beginPlanFocus, planFocusMinutes } from '../focus';
import { workedMinutes } from '../measure';
import styles from '../routes/planner.module.css';

/**
 * The focus round in the day room (planner day room, package 1b; hand-off 01b, planner-day-look LOOK §1 „Round at the
 * hero's place“): in place of the next step's row actions – the time in tabular figures, a thin bar in the planner's
 * hue, „Fertig“ (the one filled button), „Pause“ / „Weiter“, „+5“, „Runde beenden“. What the focus page did, unchanged:
 * „Fertig“ ticks the thing through its source with the measured minutes (`markDone(entry, titles, ran)`), „Runde
 * beenden“ records nothing. Another round already running: the replace-or-keep choice, in place.
 */
export function RoundStage({
  unitId,
  title,
  minutes,
  entry,
  titles,
  session,
  onEnded,
  onCollapse,
  onKeep,
}: {
  unitId: string;
  title: string;
  /** The row's minutes: a full round („Fokus starten“) takes them when the choice replaces another round. */
  minutes: number;
  entry?: PlannableEntry;
  titles: Record<string, string>;
  /** The round of `core/focus` as it is now (`null`: none). */
  session: FocusSession | null;
  /** The round ended (`done`: ticked): the room shows the row again. */
  onEnded: (done: boolean) => void;
  /** „Einklappen“ / Esc: the view goes, the round keeps running. */
  onCollapse: () => void;
  /** „Bei der laufenden bleiben“: the choice goes, the running round shows. */
  onKeep: () => void;
}) {
  const toast = useUiStore((s) => s.toast);
  const mine = session && session.taskId === unitId ? session : null;
  const tick = useNow(1000, Boolean(mine));
  const actions = useRef<HTMLDivElement>(null);
  // On arrival the filled button takes the focus (as the focus page did with `data-autofocus`).
  useEffect(() => {
    actions.current?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
  }, [Boolean(mine)]); // eslint-disable-line react-hooks/exhaustive-deps -- once per round shown or asked

  async function change(fn: (s: FocusSession) => FocusSession) {
    const current = await getFocusSession();
    if (current && current.taskId === unitId) await saveFocusSession(fn(current));
  }
  async function end(done: boolean) {
    if (mine) void onFocusEnd(mine.startedAt);
    // The minutes the round ran, pauses out (package 8): recorded with „Fertig“ only, never with „Runde beenden“.
    const ran = mine ? workedMinutes(mine, now()) : undefined;
    await clearFocusSession();
    // A thing its source does not tick off from the plan (an invoice) just ends the round.
    const ticked = done && !!entry && (await markDone(entry, titles, ran));
    if (!ticked) toast(t.focus.mode.ended);
    onEnded(ticked);
  }

  if (!mine)
    return (
      <div className={styles.round} role="group" aria-label={t.focus.mode.title}>
        {session ? (
          <>
            <p className={styles.roundCaption}>{t.focus.mode.otherRunning(session.title)}</p>
            <p className={styles.roundCaption}>{t.focus.mode.replaceAsk}</p>
          </>
        ) : null}
        <div ref={actions} className={styles.roundActions}>
          {session ? (
            <Button variant="primary" onClick={onKeep}>
              {t.focus.mode.replaceKeep}
            </Button>
          ) : null}
          <Button
            variant={session ? 'secondary' : 'primary'}
            onClick={() => void beginPlanFocus({ unitId, title, minutes }, { replace: true })}
          >
            {t.focus.mode.start(planFocusMinutes(minutes))}
          </Button>
          <Button variant="ghost" onClick={onCollapse}>
            {t.actions.cancel}
          </Button>
        </div>
      </div>
    );

  const over = isOver(mine, tick);
  const share = Math.round(progress(mine, tick) * 100);
  return (
    <div className={styles.round} role="group" aria-label={t.focus.mode.title}>
      <p className={styles.roundClock} role="timer" aria-label={t.focus.mode.title}>
        <span>{over ? '00:00' : clock(timeLeft(mine, tick))}</span>
        {!isRunning(mine) ? (
          <span className={styles.roundCaption}>{` · ${t.focus.mode.paused}`}</span>
        ) : null}
      </p>
      <div
        className={styles.roundBar}
        role="progressbar"
        aria-label={t.focus.mode.title}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={share}
      >
        <i style={{ transform: `scaleX(${share / 100})` }} />
      </div>
      {over ? (
        <p className={styles.roundCaption} role="status">
          {t.focus.mode.timeUpAsk}
        </p>
      ) : (
        <p className={styles.roundCaption}>
          {t.focus.mode.ofMin(Math.round(mine.durationMs / 60_000))}
        </p>
      )}
      <div ref={actions} className={styles.roundActions}>
        <Button variant="primary" onClick={() => void end(true)}>
          {t.focus.mode.done}
        </Button>
        {!over ? (
          <Button
            onClick={() =>
              void change((cur) => (isRunning(cur) ? pause(cur, now()) : resume(cur, now())))
            }
          >
            {isRunning(mine) ? t.focus.mode.pause : t.focus.mode.resume}
          </Button>
        ) : null}
        <Button
          aria-label={t.focus.mode.plusFive}
          onClick={() => void change((cur) => extend(cur, 5, now()))}
        >
          {t.focus.mode.plusFive}
        </Button>
        <Button variant="ghost" onClick={() => void end(false)}>
          {t.focus.mode.endRound}
        </Button>
      </div>
    </div>
  );
}

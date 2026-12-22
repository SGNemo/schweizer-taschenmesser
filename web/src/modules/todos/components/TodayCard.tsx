import { t } from '@/strings';
import { tFocus } from '@/strings.focus';
import { useState } from 'react';
import { Button, RowMenu } from '@/ui';
import { Ring } from '@/ui/widgets';
import { useUiStore } from '@/stores/ui';
import { HeroFigure, HeroSlot } from '@/ui/identity';
import { usePageWidthAtLeast } from '@/ui/pageWidth';
import { focusMinutesFor } from '../focus';
import { pickNext, type PickTask } from '../next';
import { isToday } from '../views';
import { toDateString } from '@/core/time/now';
import type { Task } from '../schema';
import styles from '../routes/todos.module.css';
import { tTodos } from '@/strings.todos';

type CardTask = PickTask & Pick<Task, 'title' | 'startDate'> & { id: string };

/**
 * What is on today (top-level tasks `isToday` counts – the same rule as the list's section „Heute“ and „Jetzt wichtig“,
 * QA 7 Ü6/T3, since QA 8 H1 overdue ones included) and their summed estimate: the head's figure and its line. `pool`
 * is the same list, where „Als Nächstes“ picks from.
 */
export function todayFigure(
  tasks: readonly CardTask[],
  day: string,
  planner = false,
): { today: CardTask[]; minutes: number; pool: CardTask[] } {
  const today = tasks.filter((x) => !x.parentId && isToday(x, day, planner));
  return { today, minutes: today.reduce((sum, x) => sum + (x.estimateMin ?? 0), 0), pool: today };
}

/**
 * T1: what lay on today and how much of it is ticked off – the stage's ring. `done` counts top-level tasks completed
 * today, `total` those plus what is still open today (`isToday`), so a task ticked off stays in the count instead of
 * shrinking it; a day with nothing on it has no ring.
 */
export function todayProgress(
  tasks: readonly (CardTask & Pick<Task, 'done' | 'completedAt'>)[],
  day: string,
  planner = false,
): { done: number; total: number } {
  const open = todayFigure(tasks, day, planner).today.length;
  const done = tasks.filter(
    (x) =>
      !x.parentId &&
      x.done &&
      x.completedAt !== undefined &&
      toDateString(new Date(x.completedAt)) === day,
  ).length;
  return { done, total: done + open };
}

/**
 * The first row of the ToDos page: the one task that suggests itself (one line, shortened) with "Anfangen" and
 * "Später"; both buttons name the task. On a narrow page (phone, QA 7 HD5) it is one line with "Anfangen" and the
 * row's ⋯, which holds "Später". The count of today ("11 heute", with the summed estimate as its context line)
 * is the head's figure, so it stands once. Static, no state colour; an empty day is a calm sentence instead of a zero.
 * While the tasks load the row keeps its height (the phone's "⋯" menu lies beside it).
 */
export function TodayCard({
  tasks: loaded,
  day,
  focusMinutes = 25,
  onStart,
  onLater,
  onOpen,
  onDone,
  planner = false,
  quiet = false,
}: {
  /** `undefined` while the tasks are read. */
  tasks: readonly CardTask[] | undefined;
  day: string;
  /** Default length of a focus round (the task's own estimate wins). */
  focusMinutes?: number;
  /** "Anfangen" / "Später" for the suggested task; the page owns navigation and the repo. */
  onStart?: (task: CardTask) => void;
  onLater?: (task: CardTask) => void;
  /** T6: the row's ⋯ – the task's dialog and its tick, as every other row has them. The phone has no second ⋯. */
  onOpen?: (task: CardTask) => void;
  onDone?: (task: CardTask) => void;
  /** The planner module is on: it counts what the plan counts (a later plan day wins over an older due date, N02). */
  planner?: boolean;
  /** The view below is empty and says so itself: without a next task the row keeps only its room, no sentence. */
  quiet?: boolean;
}) {
  // C22/F15: a narrow page (phone) keeps the task title on one line and both buttons; the label and the estimate
  // step back. The page container decides, not the window.
  const narrow = usePageWidthAtLeast(40) === false;
  const [menuOpen, setMenuOpen] = useState(false);
  // T6: 32 px row buttons are for a mouse; the phone gets the full touch height.
  const size = narrow ? undefined : 'sm';
  const tasks = loaded ?? [];
  const tidy = useUiStore((s) => s.pictures === 'tidy');
  const { today, minutes, pool } = todayFigure(tasks, day, planner);
  const progress = todayProgress(tasks, day, planner);
  const next = pickNext(pool, day, [], planner);
  const detail = next
    ? next.estimateMin
      ? tFocus.next.about(next.estimateMin)
      : undefined
    : today.length === 0
      ? // A07 (round 5): "erledigt" only when something was really done today.
        tasks.some(
          (x) =>
            x.done && x.completedAt !== undefined && toDateString(new Date(x.completedAt)) === day,
        )
        ? tTodos.todayCard.done
        : tTodos.todayCard.nothing
      : undefined;
  const startLabel = next
    ? tFocus.next.startMin(focusMinutesFor(next, focusMinutes))
    : tFocus.next.start;

  return (
    <>
      {/* The standard head draws no label: the context line names the number ("heute · etwa 45 Min"). An empty
          day shows no zero: the row's sentence says it. */}
      {loaded && today.length > 0 ? (
        <HeroSlot area="figure">
          <HeroFigure
            value={String(today.length)}
            detail={tTodos.todayCard.detail(minutes)}
            testId="today-count"
          />
        </HeroSlot>
      ) : null}
      <div
        className={styles.todayCard}
        data-testid="today-card"
        data-quiet={loaded && !next && quiet ? 'true' : undefined}
        data-narrow={narrow ? 'true' : undefined}
        data-ring={loaded && progress.total > 0 ? 'true' : undefined}
      >
        {/* T1 (P1): the stage – today's ring, e.g. 2 of 5. A picture that carries a count; „Aufgeräumt“ writes it. */}
        {loaded && progress.total > 0 ? (
          tidy ? (
            <span className={styles.todayRingText} data-testid="today-ring">
              {/* the phone's one line has no room for the sentence: the count is seen, the sentence is heard */}
              {narrow ? (
                <>
                  <span aria-hidden="true">{`${progress.done}/${progress.total}`}</span>
                  <span className="sr-only">
                    {tTodos.todayCard.ring(progress.done, progress.total)}
                  </span>
                </>
              ) : (
                tTodos.todayCard.ring(progress.done, progress.total)
              )}
            </span>
          ) : (
            <span className={styles.todayRing} data-testid="today-ring">
              <Ring
                percent={(progress.done / progress.total) * 100}
                size="sm"
                label={tTodos.todayCard.ring(progress.done, progress.total)}
              >
                {`${progress.done}/${progress.total}`}
              </Ring>
            </span>
          )
        ) : null}
        <div className={styles.nextTask}>
          {!loaded ? (
            <span aria-hidden="true">{'\u00a0'}</span>
          ) : next ? (
            <>
              <span className="sr-only">{tTodos.todayCard.next(next.title)}</span>
              <span className={styles.nextLabel} aria-hidden="true">
                {tTodos.todayCard.next('').trim()}
              </span>
              {narrow && onOpen ? (
                // The phone's line has one "⋯", the page's: the title itself opens the task (its dialog has the rest).
                <button
                  type="button"
                  className={styles.nextOpen}
                  aria-label={tTodos.todayCard.named(t.actions.edit, next.title)}
                  onClick={() => onOpen(next)}
                >
                  <strong className={styles.nextTitle}>{next.title}</strong>
                </button>
              ) : (
                <strong className={styles.nextTitle} aria-hidden="true" title={next.title}>
                  {next.title}
                </strong>
              )}
              {detail && !narrow ? <span className={styles.nextDetail}>{detail}</span> : null}
            </>
          ) : quiet ? (
            <span aria-hidden="true">{'\u00a0'}</span>
          ) : (
            <span className={styles.nextTitle}>{detail}</span>
          )}
        </div>
        {next && onStart ? (
          <div className={styles.nextActions}>
            {/* Not filled: the page's one filled action is "Aufgabe eintragen" in the head (rule 4). */}
            <Button
              size={size}
              onClick={() => onStart(next)}
              aria-label={tTodos.todayCard.named(
                narrow ? tFocus.next.start : startLabel,
                next.title,
              )}
            >
              {narrow ? tFocus.next.start : startLabel}
            </Button>
            {/* QA 7 HD5: the phone keeps one line – „Später“ is the list row's swipe and the first entry of its ⋯. */}
            {onLater && !narrow ? (
              <Button
                variant="ghost"
                size={size}
                onClick={() => onLater(next)}
                aria-label={tTodos.todayCard.named(tFocus.next.later, next.title)}
              >
                {tFocus.next.later}
              </Button>
            ) : null}
            {!narrow && (onOpen || onDone) ? (
              <RowMenu
                label={tTodos.todayCard.menu(next.title)}
                open={menuOpen}
                onOpenChange={setMenuOpen}
                items={[
                  ...(onOpen
                    ? [{ id: 'open', label: t.actions.edit, onSelect: () => onOpen(next) }]
                    : []),
                  ...(onDone
                    ? [
                        {
                          id: 'done',
                          label: tTodos.todayCard.markDone,
                          onSelect: () => onDone(next),
                        },
                      ]
                    : []),
                ]}
              />
            ) : null}
          </div>
        ) : null}
        {loaded ? <span className="sr-only">{tTodos.todayCard.count(today.length)}</span> : null}
      </div>
    </>
  );
}

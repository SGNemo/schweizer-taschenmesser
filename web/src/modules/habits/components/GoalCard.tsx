import { useEffect, useRef, useState } from 'react';
import type { Stored } from '@/core/db/types';
import { formatList } from '@/core/i18n/format';
import { weekdayShort } from '@/core/recurrence/describe';
import { addDaysStr, isoWeekday, startOfWeekStr } from '@/core/time/dates';
import { changeWithUndo, undoableWithToast } from '@/core/undo/withToast';
import { undoable } from '@/core/undo';
import { t } from '@/strings';
import { useUiStore } from '@/stores/ui';
import { DayDots, MetaChips, Ring, RowMenu, type DotState, type RowMenuItem } from '@/ui';
import { markAct } from '@/ui/scene/act';
import { dailyTarget, dayProgress, dayState, type DayState } from '../logic';
import { archiveGoal, bump, setEntry } from '../repo';
import type { Entry, Goal } from '../schema';
import styles from '../habits.module.css';
import { tHabits } from '@/strings.habits';

type StoredGoal = Stored<Goal>;

/**
 * A day of a habit as a day dot (G1): done, part and open as they are; a rest day and a day the habit does not ask
 * for are both the dash (a pause, never a miss). A day after `today` is still open.
 */
export function dotOf(state: DayState): DotState {
  if (state === 'partial') return 'part';
  if (state === 'off') return 'rest';
  return state;
}

/** The seven days of the week that holds `date` (first day per `weekStart`) with their dots and short names. */
export function weekDots(
  goal: Pick<Goal, 'kind' | 'target' | 'period' | 'weekdays' | 'weeklyTimes'>,
  map: ReadonlyMap<string, Entry>,
  date: string,
  today: string,
  weekStart: 1 | 7,
): { dates: string[]; days: DotState[]; marks: string[] } {
  const first = startOfWeekStr(date, weekStart);
  const dates = Array.from({ length: 7 }, (_, i) => addDaysStr(first, i));
  return {
    dates,
    days: dates.map((d) => (d > today ? 'open' : dotOf(dayState(goal, map.get(d), d)))),
    marks: dates.map((d) => weekdayShort(isoWeekday(d))),
  };
}

/** The habit's rhythm in words: „Täglich“, „Mo, Mi, Fr“ or „3 × pro Woche“. */
export function rhythmOf(goal: Pick<Goal, 'period' | 'weekdays' | 'weeklyTimes'>): string {
  if (goal.period === 'week') return tHabits.today.perWeek(goal.weeklyTimes ?? 3);
  const days = goal.weekdays ?? [];
  if (days.length === 0 || days.length === 7) return tHabits.today.daily;
  return formatList([...days].sort((a, b) => a - b).map(weekdayShort));
}

/**
 * One habit today as a tile (CONCEPT ui-ideas-2026-12 §2 "Gewohnheiten", package G1): the ring is the button (a
 * number counts +1, a tick toggles done), the name, the rhythm as a chip with the day's state, and the seven day dots
 * of this week. A tap shows a toast with "Rückgängig"; "−1", "Pausentag", "Bearbeiten" and "Archivieren" stay in "⋯".
 * Under "Bilder: Aufgeräumt" the ring loses its arc (the count stays) and the dots become their sentence.
 */
export function GoalCard({
  goal,
  entry,
  map,
  day,
  weekStart,
  onEdit,
  current = false,
  onPick,
}: {
  goal: StoredGoal;
  entry: Entry | undefined;
  map: ReadonlyMap<string, Entry>;
  day: string;
  weekStart: 1 | 7;
  onEdit: () => void;
  /** Master–detail (wide page): this goal is the one shown in the panel, and the way to show it there. */
  current?: boolean;
  onPick?: () => void;
}) {
  const tidy = useUiStore((s) => s.pictures === 'tidy');
  const [popped, setPopped] = useState(false);
  const [menu, setMenu] = useState(false);
  const popTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // The pop animation ends on a timer; a card that goes away before it fires must not set state afterwards.
  useEffect(() => () => clearTimeout(popTimer.current), []);
  const count = entry?.count ?? 0;
  const target = dailyTarget(goal);
  const rest = Boolean(entry?.skipped) && count === 0;
  const percent = Math.round(dayProgress(goal, entry) * 100);
  const isCount = goal.kind === 'count';
  const done = count >= 1;

  const pop = () => {
    setPopped(true);
    clearTimeout(popTimer.current);
    popTimer.current = setTimeout(() => setPopped(false), 250);
  };
  const silent = (label: string, fn: () => Promise<void>) => void undoable(label, fn);

  const tap = () => {
    if (isCount) {
      pop();
      markAct('habits');
      void undoableWithToast(
        goal.name,
        tHabits.today.counted(goal.name, count + 1, target, goal.unit),
        () => bump(goal.id, day, 1),
      );
      return;
    }
    if (!done) {
      pop();
      markAct('habits');
    }
    void undoableWithToast(
      goal.name,
      done ? tHabits.today.openAgain(goal.name) : tHabits.today.doneFor(goal.name),
      () =>
        setEntry(goal.id, day, { count: done ? 0 : 1, skipped: undefined }).then(() => undefined),
    );
  };

  const items: RowMenuItem[] = [
    { id: 'edit', label: t.actions.edit, onSelect: onEdit },
    rest
      ? {
          id: 'rest-off',
          label: tHabits.today.restOff,
          onSelect: () =>
            silent(goal.name, () =>
              setEntry(goal.id, day, { skipped: undefined }).then(() => undefined),
            ),
        }
      : {
          id: 'rest',
          label: tHabits.today.rest,
          onSelect: () =>
            silent(goal.name, () =>
              setEntry(goal.id, day, { count: 0, skipped: true }).then(() => undefined),
            ),
        },
    ...(isCount && count > 0
      ? [
          {
            id: 'minus',
            label: tHabits.today.minusFor(goal.name),
            onSelect: () => silent(goal.name, () => bump(goal.id, day, -1)),
          },
        ]
      : []),
    {
      id: 'archive',
      label: tHabits.archive.archiveAction,
      onSelect: () =>
        void changeWithUndo(() => archiveGoal(goal.id, true), tHabits.archive.archived),
    },
  ];

  const state = rest
    ? tHabits.today.restOn
    : isCount
      ? tHabits.today.progress(count, target, goal.unit)
      : done
        ? tHabits.today.done
        : '';
  const week = weekDots(goal, map, day, day, weekStart);
  const face = isCount ? count : done ? '✓' : '';

  return (
    <li
      className={`${styles.card} ${rest ? styles.cardRest : ''} ${current ? styles.cardCurrent : ''}`}
      data-testid="habit-card"
    >
      <button
        type="button"
        className={`${styles.ringButton} ${popped ? styles.pop : ''}`}
        aria-label={
          isCount
            ? tHabits.today.plusNow(goal.name, count, target, goal.unit)
            : `${goal.name}: ${tHabits.today.markDone}`
        }
        aria-pressed={isCount ? undefined : done}
        data-row-tick
        onClick={tap}
      >
        {tidy ? (
          // "Aufgeräumt": no arc; the count (or the tick) stays, the state chip says the rest in words.
          <span className={styles.ringPlain} aria-hidden="true">
            {face}
          </span>
        ) : (
          <span className={styles.ringHue} aria-hidden="true">
            <Ring percent={percent} size="md" label={goal.name}>
              {face}
            </Ring>
          </span>
        )}
      </button>
      {onPick ? (
        // Wide page: the name is the tile's button, it shows the goal's history in the panel.
        <button
          type="button"
          className={`${styles.name} ${styles.pick}`}
          data-row
          aria-current={current ? 'true' : undefined}
          onClick={onPick}
        >
          {goal.name}
        </button>
      ) : (
        <p className={styles.name}>{goal.name}</p>
      )}
      <span className={styles.menu}>
        <RowMenu label={goal.name} open={menu} onOpenChange={setMenu} items={items} />
      </span>
      <span className={styles.meta}>
        <MetaChips items={[{ icon: 'repeat', label: rhythmOf(goal) }]} state={state || undefined} />
      </span>
      <span className={styles.dots}>
        <DayDots days={week.days} marks={week.marks} />
      </span>
    </li>
  );
}

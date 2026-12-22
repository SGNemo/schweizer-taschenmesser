import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { Stored } from '@/core/db/types';
import { weekdayShort } from '@/core/recurrence/describe';
import { formatDay, today as todayStr, addDaysStr } from '@/core/time/dates';
import { useFocusSettings } from '@/core/settings/focus';
import {
  byDate,
  daysTracked,
  heatmap,
  HISTORY_AFTER_DAYS,
  longestRun,
  perWeekday,
  rate,
  trackedSince,
} from '../logic';
import type { Entry, Goal } from '../schema';
import { DayDots, Icon, IconButton, LeadPlate, Chip, Chips } from '@/ui';
import { weekDots } from './GoalCard';
import styles from '../habits.module.css';
import { tHabits } from '@/strings.habits';

const STATES = ['done', 'partial', 'open', 'rest'] as const;

/**
 * The "Verlauf" tab: the week of all habits first (G1), then the goal picker with the picked goal's year below it.
 */
export function History({
  goals,
  entries,
  weekStart,
}: {
  goals: Stored<Goal>[];
  entries: Stored<Entry>[];
  weekStart: 1 | 7;
}) {
  const [pick, setPick] = useState<string | undefined>(undefined);
  const goal = goals.find((g) => g.id === pick) ?? goals[0];
  if (!goal) return null;
  return (
    <div>
      <WeekMatrix goals={goals} entries={entries} weekStart={weekStart} />
      <h2 className={`${styles.sectionTitle} ${styles.singleTitle}`}>{tHabits.history.single}</h2>
      <Chips label={tHabits.history.pick}>
        {goals.map((g) => (
          <Chip
            key={g.id}
            label={g.name}
            selected={g.id === goal.id}
            onClick={() => setPick(g.id)}
          />
        ))}
      </Chips>
      <GoalHistory goal={goal} entries={entries} weekStart={weekStart} />
    </div>
  );
}

/**
 * The week matrix (G1): one row per habit with its seven day dots, the days as columns; ‹ › page back through
 * the weeks (never past this week). The row names the habit, its dots say the week; under "Bilder: Aufgeräumt" they
 * become their sentence.
 */
export function WeekMatrix({
  goals,
  entries,
  weekStart,
}: {
  goals: Stored<Goal>[];
  entries: Stored<Entry>[];
  weekStart: 1 | 7;
}) {
  const [back, setBack] = useState(0);
  const titleId = useId();
  const day = todayStr();
  const anchor = addDaysStr(day, -7 * back);
  const maps = useMemo(() => {
    const all = new Map<string, Map<string, Entry>>();
    for (const g of goals) all.set(g.id, byDate(entries, g.id));
    return all;
  }, [goals, entries]);
  const rows = goals.map((g) => ({
    goal: g,
    week: weekDots(g, maps.get(g.id) ?? new Map(), anchor, day, weekStart),
  }));
  const dates = rows[0]?.week.dates ?? [];
  const label =
    back === 0
      ? tHabits.history.thisWeek
      : tHabits.history.range(
          formatDay(dates[0] ?? anchor, 'd. MMM'),
          formatDay(dates[6] ?? anchor, 'd. MMM'),
        );
  return (
    <section className={styles.weekSection} aria-labelledby={titleId}>
      <div className={styles.weekHead}>
        <h2 id={titleId} className={styles.sectionTitle}>
          {tHabits.history.week}
        </h2>
        <span className={styles.weekPager}>
          <IconButton label={tHabits.history.prevWeek} onClick={() => setBack(back + 1)}>
            <Icon name="chevronLeft" size={20} />
          </IconButton>
          <span className={styles.weekLabel} aria-live="polite" data-testid="habit-week-label">
            {label}
          </span>
          <IconButton
            label={tHabits.history.nextWeek}
            onClick={() => setBack(Math.max(0, back - 1))}
            disabled={back === 0}
          >
            <Icon name="chevronRight" size={20} />
          </IconButton>
        </span>
      </div>
      <ul className={styles.matrix} data-testid="habit-week">
        {rows.map(({ goal, week }) => (
          <li key={goal.id} className={styles.matrixRow}>
            <LeadPlate name={goal.name} />
            <span className={styles.matrixName}>{goal.name}</span>
            <DayDots days={week.days} marks={week.marks} />
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * The year grid and a few calm numbers for one goal: a cell per day (colour **and** a hatch for
 * rest days, a text per cell), the last 30 days as "x of y planned days", the share per weekday.
 * Rest days never count against the numbers; the longest run only shows when the streak setting is on.
 * Used by the "Verlauf" tab and by the detail panel of the wide page.
 */
export function GoalHistory({
  goal,
  entries,
  weekStart,
  compact = false,
}: {
  goal: Stored<Goal>;
  entries: Stored<Entry>[];
  weekStart: 1 | 7;
  /** The detail panel: the last 30 days and the weekdays only; the year grid stays on the "Verlauf" tab. */
  compact?: boolean;
}) {
  const [focus] = useFocusSettings();
  const heatRef = useRef<HTMLDivElement>(null);
  const day = todayStr();
  const map = useMemo(() => byDate(entries, goal.id), [entries, goal]);
  const goalId = goal.id;
  // The newest week is on the right: start there, older weeks are a swipe away.
  useEffect(() => {
    const el = heatRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, [goalId]);
  const grid = heatmap(goal, map, day, 53, weekStart);
  // Days before the goal existed are no misses: every number starts on its first day.
  const since = trackedSince(goal.createdAt, map);
  const from = (back: number): string => {
    const d = addDaysStr(day, -back);
    return d < since ? since : d;
  };
  const last30 = rate(goal, map, from(29), day, weekStart);
  const per = perWeekday(goal, map, from(180), day);
  const run = longestRun(goal, map, from(365), day);
  // In the detail panel the goal's name is the h2; the sections lie one level below it.
  // On the page each block is a tone step; in the panel they already lie on its surface.
  const card = compact ? styles.section : `${styles.section} ${styles.historyCard}`;
  const Heading = compact ? 'h3' : 'h2';
  // The first week shows no numbers: they would only count the days before the habit existed.
  const young = daysTracked(goal.createdAt, map, day) < HISTORY_AFTER_DAYS;
  return (
    <>
      {compact ? null : (
        <section className={card} aria-label={tHabits.history.grid}>
          <h2 className={styles.sectionTitle}>{tHabits.history.grid}</h2>
          <div ref={heatRef} className={styles.heat} role="img" aria-label={tHabits.history.grid}>
            {grid.flat().map((c) => (
              <span
                key={c.date}
                className={styles.cell}
                data-state={c.date > day ? 'off' : c.state}
                title={tHabits.history.cell(
                  formatDay(c.date, 'EEE, d. MMM yyyy'),
                  tHabits.history.legend[c.state],
                  c.count,
                )}
              />
            ))}
          </div>
          <ul className={styles.legend}>
            {STATES.map((s) => (
              <li key={s}>
                <span className={styles.cell} data-state={s} aria-hidden="true" />
                {tHabits.history.legend[s]}
              </li>
            ))}
          </ul>
        </section>
      )}

      {young ? (
        <p className={styles.muted} data-testid="habit-young">
          {tHabits.history.afterWeek}
        </p>
      ) : null}

      {young ? null : (
        <section className={card}>
          <Heading className={styles.sectionTitle}>{tHabits.history.last30}</Heading>
          <p data-testid="habit-rate">
            {last30
              ? goal.period === 'week'
                ? tHabits.history.ofWeeks(last30.done, last30.of)
                : tHabits.history.ofDays(last30.done, last30.of)
              : tHabits.history.noData}
          </p>
          {focus.streaks && run > 0 ? <p>{tHabits.history.best(run)}</p> : null}
        </section>
      )}

      {goal.period === 'day' && !young ? (
        <section className={card}>
          <Heading className={styles.sectionTitle}>{tHabits.history.perWeekday}</Heading>
          <ul className={styles.weekdays}>
            {per.map((share, i) => (
              <li key={i} className={styles.weekdayRow}>
                <span>{weekdayShort(i + 1)}</span>
                <span className={styles.bar} aria-hidden="true">
                  <span
                    // Beside today's list the bars are quiet: seven bars in the module colour would be a second eye-catcher.
                    className={compact ? `${styles.barFill} ${styles.barCalm}` : styles.barFill}
                    style={{ width: `${Math.round((share ?? 0) * 100)}%`, display: 'block' }}
                  />
                </span>
                <span>{share === null ? '–' : `${Math.round(share * 100)} %`}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

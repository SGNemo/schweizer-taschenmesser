import { formatMinutes } from '@/core/i18n/format';
import { formatDay } from '@/core/time/dates';
import { useUiStore } from '@/stores/ui';
import type { StripDay } from '../routes/stage';
import { ExercisePicto } from './ExercisePicto';
import styles from '../fitness.module.css';
import { tFitness } from '@/strings.fitness';

/** The figure under a plate: the minutes trained, the plan's time, or the rest dash. */
function figureOf(d: StripDay, tidy: boolean): string {
  if (d.state === 'done')
    return d.minutes
      ? formatMinutes(d.minutes, { compact: true })
      : tFitness.week.sessions(d.count, '');
  if (d.state === 'planned') {
    // The dashed plate says „planned“; without it the word does.
    const time = d.plan?.time ?? '';
    return tidy || !time ? [time, tFitness.stage.planned].filter(Boolean).join(' ') : time;
  }
  // The plate draws the rest dash; in words („Aufgeräumt“) the dash is the figure.
  return tidy ? tFitness.stage.rest : '';
}

/** The day in words for a screen reader: „Dienstag, 29. Sep.: 1 Einheit · 1 Std 3 Min“. */
function dayName(d: StripDay): string {
  const state =
    d.state === 'done'
      ? tFitness.week.sessions(d.count, d.minutes ? formatMinutes(d.minutes) : '')
      : d.state === 'planned'
        ? tFitness.stage.dayPlanned(d.plan?.title ?? '', d.plan?.time ?? '')
        : tFitness.stage.dayRest;
  return tFitness.stage.day(formatDay(d.date, 'EEEE, d. MMM'), state);
}

/** The sentence the whole week stands for („Diese Woche trainiert: Montag; geplant: Mittwoch, Freitag“). */
export function weekSentence(days: readonly StripDay[], range?: string): string {
  const list = (state: StripDay['state']) =>
    days
      .filter((d) => d.state === state)
      .map((d) => formatDay(d.date, 'EEEE'))
      .join(', ');
  return range
    ? tFitness.plates.past(range, list('done'), list('planned'))
    : tFitness.plates.label(list('done'), list('planned'));
}

/**
 * The week as seven weight plates (CONCEPT ui-ideas-2026-12 F2, P1/P2/P6), Monday to Sunday (or the user's week
 * start). A day with training is a full plate in the module's hue with the session's pictogram, a planned day a
 * dashed plate with the plan's pictogram, any other day a faint plate with the rest dash – a pause, never a miss
 * (no count that grows, no streak, no colour for „missed“). Under each plate the day's figure: the minutes, the
 * plan's time or „–“.
 *
 * With `onSelect` (the stage on „Training“) every plate is a toggle that filters the list to its day; without it
 * (the tab „Woche“) the strip is one picture with the week's sentence as its name. "Bilder: Aufgeräumt" draws no
 * plates: the day names and their figures stay, in words.
 */
export function WeekPlates({
  days,
  day,
  selected,
  onSelect,
  label,
  testId = 'fitness-plates',
}: {
  days: readonly StripDay[];
  /** Today: its name is set in bold. */
  day: string;
  selected?: string;
  onSelect?: (date: string | undefined) => void;
  /** The strip's name: the week's sentence (a picture) or the group's name (toggles). */
  label: string;
  testId?: string;
}) {
  const tidy = useUiStore((s) => s.pictures === 'tidy');
  const plate = (d: StripDay) => (
    <>
      <span className={styles.plateDay}>{formatDay(d.date, 'EEEEEE')}</span>
      {tidy ? null : (
        <span className={styles.plateDisc} data-state={d.state}>
          {/* The plate is drawn, not framed (a frame is no surface language here). */}
          <svg
            className={styles.plateRing}
            viewBox="0 0 48 48"
            aria-hidden="true"
            focusable="false"
          >
            <circle cx="24" cy="24" r="23" />
            {/* The rest dash, a line of the drawing (never a coloured surface, also in "Ruhig"). */}
            {d.pattern ? null : <path className={styles.plateDash} d="M19 24h10" />}
          </svg>
          {d.pattern ? <ExercisePicto pattern={d.pattern} size={26} /> : null}
        </span>
      )}
      <span className={styles.plateFigure}>{figureOf(d, tidy)}</span>
    </>
  );
  return onSelect ? (
    <div
      className={styles.plates}
      role="group"
      aria-label={label}
      data-testid={testId}
      data-tidy={tidy || undefined}
    >
      {days.map((d) => (
        <button
          key={d.date}
          type="button"
          className={styles.plate}
          data-state={d.state}
          data-today={d.date === day || undefined}
          aria-pressed={selected === d.date}
          aria-current={d.date === day ? 'date' : undefined}
          onClick={() => onSelect(selected === d.date ? undefined : d.date)}
        >
          {/* The name is the day in words; the short visible marks stay out of it (no aria-label, so
              the visible text never contradicts the name: axe label-content-name-mismatch). */}
          <span className="sr-only">{dayName(d)}</span>
          <span className={styles.plateFace} aria-hidden="true">
            {plate(d)}
          </span>
        </button>
      ))}
    </div>
  ) : (
    <div
      className={styles.plates}
      role="img"
      aria-label={label}
      data-testid={testId}
      data-tidy={tidy || undefined}
    >
      {days.map((d) => (
        <span
          key={d.date}
          className={styles.plate}
          data-state={d.state}
          data-today={d.date === day || undefined}
          aria-hidden="true"
        >
          {plate(d)}
        </span>
      ))}
    </div>
  );
}

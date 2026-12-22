import type { ReactNode } from 'react';
import { formatMinutes, formatNumber } from '@/core/i18n/format';
import { t } from '@/strings';
import { useUiStore } from '@/stores/ui';
import { Icon, StepDots, type DotState, type IconName, SectionTitle } from '@/ui';
import { patternOf, type Pattern } from '../catalog';
import { ExercisePicto } from '../components/ExercisePicto';
import { kcalLine, kcalText } from '../data';
import { sessionMinutes } from '../logic';
import type { Exercise, Session } from '../schema';
import { ringArcs, sessionVolume, type Daypart } from './stage';
import styles from './FitnessPage.module.css';
import { tFitness } from '@/strings.fitness';

const useTidy = () => useUiStore((s) => s.pictures === 'tidy');

/** The exercises as pictogram chips (P4): at most `max`, the rest counted. "Aufgeräumt": the names alone. */
export function ExerciseChips({
  exercises,
  max = 4,
}: {
  exercises: readonly Pick<Exercise, 'name'>[];
  max?: number;
}) {
  const tidy = useTidy();
  if (!exercises.length) return null;
  const more = exercises.length - max;
  return (
    <ul className={styles.chips} aria-label={tFitness.card.exercises}>
      {exercises.slice(0, max).map((e, i) => (
        <li key={i} className={styles.chip}>
          {tidy ? null : <ExercisePicto pattern={patternOf(e.name)} size={16} />}
          <span>{e.name}</span>
        </li>
      ))}
      {more > 0 ? (
        <li className={styles.chipMore}>
          <span aria-hidden="true">{tFitness.card.more(more)}</span>
          <span className="sr-only">{tFitness.card.moreLabel(more)}</span>
        </li>
      ) : null}
    </ul>
  );
}

/** Time, exercises and lifted weight of a session (P5): the ones it has, value over word. */
export function SessionFigures({
  session,
}: {
  session: Pick<Session, 'exercises' | 'durationMin'>;
}) {
  const minutes = sessionMinutes(session);
  const volume = sessionVolume(session);
  const c = tFitness.card;
  const figures: [string, string][] = [
    ...(minutes ? [[c.time, formatMinutes(minutes, { compact: true })] as [string, string]] : []),
    ...(session.exercises.length
      ? [[c.exercises, formatNumber(session.exercises.length)] as [string, string]]
      : []),
    ...(volume
      ? [[c.volume, t.fitness.line.weight(formatNumber(volume))] as [string, string]]
      : []),
  ];
  if (!figures.length) return null;
  return (
    <dl className={styles.figures}>
      {figures.map(([label, value]) => (
        <div key={label} className={styles.figure}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * A session as a card (CONCEPT F2, P3–P5): its pictogram large, the name (the whole card opens the form), the day,
 * three figures and the exercises as pictogram chips. A planned one has a dashed plate. `foot` holds the card's one
 * action (a plan whose day has passed: „Erledigt“).
 */
export function SessionCard({
  title,
  when,
  pattern,
  session,
  planned,
  onOpen,
  foot,
}: {
  title: string;
  when: string;
  pattern: Pattern;
  session: Pick<Session, 'exercises' | 'durationMin'>;
  planned?: boolean;
  onOpen: () => void;
  foot?: ReactNode;
}) {
  const tidy = useTidy();
  return (
    <article
      className={styles.card}
      data-state={planned ? 'planned' : 'done'}
      data-tidy={tidy || undefined}
      data-testid="fitness-session-card"
    >
      <div className={styles.cardHead}>
        <span className={styles.cardPlate} aria-hidden="true">
          {planned && !tidy ? (
            <svg className={styles.cardDash} viewBox="0 0 48 48" focusable="false">
              <rect x="1" y="1" width="46" height="46" rx="11" />
            </svg>
          ) : null}
          <ExercisePicto pattern={pattern} size={28} />
        </span>
        <div className={styles.cardTitles}>
          <button type="button" className={styles.cardTitle} onClick={onOpen}>
            {title}
          </button>
          <span className={styles.cardWhen}>{when}</span>
        </div>
      </div>
      <SessionFigures session={session} />
      <ExerciseChips exercises={session.exercises} max={3} />
      {foot ? <div className={styles.cardFoot}>{foot}</div> : null}
    </article>
  );
}

/**
 * „Als Nächstes“ (CONCEPT F2): the running session, today's plan or the next planned session as one card in the
 * module's hue – the pictogram large, the name, when, the figures, the exercises and the one way in („Starten“ /
 * „Weiter“), with „Erledigt“ beside it for a stored plan. A running session shows its exercises as step dots.
 */
export function NextUp({
  kind,
  title,
  when,
  pattern,
  session,
  steps,
  actions,
  testId,
}: {
  kind: 'live' | 'plan' | 'planned';
  title: string;
  when: string;
  pattern: Pattern;
  session: Pick<Session, 'exercises' | 'durationMin'>;
  steps?: readonly DotState[];
  actions?: ReactNode;
  testId: string;
}) {
  const tidy = useTidy();
  return (
    <section
      className={styles.next}
      data-kind={kind}
      data-tidy={tidy || undefined}
      aria-label={tFitness.next.label}
      data-testid={testId}
    >
      <div className={styles.nextTop}>
        <span className={styles.bigPlate} aria-hidden="true">
          <ExercisePicto pattern={pattern} size={36} />
        </span>
        <div className={styles.nextText}>
          <p className={styles.eyebrow}>{when}</p>
          <h2 className={styles.nextTitle}>{title}</h2>
        </div>
      </div>
      {steps?.length ? (
        <p className={styles.eyebrow}>
          <StepDots steps={steps} name={tFitness.next.progress} />
        </p>
      ) : (
        <SessionFigures session={session} />
      )}
      <ExerciseChips exercises={session.exercises} />
      {actions ? <div className={styles.nextFoot}>{actions}</div> : null}
    </section>
  );
}

const PART_ICON: Record<Daypart, IconName> = {
  morning: 'sunrise',
  midday: 'sun',
  afternoon: 'sunset',
  evening: 'moon',
  none: 'clock',
};
export const daypartIcon = (part: Daypart): IconName => PART_ICON[part];

/**
 * „Essen“ (CONCEPT F2): today's kcal as a ring against the goal, one arc per time of day in steps of the module's
 * hue, the sum in its middle, the parts with icon, word and kcal beside it (never colour alone). Past the goal the
 * ring is simply full and the line says „Ziel …“ – no red, no „zu viel“. "Aufgeräumt" keeps the words, not the ring.
 */
export function DayRing({
  parts,
  kcal,
  goal,
  foot,
}: {
  parts: readonly { part: Daypart; kcal: number }[];
  kcal: number;
  goal: number;
  foot?: ReactNode;
}) {
  const tidy = useTidy();
  const f = tFitness.food;
  const r = 52;
  const c = 2 * Math.PI * r;
  // A thin gap between the arcs (in the circle's length), none while one part fills the ring alone.
  const gap = parts.length > 1 ? 3 : 0;
  return (
    <section
      className={styles.food}
      data-tidy={tidy || undefined}
      aria-label={f.ring}
      data-testid="fitness-day-ring"
    >
      {tidy ? null : (
        <div className={styles.ring}>
          <svg viewBox="0 0 120 120" aria-hidden="true" focusable="false">
            <circle className={styles.ringTrack} cx="60" cy="60" r={r} strokeWidth="14" />
            {ringArcs(parts, goal).map((a) => (
              <circle
                key={a.part}
                className={styles.ringArc}
                data-part={a.part}
                cx="60"
                cy="60"
                r={r}
                strokeWidth="14"
                strokeDasharray={`${Math.max(0, a.length * c - gap)} ${c}`}
                strokeDashoffset={-a.start * c}
                transform="rotate(-90 60 60)"
              />
            ))}
          </svg>
          <div className={styles.ringCentre}>
            <span className={styles.ringValue}>{kcalText(kcal)}</span>
            <span className={styles.ringUnit}>{f.unit}</span>
            {goal ? (
              <span className={styles.ringGoal}>
                {kcal > goal ? f.pastGoal(kcalText(goal)) : f.of(kcalText(goal))}
              </span>
            ) : null}
          </div>
        </div>
      )}
      <div className={styles.foodText}>
        <SectionTitle>{tidy ? kcalLine(kcal, goal) : f.ring}</SectionTitle>
        {parts.length ? (
          <ul className={styles.legend}>
            {parts.map((p) => (
              <li key={p.part} className={styles.legendItem}>
                <Icon name={daypartIcon(p.part)} size={20} />
                <span className={styles.legendName}>
                  {tidy ? null : (
                    <span className={styles.swatch} data-part={p.part} aria-hidden="true" />
                  )}
                  {f.parts[p.part]}
                </span>
                <span className={styles.legendKcal}>{t.fitness.line.kcal(kcalText(p.kcal))}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.hint}>{f.nothing}</p>
        )}
        {foot ? <div className={styles.foodFoot}>{foot}</div> : null}
      </div>
    </section>
  );
}

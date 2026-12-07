import { t } from '@/strings';
import { useUiStore } from '@/stores/ui';
import styles from './Dots.module.css';

/**
 * The four states of a step or a day (CONCEPT ui-ideas-2026-12 P6), each a shape of its own so colour is never the
 * only cue: done = a full dot, part = a half dot, open = a ring, rest = a short dash (a pause, never a miss).
 */
export type DotState = 'done' | 'part' | 'open' | 'rest';

export interface DotCount {
  done: number;
  part: number;
  open: number;
  rest: number;
  total: number;
}

export function countDots(states: readonly DotState[]): DotCount {
  const n = { done: 0, part: 0, open: 0, rest: 0, total: states.length };
  for (const s of states) n[s] += 1;
  return n;
}

/** The sentence a screen reader hears (and "Bilder: Aufgeräumt" shows) for a row of dots. */
export function dotsSentence(
  kind: 'steps' | 'days',
  states: readonly DotState[],
  name?: string,
): string {
  const sentence = t.ui.rowPieces[kind](countDots(states));
  return name ? t.ui.rowPieces.named(name, sentence) : sentence;
}

function Dots({
  kind,
  states,
  name,
  marks,
}: {
  kind: 'steps' | 'days';
  states: readonly DotState[];
  name?: string;
  marks?: readonly string[];
}) {
  const tidy = useUiStore((s) => s.pictures === 'tidy');
  const sentence = dotsSentence(kind, states, name);
  // "Aufgeräumt": no shape, the sentence itself is the line.
  if (tidy) return <span className={styles.text}>{sentence}</span>;
  return (
    <span className={styles.dots} data-kind={kind} role="img" aria-label={sentence}>
      {states.map((state, i) => (
        <span key={i} className={styles.slot} aria-hidden="true">
          <span className={styles.dot} data-state={state} />
          {marks?.[i] ? <span className={styles.mark}>{marks[i]}</span> : null}
        </span>
      ))}
    </span>
  );
}

/**
 * Step dots (P6): the steps of a routine or a track (Idee → Gekauft → Verschenkt) in their order, as shapes instead
 * of "2 von 5". One `img` with the whole sentence as its name; `name` puts the thing in front of it.
 */
export function StepDots({ steps, name }: { steps: readonly DotState[]; name?: string }) {
  return <Dots kind="steps" states={steps} name={name} />;
}

/**
 * Day dots (P6): the days of a week (or any run of days) of a habit, as shapes instead of "3 von 7 diese Woche". The
 * optional `marks` write a short day name under each dot („Mo“ … „So“, from `core/i18n/format`); without them the
 * row is the dots alone. One `img` with the whole sentence as its name.
 */
export function DayDots({
  days,
  marks,
  name,
}: {
  days: readonly DotState[];
  marks?: readonly string[];
  name?: string;
}) {
  return <Dots kind="days" states={days} name={name} marks={marks} />;
}

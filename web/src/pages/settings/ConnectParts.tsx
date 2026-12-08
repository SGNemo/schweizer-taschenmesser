import { useId, type ReactNode } from 'react';
import { Badge, HelpHint, type IconName } from '@/ui';
import { StatusCard } from './components/StatusCard';
import styles from './ConnectParts.module.css';

/**
 * Building blocks of the "connect / set up" cards (Sync, Backup, later AI and connections): one banner that says
 * the state first, numbered or plain steps with a short hint, a grid of facts and one row of actions.
 */

/**
 * The state in words and an icon (never colour alone); `children` sit on the right (a badge). Since settings identity
 * v3.1 this is the shared `StatusCard` (tinted in the tab's hue); a second card on the same tab passes `tinted={false}`.
 */
export function StateBanner(props: {
  /** Leave out where the words say it all (keeps the page quiet). */
  icon?: IconName;
  title: string;
  line?: ReactNode;
  tone?: 'neutral' | 'ok' | 'attention';
  tinted?: boolean;
  /** The one action of the state (the tab's primary), inside the card. */
  action?: ReactNode;
  testId?: string;
  /** Test id on the state words alone (a test that reads exactly the status). */
  titleTestId?: string;
  children?: ReactNode;
}) {
  return <StatusCard {...props} />;
}

/**
 * One group of a card: a heading with a short hint above its fields; groups are separated by a hairline. Settings
 * identity v3.1: groups carry a heading, not a step number – `n` is accepted for the callers' reading order only and
 * is not drawn.
 */
export function Step({
  title,
  hint,
  help,
  children,
}: {
  /** Order of the group in its card; not drawn since identity v3.1 (headings instead of numbered steps). */
  n?: number;
  title: string;
  hint?: string;
  /** A longer explanation behind a "?" beside the heading (CONCEPT P8: no paragraph on top). */
  help?: string;
  children: ReactNode;
}) {
  return (
    <section className={styles.step} aria-label={title}>
      <header className={styles.stepHead}>
        <div>
          <h3 className={styles.stepTitle}>
            {title}
            {help ? (
              <>
                {' '}
                <HelpHint text={help} label={title} />
              </>
            ) : null}
          </h3>
          {hint ? <p className={styles.stepHint}>{hint}</p> : null}
        </div>
      </header>
      <div className={styles.stepBody}>{children}</div>
    </section>
  );
}

export interface Fact {
  label: string;
  value: ReactNode;
  testId?: string;
}

/** Label / value tiles instead of a table: the state at a glance. */
export function Facts({ label, items }: { label: string; items: readonly Fact[] }) {
  return (
    <dl className={styles.facts} aria-label={label} data-testid="connect-facts">
      {items.map((f) => (
        <div key={f.label} className={styles.fact}>
          <dt>{f.label}</dt>
          <dd data-testid={f.testId}>{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The actions of a step: the main one first, the rest quiet. */
export function Actions({ children }: { children: ReactNode }) {
  return <div className={styles.actions}>{children}</div>;
}

/**
 * A framed list of choices (checkboxes with a title and a detail line): one hairline between rows, the whole
 * row is the target. The legend names the group for assistive tech and sits above the frame.
 */
export function ChoiceList({ legend, children }: { legend: string; children: ReactNode }) {
  return (
    <fieldset className={styles.choices}>
      <legend className={styles.choicesLegend}>{legend}</legend>
      <div className={styles.choicesFrame}>{children}</div>
    </fieldset>
  );
}

export interface PathTile<V extends string> {
  value: V;
  title: string;
  /** One line: what this way means for the user. */
  line: string;
  /** At most one state word ("Empfohlen", "Nur in der App"); never colour alone. */
  badge?: string;
  /** A picture that encodes the way (CONCEPT P2); left out under "Bilder: Aufgeräumt" by the caller. */
  picture?: ReactNode;
}

/**
 * The ways to set something up as large tiles (CONCEPT P9 "choose, do not type"): a radio group with one tab stop,
 * arrows move, the choice only opens its part below (nothing is switched on by choosing). Three in a row where the
 * card is wide, stacked with the picture on the left on a phone.
 */
export function PathTiles<V extends string>({
  legend,
  line,
  value,
  onChange,
  tiles,
  testId,
}: {
  legend: string;
  line?: string;
  value: V | undefined;
  onChange: (value: V) => void;
  tiles: readonly PathTile<V>[];
  testId?: string;
}) {
  const id = useId();
  return (
    <fieldset
      className={styles.paths}
      data-testid={testId}
      aria-describedby={line ? `${id}-line` : undefined}
    >
      <legend className={styles.pathsLegend}>{legend}</legend>
      {line ? (
        <p id={`${id}-line`} className={styles.pathsLine}>
          {line}
        </p>
      ) : null}
      <div className={styles.pathList}>
        {tiles.map((tile) => (
          <label
            key={tile.value}
            className={styles.path}
            data-testid={testId ? `${testId}-${tile.value}` : undefined}
            data-picture={tile.picture ? '' : undefined}
          >
            {tile.picture ? (
              <span className={styles.pathArt} aria-hidden="true">
                {tile.picture}
              </span>
            ) : null}
            <span className={styles.pathText}>
              <span className={styles.pathTitleRow}>
                <input
                  className={styles.pathInput}
                  type="radio"
                  name={id}
                  value={tile.value}
                  checked={value === tile.value}
                  onChange={() => onChange(tile.value)}
                  aria-labelledby={`${id}-${tile.value}-title`}
                  aria-describedby={`${id}-${tile.value}-line`}
                />
                <span id={`${id}-${tile.value}-title`} className={styles.pathTitle}>
                  {tile.title}
                </span>
              </span>
              <span id={`${id}-${tile.value}-line`} className={styles.pathLine}>
                {tile.line}
              </span>
              {tile.badge ? (
                <span className={styles.pathBadge}>
                  <Badge tone="neutral">{tile.badge}</Badge>
                </span>
              ) : null}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** A text field with an "Einfügen" button at the height of its input (CONCEPT P9: paste instead of typing). */
export function WithPaste({ children, button }: { children: ReactNode; button: ReactNode }) {
  return (
    <div className={styles.withPaste}>
      <div className={styles.withPasteField}>{children}</div>
      <div className={styles.withPasteButton}>{button}</div>
    </div>
  );
}

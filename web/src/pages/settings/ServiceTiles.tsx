import { useId, type ReactNode } from 'react';
import { Button, Icon, type IconName } from '@/ui';
import styles from './ServiceTiles.module.css';

/**
 * Building blocks of the "KI" and "Verbindungen" tabs (CONCEPT ui-ideas-2026-12 §2 Einstellungen, P3 + P5): the
 * things you recognise – AI providers, connected services – as tiles with a state word and one button; the chosen tile
 * opens across the whole row and shows its form. Local to the settings pages (no shared `ui` piece: package S2b).
 */

export type TileTone = 'ok' | 'attention' | 'neutral';

/** State word → icon: the word always stands, the icon backs it up (never colour alone). */
const STATE_ICON: Record<TileTone, IconName | undefined> = {
  ok: 'check',
  attention: 'alert',
  neutral: undefined,
};

/** The grid of tiles; one list for assistive tech. `on`: what it lies on (a card, or the page itself). */
export function ServiceTiles({
  label,
  on = 'card',
  children,
}: {
  label: string;
  on?: 'card' | 'page';
  children: ReactNode;
}) {
  return (
    <ul className={styles.grid} aria-label={label} data-on={on}>
      {children}
    </ul>
  );
}

export function ServiceTile({
  lead,
  title,
  badge,
  state,
  tone = 'neutral',
  stateIcon,
  line,
  notes,
  open,
  onToggle,
  buttonLabel,
  testId,
  children,
}: {
  /** A 40 px plate before the title (an icon, the priority). */
  lead?: ReactNode;
  title: string;
  /** At most one word beside the title ("Kostenlos", "In Arbeit"). */
  badge?: ReactNode;
  /** The state in one or two words ("Bereit", "Nicht verbunden"). */
  state: string;
  tone?: TileTone;
  /** Overrides the tone's icon (a pause sign for "Pausiert"). */
  stateIcon?: IconName;
  /** One line: what the service is. */
  line?: string;
  /** Warnings that must stay in sight (an unreachable server, a pause); each a short sentence. */
  notes?: ReactNode;
  open: boolean;
  onToggle: () => void;
  /** The tile's one button: opens and closes the form below. */
  buttonLabel: string;
  testId?: string;
  /** The form, shown while the tile is open. */
  children?: ReactNode;
}) {
  const id = useId();
  const icon = stateIcon ?? STATE_ICON[tone];
  return (
    <li className={styles.tile} data-open={open ? '' : undefined} data-testid={testId}>
      <div className={styles.head}>
        {lead ? <span className={styles.lead}>{lead}</span> : null}
        <div className={styles.text}>
          <span className={styles.titleRow}>
            <span id={`${id}-title`} className={styles.title}>
              {title}
            </span>
            {badge}
          </span>
          <span className={styles.state} data-tone={tone}>
            {icon ? <Icon name={icon} size={16} /> : null}
            {state}
          </span>
        </div>
      </div>
      {line ? <p className={styles.line}>{line}</p> : null}
      {notes}
      <div className={styles.foot}>
        <Button
          onClick={onToggle}
          aria-expanded={open}
          aria-controls={open ? `${id}-panel` : undefined}
          aria-describedby={`${id}-title`}
        >
          {buttonLabel}
        </Button>
      </div>
      {open ? (
        <div id={`${id}-panel`} className={styles.panel}>
          {children}
        </div>
      ) : null}
    </li>
  );
}

/** The priority of a provider as its lead plate (the order carries meaning: the first that answers wins). */
export function RankPlate({ n, label }: { n: number; label: string }) {
  return (
    <span className={styles.rank} role="img" aria-label={label}>
      {n}
    </span>
  );
}

/** A short note on a tile (a warning that stays in sight); read out when it appears. */
export function TileNote({ children, testId }: { children: ReactNode; testId?: string }) {
  return (
    <p className={styles.note} role="status" data-testid={testId}>
      {children}
    </p>
  );
}

export interface ToggleChip {
  id: string;
  label: string;
  icon?: IconName;
  on: boolean;
  /** Deep-link anchor of the chip. */
  anchor?: string;
}

/**
 * Many on/off switches of one kind as a chip grid (CONCEPT §2: the module switches of "Eintragen per KI"): each chip
 * is a toggle button (`aria-pressed`); an active one carries a tick and a ring, never colour alone.
 */
export function ToggleChips({
  label,
  items,
  onToggle,
}: {
  label: string;
  items: readonly ToggleChip[];
  onToggle: (id: string, on: boolean) => void;
}) {
  return (
    <div className={styles.chips} role="group" aria-label={label}>
      {items.map((item) => (
        <button
          key={item.id}
          id={item.anchor}
          type="button"
          className={styles.chip}
          aria-pressed={item.on}
          onClick={() => onToggle(item.id, !item.on)}
        >
          {item.icon ? <Icon name={item.icon} size={18} /> : null}
          <span className={styles.chipLabel}>{item.label}</span>
          {item.on ? (
            <span className={styles.tick}>
              <Icon name="check" size={16} />
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

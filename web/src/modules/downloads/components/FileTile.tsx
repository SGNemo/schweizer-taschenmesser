import { useState, type ReactNode } from 'react';
import { useUiStore } from '@/stores/ui';
import { Icon, MetaChips, RowMenu, type MetaChip, type RowMenuItem } from '@/ui';
import type { IconName } from '@/ui/icons';
import { KIND_ICON, type FileKind } from './fileKind';
import styles from './FileTile.module.css';

/** How the tile reads at a glance: running, waiting (queued, paused), done or a problem (the only red). */
export type TileTone = 'run' | 'wait' | 'done' | 'problem';

const TONE_ICON: Record<TileTone, IconName> = {
  run: 'download',
  wait: 'pause',
  done: 'check',
  problem: 'alert',
};

/**
 * The progress ring around the file's kind (P2, P6): the arc is the share done, the icon in the middle what the file
 * is. A known share is a `progressbar` named after the file; a finished file has a closed ring and needs no number
 * (the state chip says "Fertig"). With "Bilder: Aufgeräumt" the arc goes; the share stays in the state chip's text.
 */
export function TileRing({
  kind,
  pct,
  tone,
  name,
}: {
  kind: FileKind;
  /** 0–100, `null` while the size is unknown. */
  pct: number | null;
  tone: TileTone;
  name: string;
}) {
  const tidy = useUiStore((s) => s.pictures === 'tidy');
  const r = 28;
  const c = 2 * Math.PI * r;
  const shown = tone === 'done' ? 100 : (pct ?? 0);
  const bar =
    tone !== 'done'
      ? {
          role: 'progressbar' as const,
          'aria-label': name,
          'aria-valuemin': 0,
          'aria-valuemax': 100,
          ...(pct === null ? {} : { 'aria-valuenow': pct }),
        }
      : { 'aria-hidden': true as const };
  return (
    <span className={styles.ring} data-tone={tone} {...bar}>
      {tidy ? null : (
        <svg className={styles.ringSvg} viewBox="0 0 64 64" aria-hidden="true">
          <circle className={styles.track} cx="32" cy="32" r={r} />
          {shown > 0 ? (
            <circle
              className={styles.arc}
              cx="32"
              cy="32"
              r={r}
              strokeDasharray={`${(c * shown) / 100} ${c}`}
              transform="rotate(-90 32 32)"
            />
          ) : null}
        </svg>
      )}
      <span className={styles.face}>
        <Icon name={KIND_ICON[kind]} size={24} />
      </span>
      {tone === 'done' || tone === 'problem' ? (
        <span className={styles.badge} aria-hidden="true">
          <Icon name={TONE_ICON[tone]} size={12} />
        </span>
      ) : null}
    </span>
  );
}

/**
 * A file that arrives (P3: a thing with an identity is a tile). Ring with the kind, the name as the button that opens
 * the detail, one state chip, the speed as the tile's one figure while it loads, at most two fact chips (P5) and the
 * actions as icons; checksum, full path and address wait in the detail.
 */
export function FileTile({
  source,
  name,
  kind,
  pct,
  tone,
  state,
  stateIcon,
  figure,
  figureIcon,
  figureNote,
  facts,
  error,
  actions,
  menu,
  menuLabel,
  current,
  onOpen,
  testId,
}: {
  /** Where the file came from (L1 „Eingang“): an icon with a short word above the name, not a fact chip. */
  source?: { icon: IconName; label: string };
  name: string;
  kind: FileKind;
  pct: number | null;
  tone: TileTone;
  /** The state in words, with the share while it is not done ("Lädt · 43 %"). */
  state: string;
  /** The state chip's icon when the tone's own does not fit (a queued job waits: clock; a torrent shares: upload). */
  stateIcon?: IconName;
  /** The speed, already formatted ("5 MB/s"); only while bytes move. */
  figure?: string;
  figureIcon?: IconName;
  /** One short note beside the figure ("noch 3 Min."). */
  figureNote?: string;
  facts: readonly MetaChip[];
  error?: string | null;
  actions?: ReactNode;
  menu: RowMenuItem[];
  menuLabel: string;
  current: boolean;
  onOpen: () => void;
  testId?: string;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <li
      className={styles.tile}
      data-tone={tone}
      data-current={current || undefined}
      data-testid={testId}
    >
      <div className={styles.top}>
        <TileRing kind={kind} pct={pct} tone={tone} name={name} />
        <div className={styles.head}>
          {source ? (
            <span className={styles.source} data-testid="tile-source">
              <Icon name={source.icon} size={14} />
              <span>{source.label}</span>
            </span>
          ) : null}
          <button
            type="button"
            className={styles.open}
            aria-current={current ? 'true' : undefined}
            onClick={onOpen}
          >
            <span className={styles.name} title={name}>
              {name}
            </span>
          </button>
          <span className={styles.state} data-tone={tone}>
            <Icon name={stateIcon ?? TONE_ICON[tone]} size={14} />
            <span>{state}</span>
          </span>
        </div>
      </div>
      {figure ? (
        <p className={styles.figure}>
          {figureIcon ? <Icon name={figureIcon} size={18} /> : null}
          <span className={styles.big}>{figure}</span>
          {figureNote ? <span className={styles.note}>{figureNote}</span> : null}
        </p>
      ) : null}
      {facts.length > 0 ? (
        <p className={styles.facts}>
          <MetaChips items={facts} />
        </p>
      ) : null}
      {error ? <p className={styles.error}>{error}</p> : null}
      <div className={styles.foot}>
        {actions}
        <span className={styles.menu}>
          <RowMenu
            label={`${menuLabel}: ${name}`}
            items={menu}
            open={menuOpen}
            onOpenChange={setMenuOpen}
          />
        </span>
      </div>
    </li>
  );
}

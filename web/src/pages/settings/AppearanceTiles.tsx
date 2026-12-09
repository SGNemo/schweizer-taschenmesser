import { useId, type ReactNode } from 'react';
import type { DensityChoice, HomeViewChoice, TextSizeChoice, ThemeChoice } from '@/stores/ui';
import { t } from '@/strings';
import styles from './AppearanceTiles.module.css';

/*
 * The miniatures of the look's preview tiles (CONCEPT §2 Einstellungen, P2/P9): each one shows what its choice does –
 * a light or dark page, rows close or apart, a letter's size, few or many cards on the overview. 80 × 48, tokens only,
 * hidden from assistive tech (the tile's name says the choice). Left out under "Bilder: Aufgeräumt" by the caller.
 */

const W = 80;
const H = 48;

function Frame({ kind, children }: { kind: string; children: ReactNode }) {
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width={W}
      height={H}
      aria-hidden="true"
      focusable="false"
      data-mini={kind}
    >
      {children}
    </svg>
  );
}

/** One page of a fixed light or dark theme (independent of the current one): a card with two lines and a button. */
function Page({ tone }: { tone: 'light' | 'dark' }) {
  const c = tone === 'light' ? styles.light : styles.dark;
  return (
    <g className={c}>
      <rect className={styles.page} width={W} height={H} />
      <rect className={styles.card} x={10} y={8} width={60} height={32} rx={4} />
      <rect className={styles.ink} x={16} y={14} width={30} height={3} rx={1.5} />
      <rect className={styles.inkSoft} x={16} y={21} width={42} height={2.5} rx={1.25} />
      <rect className={styles.button} x={16} y={29} width={18} height={6} rx={3} />
    </g>
  );
}

/** "System" is both halves, split on the diagonal; "Hell" and "Dunkel" one page each. */
export function ThemeMini({ value }: { value: ThemeChoice }) {
  // An id that is safe inside url(#…) (React's ids carry punctuation).
  const clip = `mini-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  if (value !== 'system')
    return (
      <Frame kind={`theme-${value}`}>
        <Page tone={value} />
      </Frame>
    );
  return (
    <Frame kind="theme-system">
      <Page tone="light" />
      <defs>
        <clipPath id={clip}>
          <path d={`M${W} 0 L${W} ${H} L0 ${H} Z`} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <Page tone="dark" />
      </g>
    </Frame>
  );
}

/** Rows of a list: three with air between them, or five packed close. */
export function DensityMini({ value }: { value: DensityChoice }) {
  const compact = value === 'compact';
  const count = compact ? 5 : 3;
  const step = compact ? 8 : 12;
  const top = compact ? 5 : 7;
  return (
    <Frame kind={`density-${value}`}>
      <rect className={styles.surface} width={W} height={H} />
      {Array.from({ length: count }, (_, i) => (
        <g key={i}>
          <rect className={styles.dot} x={8} y={top + i * step} width={5} height={5} rx={2.5} />
          <rect
            className={styles.line}
            x={17}
            y={top + i * step + 1}
            width={46 - (i % 2) * 12}
            height={3}
            rx={1.5}
          />
        </g>
      ))}
    </Frame>
  );
}

const LETTER: Record<TextSizeChoice, number> = { small: 14, normal: 18, large: 23, xlarge: 28 };

/** "Aa" in the size the choice gives, on one baseline. */
export function TextSizeMini({ value }: { value: TextSizeChoice }) {
  return (
    <Frame kind={`text-${value}`}>
      <rect className={styles.surface} width={W} height={H} />
      <text className={styles.letter} x={W / 2} y={36} textAnchor="middle" fontSize={LETTER[value]}>
        {t.settings.textSizeSpecimen}
      </text>
    </Frame>
  );
}

/** The overview: "Ruhig" three wide rows (now, next, today and tomorrow), "Ausführlich" a grid of six cards. */
export function HomeViewMini({ value }: { value: HomeViewChoice }) {
  return (
    <Frame kind={`home-${value}`}>
      <rect className={styles.surface} width={W} height={H} />
      {value === 'calm'
        ? [0, 1, 2].map((i) => (
            <rect
              key={i}
              className={styles.block}
              x={14}
              y={7 + i * 12}
              width={52}
              height={9}
              rx={2}
            />
          ))
        : [0, 1, 2, 3, 4, 5].map((i) => (
            <rect
              key={i}
              className={styles.block}
              x={7 + (i % 3) * 23}
              y={7 + Math.floor(i / 3) * 18}
              width={20}
              height={15}
              rx={2}
            />
          ))}
    </Frame>
  );
}

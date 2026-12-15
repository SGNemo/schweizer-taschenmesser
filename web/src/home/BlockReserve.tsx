import type { CSSProperties } from 'react';
import styles from './BlockReserve.module.css';

/** How the reserve stands: still lines (a block of text), cards (the strip) or columns (the agenda's day cards). */
type Shape =
  | { kind: 'lines' }
  | {
      kind: 'cards' | 'columns';
      /** The block's heading as it shows it, with the block's own heading class. */
      heading: string;
      headingClassName?: string;
      /** The block's own grid class, so the surfaces fall into as many columns as the block's cards would. */
      gridClassName?: string;
    };

/**
 * The space of a block above the overview's grid ("Der Tag im Kopf", "Jetzt wichtig", the agenda) while its data is
 * read: the height it stood at last time on this device and width (`sizeMemory.ts`), in the block's shape: still
 * lines for text, the heading and empty card surfaces for the strip and the agenda. The block fills it when its data
 * comes, so nothing below moves. Decoration only (`aria-hidden`, nothing focusable); the block itself names what it
 * holds.
 */
export function BlockReserve({
  height,
  className,
  testId,
  shape = { kind: 'lines' },
}: {
  /** px as a number; a CSS length (a first start's default in rem, `blockDefaults.ts`) as a string. */
  height: number | string;
  /** The block's own class (its margins and padding). */
  className?: string;
  testId: string;
  shape?: Shape;
}) {
  const style = {
    '--block-reserve': typeof height === 'number' ? `${height}px` : height,
  } as CSSProperties;
  // only for how many lines and rows of cards it draws: a length in rem counts 16 px to the rem
  const px =
    typeof height === 'number' ? height : parseFloat(height) * (height.endsWith('rem') ? 16 : 1);
  if (shape.kind === 'lines') {
    const lines = Math.max(1, Math.min(3, Math.floor(px / 48)));
    return (
      <div
        className={`${className ?? ''} ${styles.reserve}`}
        style={style}
        aria-hidden="true"
        data-testid={testId}
      >
        {Array.from({ length: lines }, (_, i) => (
          <span key={i} className={styles.line} data-w={i} />
        ))}
      </div>
    );
  }
  const lines = shape.kind === 'cards' ? 1 : 3;
  // The strip's cards stand in rows of about their least height (3.75 rem + the gap, under a heading of about 1.6
  // rem), so a tall strip (a phone's 2-up rows, the calm view's aside) reads as rows of cards, not a few tall boxes.
  // The agenda's day cards stand in one row.
  const rows = shape.kind === 'cards' ? Math.max(1, Math.floor((px - 14) / 72)) : 1;
  return (
    <div
      className={`${className ?? ''} ${styles.reserve}`}
      style={style}
      aria-hidden="true"
      data-testid={testId}
      data-shape={shape.kind}
    >
      <div className={shape.headingClassName ?? ''}>{shape.heading}</div>
      <div
        className={`${shape.gridClassName ?? ''} ${styles.fill}`}
        style={{ '--reserve-rows': rows } as CSSProperties}
      >
        {Array.from({ length: rows * 3 }, (_, i) => (
          <span key={i} className={styles.surface} data-shape={shape.kind}>
            {Array.from({ length: lines }, (_, j) => (
              <span key={j} className={styles.line} data-w={(i + j) % 3} />
            ))}
          </span>
        ))}
      </div>
    </div>
  );
}

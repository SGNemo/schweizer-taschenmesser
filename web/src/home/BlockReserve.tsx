import type { CSSProperties } from 'react';
import styles from './BlockReserve.module.css';

/**
 * The space of a block above the overview's grid ("Der Tag im Kopf", "Jetzt wichtig", the agenda) while its data is
 * read: the height it stood at last time on this device and width (`sizeMemory.ts`), with a few still lines. The
 * block fills it when its data comes, so nothing below moves. Decoration only (`aria-hidden`); the block itself names
 * what it holds.
 */
export function BlockReserve({
  height,
  className,
  testId,
}: {
  height: number;
  /** The block's own class (its margins and padding). */
  className?: string;
  testId: string;
}) {
  const lines = Math.max(1, Math.min(3, Math.floor(height / 48)));
  return (
    <div
      className={`${className ?? ''} ${styles.reserve}`}
      style={{ '--block-reserve': `${height}px` } as CSSProperties}
      aria-hidden="true"
      data-testid={testId}
    >
      {Array.from({ length: lines }, (_, i) => (
        <span key={i} className={styles.line} data-w={i} />
      ))}
    </div>
  );
}

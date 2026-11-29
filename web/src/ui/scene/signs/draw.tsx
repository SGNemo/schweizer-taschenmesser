import type { ReactNode } from 'react';

/**
 * Shared frame of this round's signs (`mockups/signs.js` `wrap`): a 32 × 32 drawing in the module hue. Data is the
 * main tone (`currentColor` = `--module-color`, grey in "Ruhig" through the tokens), what is not there a 1.5 px outline
 * in the same tone – no second tone, never red. Decoration only: the card says the datum in words.
 */
export function SignSvg({ name, children }: { name: string; children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 32 32"
      width="32"
      height="32"
      focusable="false"
      aria-hidden="true"
      data-sign-drawing={name}
      style={{ display: 'block', overflow: 'visible', color: 'var(--module-color, currentColor)' }}
    >
      {children}
    </svg>
  );
}

/** Two decimals, as the mockup's `f`. */
export const f = (n: number): number => Math.round(n * 100) / 100;

/** `.s1`: filled in the main tone. */
export const S1 = { fill: 'currentColor' } as const;
/** `.o1`: a 1.5 px outline in the main tone. */
export const O1 = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.5 } as const;

/** A finite number clamped to 0…1 (anything else is 0). */
export const unit = (v: unknown): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0;

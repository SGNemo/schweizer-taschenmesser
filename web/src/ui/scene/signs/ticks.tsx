import type { Sign, SignValue } from './types';

/** Where the ticks stand on the card for 0, 1, 2 and 3+ things (mockup `signs.js` `todos`). */
const ROWS: readonly (readonly number[])[] = [[], [16.4], [12.6, 20.4], [9.8, 16.2, 22.6]];

const doneOf = (v: SignValue): number | null =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(3, Math.floor(v))) : null;

/**
 * Sign `ticks` – "Offene ToDos" (package 6, shape by shape from `signs.js` `todos`): the today card as an outline with
 * up to three ticks in the module's hue, one per thing done today (3 = three or more). It never shows what is open.
 */
export const ticks: Sign = {
  render(value) {
    const n = doneOf(value);
    if (n === null) return null;
    return (
      <svg viewBox="0 0 32 32" width="32" height="32" focusable="false" data-ticks={n}>
        <rect
          x="4.75"
          y="4.75"
          width="22.5"
          height="22.5"
          rx="4"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
        />
        {ROWS[n]!.map((y) => (
          <path
            key={y}
            d={`M9.6,${y}l2.6,2.6l5.4,-5.6`}
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            data-part="tick"
          />
        ))}
      </svg>
    );
  },
};

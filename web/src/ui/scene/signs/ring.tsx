import type { Sign, SignValue } from './types';

const f = (n: number): number => Math.round(n * 100) / 100;
const R = 10.5;

/** The share `[done, scheduled]` (0 … 1), or null when the value is not such a pair. */
function share(value: SignValue): number | null {
  if (!Array.isArray(value) || value.length < 2) return null;
  const [k, n] = value as readonly number[];
  if (!Number.isFinite(k) || !Number.isFinite(n)) return null;
  return n! > 0 ? Math.max(0, Math.min(1, k! / n!)) : 0;
}

/**
 * Sign `ring` – a ring that closes, the habits' fallback sign "Heute geschafft" (package 4; mockup `Signs.habits(k, n)`
 * in `docs/design/living-scenes/mockups/signs.js`): the track a 1.5 px outline, the arc in the module's hue = done of
 * scheduled today. The value is `[done, scheduled]`; anything else keeps the card's mark.
 */
export const ring: Sign = {
  render(value) {
    const a = share(value);
    if (a === null) return null;
    const e = -Math.PI / 2 + a * 2 * Math.PI;
    return (
      <svg viewBox="0 0 32 32" width="32" height="32" focusable="false" aria-hidden="true">
        <circle
          cx="16"
          cy="16"
          r={R}
          fill="none"
          stroke="currentColor"
          strokeWidth={1.5}
          data-part="track"
        />
        {a >= 1 ? (
          <circle
            cx="16"
            cy="16"
            r={R}
            fill="none"
            stroke="currentColor"
            strokeWidth={4.4}
            data-part="arc"
          />
        ) : a > 0 ? (
          <path
            d={`M16,${16 - R}A${R},${R} 0 ${a > 0.5 ? 1 : 0} 1 ${f(16 + R * Math.cos(e))},${f(16 + R * Math.sin(e))}`}
            fill="none"
            stroke="currentColor"
            strokeWidth={4.4}
            strokeLinecap="round"
            data-part="arc"
          />
        ) : null}
      </svg>
    );
  },
};

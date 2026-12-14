import type { Spot } from './types';

/**
 * Spot `party` – the fence in front of the cabin (birthdays): lampions on a line, ported shape by shape from
 * `docs/design/pictures-round-2/mockups/upright.js` `partyUp` (pictures round 2, handoff 3 §1). `soon` = birthdays within
 * the next 30 days (capped at 6): one lampion each, hung from the left at the six places; `days` to the nearest: within
 * a week five pennants join them and the first lampion glows, on the day itself every lampion glows. 0 lampions is
 * the plain cabin. No name, no age, no date: the order is by place, the colours are the fixed six – no lampion stands
 * for a person. The lampions come and light by time alone (midnight), so nothing here is ever new (`data-new`).
 */
export type PartyVars = { readonly soon: number; readonly days: number | null };

/** The bloom tokens in the mockup's `FLOWERS` order. */
const BLOOMS = ['bloom-1', 'bloom-2', 'bloom-3', 'bloom-4', 'bloom-5', 'bloom-6'] as const;

/** The number of lampions for `soon`: a whole number 0…6 (anything else is the plain cabin). */
function lampions(soon: number): number {
  if (!Number.isFinite(soon) || soon <= 0) return 0;
  return Math.min(6, Math.floor(soon));
}

export const party: Spot<PartyVars> = {
  span: [1436, 1596],
  // round 2: the strip reaches higher, so the line does not hang at its top edge (was 60)
  minHeight: 76,
  layer(v, X) {
    const n = lampions(v.soon);
    if (!n) return '';
    const dd = v.days != null && Number.isFinite(v.days) && v.days >= 0 ? v.days : null;
    const near = dd != null && dd <= 7;
    const f = X.f;
    const L = X.lit;
    let o = '';
    const p = (d: string, fill: string, part: string): void => {
      o += X.el('path', { d, fill, 'data-part': part });
    };
    p('M1456,286v-30h1.6v30ZM1566,286v-30h1.6v30Z', L('thing-lamp-post'), 'poles');
    o += X.el('path', {
      d: 'M1457,257q55,16 110,0',
      fill: 'none',
      stroke: L('thing-lamp-post'),
      'stroke-width': 0.8,
      'data-part': 'line',
    });
    if (near) {
      // five pennants between the six places, on the same line
      for (let j = 1; j < 6; j++) {
        const u = j / 6;
        const px = 1457 + 110 * u;
        const py = 257 + 32 * u * (1 - u);
        p(`M${f(px - 3)},${f(py)}h6l-3,7.5Z`, L(BLOOMS[(j + 2) % BLOOMS.length]!, 0.4), 'pennant');
      }
    }
    // one gradient for every glow (the mockup makes one each; the same pixels, fewer defs)
    const halo = near ? X.radial('thing-lamp', 0.45, 0) : '';
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / 6;
      const x = 1457 + 110 * t;
      const y = 257 + 32 * t * (1 - t) + 4.4;
      const col = BLOOMS[i % BLOOMS.length]!;
      const lit = dd === 0 || (i === 0 && near);
      if (lit)
        o += X.el('circle', {
          cx: f(x),
          cy: f(y + 1.6),
          r: 12,
          fill: halo,
          'data-part': 'lampion-glow',
        });
      p(
        `M${f(x - 4.3)},${f(y + 1.6)}q0,-6.2 4.3,-6.2q4.3,0 4.3,6.2q0,6.2 -4.3,6.2q-4.3,0 -4.3,-6.2Z`,
        lit ? X.mix(col, 'thing-lamp', 0.35) : L(col, 0.4),
        'lampion',
      );
    }
    return o;
  },
};

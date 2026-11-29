import type { Spot } from './types';

/**
 * Spot `party` – the fence in front of the cabin (birthdays): lampions on a line, ported shape by shape from
 * `docs/design/living-scenes/mockups/world.js` `party`. `days` to the next birthday: within a week six lampions hang
 * over the fence, on the day itself they glow; `null` or further away is the plain cabin. No name, no age, no count.
 * The lampions come and light by time alone (midnight), so nothing here is ever new (`data-new`): no celebration.
 */
export type PartyVars = { readonly days: number | null };

/** The bloom tokens in the mockup's `FLOWERS` order. */
const BLOOMS = ['bloom-1', 'bloom-2', 'bloom-3', 'bloom-4', 'bloom-5', 'bloom-6'] as const;

export const party: Spot<PartyVars> = {
  span: [1436, 1596],
  minHeight: 60,
  layer(v, X) {
    const dd = v.days;
    if (dd == null || !Number.isFinite(dd) || dd < 0 || dd > 7) return '';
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
    const glow = dd === 0;
    // one gradient for the six glows (the mockup makes one each; the same pixels, five defs fewer)
    const halo = glow ? X.radial('thing-lamp', 0.45, 0) : '';
    for (let i = 0; i < 6; i++) {
      const t = (i + 0.5) / 6;
      const x = 1457 + 110 * t;
      const y = 257 + 32 * t * (1 - t) + 4.4;
      const col = BLOOMS[i % BLOOMS.length]!;
      if (glow)
        o += X.el('circle', { cx: f(x), cy: f(y), r: 9, fill: halo, 'data-part': 'lampion-glow' });
      p(
        `M${f(x - 3.2)},${f(y)}q0,-4.6 3.2,-4.6q3.2,0 3.2,4.6q0,4.6 -3.2,4.6q-3.2,0 -3.2,-4.6Z`,
        glow ? X.mix(col, 'thing-lamp', 0.35) : L(col, 0.4),
        'lampion',
      );
    }
    return o;
  },
};

import type { Spot } from './types';

/**
 * Spot `wire` – two poles over the meadow west of the lake (appointments): birds on the wire, ported shape by shape
 * from `docs/design/living-scenes/mockups/world.js` `wire`. One bird on the wire for each of today's appointments that
 * is still to come or running (at most 8), up to three in the air for those that are over; a free day is the empty
 * wire. A bird leaves by time alone (the minute tick), so nothing here is ever new (`data-new`): no celebration.
 */
export type WireVars = { readonly sitting: number; readonly flown: number };

export const WIRE_MAX = { sitting: 8, flown: 3 } as const;

const count = (n: number, max: number): number =>
  Number.isFinite(n) ? Math.max(0, Math.min(max, Math.floor(n))) : 0;

export const wire: Spot<WireVars> = {
  span: [856, 1004],
  // the strip must reach up to the wire (y 246) and the birds on it
  minHeight: 88,
  layer(v, X) {
    const f = X.f;
    const L = X.lit;
    const n = count(v.sitting, WIRE_MAX.sitting);
    const m = count(v.flown, WIRE_MAX.flown);
    let o = '';
    const p = (d: string, fill: string, part: string): void => {
      o += X.el('path', { d, fill, 'data-part': part });
    };
    const wy = (x: number): number => {
      const t = (x - 872) / 116;
      return 246 + 26 * t * (1 - t);
    };
    p(
      'M871,304v-60h2.2v60ZM987,302v-58h2.2v58ZM866,247h12v1.6h-12ZM982,247h12v1.6h-12Z',
      L('thing-lamp-post'),
      'poles',
    );
    o += X.el('path', {
      d: 'M872,246q58,13 116,0',
      fill: 'none',
      stroke: L('thing-lamp-post'),
      'stroke-width': 0.9,
      'data-part': 'wire',
    });
    for (let i = 0; i < n; i++) {
      // the mockup's spacing: one bird in the middle, more spread from 884 to 976
      const x = n === 1 ? 930 : 884 + i * (92 / (n - 1));
      const y = wy(x);
      p(
        `M${f(x - 3.4)},${f(y - 1)}q0,-6.4 4,-6.4q3.4,0 3.4,3l2.6,0.8l-2.8,0.8q-0.4,3.6 -3.6,3.6q-3.6,0 -3.6,-1.8Z`,
        L('thing-walker'),
        'bird',
      );
      p(
        `M${f(x - 1.6)},${f(y - 1.4)}q0.4,-3.4 2.6,-3.6q1.6,0.4 1,2.4q-0.8,1.6 -3.6,1.2Z`,
        L('thing-wing', 0.5),
        'bird-belly',
      );
    }
    for (let i = 0; i < m; i++) {
      const bx = 900 + i * 34;
      const by = 214 - i * 9;
      o += X.el('path', {
        d: `M${bx},${by}q4,-5 8,0q4,-5 8,0`,
        fill: 'none',
        stroke: L('thing-walker'),
        'stroke-width': 1.3,
        'stroke-linecap': 'round',
        'data-part': 'bird-flying',
      });
    }
    return o;
  },
};

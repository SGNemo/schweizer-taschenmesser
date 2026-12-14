import type { Spot } from './types';

/**
 * Spot `camp` – the near shore in front of the lake (packing lists): the camp, ported shape by shape from
 * `docs/design/living-scenes/mockups/world.js` `camp`. `packed` is the packing list's progress 0 … 1; `null` (no list
 * with items) is the plain shore. A rucksack from the start, the tent from a third, the fire ring and a chair from two
 * thirds, with everything packed the pennant is up and the fire burns. From dusk on the tent's door shows the scene's lit
 * window colour, a small lamp inside (one shape more than the mockup, handoff 07, A11Y §7). Nothing is taken down by an animation: the camp follows the true
 * progress. Only the step a tick crosses is new (`data-new`), and only the highest one when a tick crosses two.
 */
export type CampVars = { readonly packed: number | null };

/**
 * The steps of the camp: exact thirds (maintainer, 2026-11-29; the mockup's 0.34 / 0.67 left 1 of 3 packed without a
 * tent and 2 of 3 without the fire ring).
 */
export const CAMP_STEPS = { tent: 1 / 3, fire: 2 / 3, done: 1 } as const;

/** Packed shares like 4 / 12 land a hair under 1 / 3 in floating point: they count as the third. */
const EPS = 1e-9;

/** 0 rucksack, 1 tent, 2 fire ring and chair, 3 pennant and fire. */
export const campStep = (q: number): number =>
  q >= CAMP_STEPS.done - EPS
    ? 3
    : q >= CAMP_STEPS.fire - EPS
      ? 2
      : q >= CAMP_STEPS.tent - EPS
        ? 1
        : 0;

export const camp: Spot<CampVars> = {
  span: [1088, 1214],
  minHeight: 44,
  layer(v, X, prev) {
    const q = v.packed;
    if (q == null || !Number.isFinite(q)) return '';
    const L = X.lit;
    const lit = X.dark || X.state.phase === 'golden';
    const step = campStep(q);
    const before = prev?.packed;
    // the one new thing: the highest step this act crossed (a tick that crosses none marks nothing)
    const fresh = before != null && Number.isFinite(before) && step > campStep(before) ? step : -1;
    let o = '';
    let g = '';
    const p = (d: string, fill: string, part: string): void => {
      g += X.el('path', { d, fill, 'data-part': part });
    };
    const flush = (n: number): void => {
      o += n === fresh ? `<g data-new="1">${g}</g>` : g;
      g = '';
    };
    p('M1108,316q-1,-12 5,-12q6,0 5,12ZM1110,309h7v3h-7Z', L('flag', 0.5), 'rucksack');
    flush(0);
    if (step >= 1) {
      p('M1128,317l22,-30l22,30Z', L('thing-tent'), 'tent');
      p('M1150,287l22,30h-13Z', L('thing-tent-lit'), 'tent-lit');
      p('M1150,297l5,20h-10Z', L('thing-hull'), 'tent-door');
      // from dusk on the tent's door takes the scene's lit window colour – a small lamp inside (A11Y §7): without it
      // the camp is a dark shape until the fire burns
      if (X.dark) p('M1150,305l3,12h-6Z', X.tok('window'), 'tent-lamp');
      flush(1);
    }
    if (step >= 2) {
      p(
        X.circ(1186, 316, 2) +
          X.circ(1198, 316, 2) +
          X.circ(1190, 317.4, 2) +
          X.circ(1194, 317.4, 2),
        L('thing-stone'),
        'fire-stones',
      );
      p(
        'M1185,314l13,-3.4l0.6,1.8l-13,3.4ZM1199,314l-13,-3.4l-0.6,1.8l13,3.4Z',
        L('thing-hull'),
        'fire-logs',
      );
      p('M1204,317v-8h7v2h-5v6Z', L('thing-sign'), 'chair');
      flush(2);
    }
    if (step >= 3) {
      p('M1150,287v-9l8,2.6l-8,2.8Z', L('bloom-2', 0.4), 'pennant');
      if (lit)
        g += X.el('circle', {
          cx: 1192,
          cy: 309,
          r: 18,
          fill: X.radial('thing-lamp', 0.55, 0),
          'data-part': 'fire-glow',
        });
      p(
        'M1192,300q4.6,4.8 2.8,9.6q-1.2,2.6 -2.8,2.6q-2.2,0 -3,-2.6q-1.4,-4.2 3,-9.6Z',
        X.tok('thing-flame'),
        'flame',
      );
      flush(3);
    }
    return o;
  },
};

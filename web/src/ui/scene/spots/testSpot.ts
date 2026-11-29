import type { Spot } from './types';

/**
 * A spot for the kit's own tests only (never registered): `n` posts on the meadow west of the lake, each with a
 * flag when `done` reaches it – enough to test culling, the module layer, the celebration mark and the ceilings.
 */
export interface TestVars {
  [field: string]: number;
  n: number;
  done: number;
}

export const TEST_SPAN = [860, 1000] as const;

export const testSpot: Spot<TestVars> = {
  span: TEST_SPAN,
  minHeight: 40,
  layer(v, X, prev) {
    let o = '';
    const step = (TEST_SPAN[1] - TEST_SPAN[0]) / Math.max(1, v.n);
    for (let i = 0; i < v.n; i++) {
      const x = TEST_SPAN[0] + step * (i + 0.5);
      const isNew = prev !== undefined && i < v.done && i >= prev.done && i === v.done - 1;
      o += X.el('path', {
        d: `M${X.f(x)},310v-14`,
        fill: 'none',
        stroke: X.lit('thing-lamp-post'),
        'stroke-width': 1.2,
        'data-part': 'post',
      });
      if (i < v.done)
        o += X.el('path', {
          d: `M${X.f(x)},296h6l-2,2.5 2,2.5h-6Z`,
          fill: X.lit('thing-sign', 0.5),
          'data-part': 'flag',
          'data-new': isNew ? '1' : undefined,
        });
    }
    // a far thing well outside the span, to prove culling
    o += X.el('path', { d: 'M200,300h8v8h-8Z', fill: X.lit('thing-stone'), 'data-part': 'far' });
    return o;
  },
};

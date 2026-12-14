import type { Spot, SpotCtx } from './types';

/**
 * Spot `garden` – the bed in front of the fence (habits): one plant per goal scheduled today (package 4). Ported shape
 * by shape from `docs/design/living-scenes/mockups/world.js` (`garden`, `plant`), every `lit` factor kept. The
 * mockup's names differ: its states `open` / `rest` are `BUD`, `part` is `HALF`, `done` is `OPEN`, and it takes
 * `doneDays` where the product passes the growth step itself (`modules/habits/picture.ts` keeps it from falling).
 */

/** A plant's state today, a number (a spot's vars carry no word): closed bud, half open, open bloom. */
export const BUD = 0;
export const HALF = 1;
export const OPEN = 2;
export type BloomState = typeof BUD | typeof HALF | typeof OPEN;
/** Sprout, young plant, grown plant, bush. */
export type Growth = 0 | 1 | 2 | 3;

export interface GardenPlant {
  readonly [field: string]: number;
  readonly state: BloomState;
  readonly growth: Growth;
}

export type GardenVars = {
  /** In the order of the page's tab "Heute"; at most `GARDEN.max` are drawn (the card's summary names them all). */
  readonly plants: readonly GardenPlant[];
  /** Everything scheduled today is done (and there is at least one goal). */
  readonly allDone: boolean;
  /** The ring sign's value: done today, scheduled today. */
  readonly sign: readonly number[];
};

/** The mockup's `SPOTS.garden`: bed baseline, first and last x, the back row's offset and scale, the most plants. */
export const GARDEN = {
  span: [1470, 1596] as const,
  // the mockup's 46 cut the lantern off a 112 px strip (its cap starts at y 263, the foot is 320); 60 keeps it in view
  // (maintainer, 2026-11-29) – a strip widens to the left instead
  minH: 60,
  bedY: 313,
  x0: 1486,
  x1: 1580,
  rowDy: -9,
  k: 1.7,
  max: 12,
};

/** The growth step from the days a goal was ever touched (mockup `growth`): 0 · 3 · 10 · 30 days. */
export const growthOf = (days: number): Growth =>
  days >= 30 ? 3 : days >= 10 ? 2 : days >= 3 ? 1 : 0;

/** The bloom colours by place in the list (mockup `FLOWERS`, `--scene-bloom-1…6`). */
const bloom = (i: number): string => `bloom-${(i % 6) + 1}`;

/** Paint order inside a row (the mockup's order per plant: stem, leaves, side stems, then the heads). */
const Z = { stem: 0, side: 1, leaf: 2, bud: 3, tip: 4, bloom: 5, cup: 6, core: 7 } as const;
type Layer = keyof typeof Z;

/**
 * The shapes of one row, gathered by paint: every shape of the same part and colour joins one `<path>` (`data-n` =
 * how many it holds), so twelve plants cost about as many elements as one (A11Y §4: the crop alone can take 177 of
 * the 220 in the heaviest sky). Each shape is the mockup's; only the plants of a row no longer overlap one by one.
 */
class Row {
  private readonly parts = new Map<
    string,
    { z: number; attrs: Record<string, string | number>; d: string; n: number }
  >();
  add(z: Layer, attrs: Record<string, string | number>, d: string): void {
    const key = `${Z[z]}|${JSON.stringify(attrs)}`;
    const had = this.parts.get(key);
    if (had) {
      had.d += d;
      had.n++;
    } else this.parts.set(key, { z: Z[z], attrs, d, n: 1 });
  }
  markup(X: SpotCtx): string {
    return [...this.parts.values()]
      .sort((a, b) => a.z - b.z)
      .map((p) => X.el('path', { d: p.d, ...p.attrs, 'data-n': p.n }))
      .join('');
  }
}

function plant(
  X: SpotCtx,
  row: Row,
  heads: Row,
  x: number,
  y: number,
  g: Growth,
  state: BloomState,
  col: string,
  k: number,
): void {
  const { f } = X;
  const L = X.lit;
  const h = [5, 9, 13, 16][g]! * k;
  const w = [2.2, 3, 3.6, 4.2][g]! * k;
  const fill = (part: string, c: string) => ({ fill: c, 'data-part': part });
  const leaf = (cx: number, cy: number, dir: number, s: number, lit: boolean): void => {
    row.add(
      'leaf',
      fill('leaf', L(lit ? 'thing-leaf-lit' : 'thing-leaf', 0.8)),
      `M${f(cx)},${f(cy)}q${f(dir * s * 0.9)},${f(-s * 0.9)} ${f(dir * s * 1.5)},${f(-s * 0.2)}q${f(-dir * s * 0.6)},${f(s * 0.7)} ${f(-dir * s * 1.5)},${f(s * 0.2)}Z`,
    );
  };
  const head = (cx: number, cy: number, r: number): void => {
    if (state === OPEN) {
      // open: five petals and a core
      let d = '';
      for (let i = 0; i < 5; i++) {
        const a = -1.57 + i * 1.2566;
        d += X.circ(cx + Math.cos(a) * r * 0.62, cy + Math.sin(a) * r * 0.62, r * 0.52);
      }
      heads.add('bloom', fill('bloom', L(col, 0.34)), d);
      heads.add('core', fill('core', L('thing-core', 0.3)), X.circ(cx, cy, r * 0.36));
    } else if (state === HALF) {
      // half open: three petals above the cup
      heads.add(
        'bloom',
        fill('bloom', L(col, 0.34)),
        X.circ(cx - r * 0.42, cy - r * 0.2, r * 0.42) +
          X.circ(cx + r * 0.42, cy - r * 0.2, r * 0.42) +
          X.circ(cx, cy - r * 0.5, r * 0.44),
      );
      heads.add(
        'cup',
        fill('cup', L('thing-bud')),
        `M${f(cx - r * 0.7)},${f(cy)}q${f(r * 0.7)},${f(r * 1.1)} ${f(r * 1.4)},0Z`,
      );
    } else {
      // closed bud (not yet today, or a rest day): green with a tip of its colour
      heads.add(
        'bud',
        fill('bud', L('thing-bud')),
        `M${f(cx)},${f(cy - r * 1.1)}q${f(r * 0.8)},${f(r * 0.9)} 0,${f(r * 1.7)}q${f(-r * 0.8)},${f(-r * 0.8)} 0,${f(-r * 1.7)}Z`,
      );
      heads.add(
        'tip',
        fill('tip', L(col, 0.55)),
        `M${f(cx)},${f(cy - r * 1.1)}q${f(r * 0.4)},${f(r * 0.4)} 0,${f(r * 0.8)}q${f(-r * 0.4)},${f(-r * 0.4)} 0,${f(-r * 0.8)}Z`,
      );
    }
  };
  row.add(
    'stem',
    {
      fill: 'none',
      stroke: L('thing-stem'),
      'stroke-width': f(0.9 * k),
      'stroke-linecap': 'round',
      'data-part': 'stem',
    },
    `M${f(x)},${f(y)}q${f(w * 0.25)},${f(-h * 0.5)} 0,${f(-h)}`,
  );
  leaf(x, y - h * 0.22, -1, w, false);
  leaf(x, y - h * 0.3, 1, w, true);
  if (g >= 1) {
    leaf(x, y - h * 0.52, 1, w * 0.8, false);
    leaf(x, y - h * 0.6, -1, w * 0.8, true);
  }
  if (g >= 2) leaf(x, y - h * 0.8, -1, w * 0.6, false);
  if (g === 0) {
    // a sprout shows its day as one dot of colour
    if (state === OPEN)
      heads.add('bloom', fill('bloom', L(col, 0.34)), X.circ(x, y - h - 0.6 * k, 1.5 * k));
    return;
  }
  if (g === 3) {
    // a bush: two side heads on short stems
    row.add(
      'side',
      {
        fill: 'none',
        stroke: L('thing-stem'),
        'stroke-width': f(0.8 * k),
        'stroke-linecap': 'round',
        'data-part': 'side-stem',
      },
      `M${f(x)},${f(y - h * 0.5)}q${f(-w * 1.1)},${f(-h * 0.1)} ${f(-w * 1.3)},${f(-h * 0.34)}M${f(x)},${f(y - h * 0.42)}q${f(w * 1.1)},${f(-h * 0.1)} ${f(w * 1.4)},${f(-h * 0.28)}`,
    );
    head(x - w * 1.3, y - h * 0.86, 2.3 * k);
    head(x + w * 1.4, y - h * 0.72, 2.1 * k);
  }
  head(x, y - h - 1.2 * k, [0, 2.4, 3, 3.2][g]! * k);
}

export const garden: Spot<GardenVars> = {
  span: GARDEN.span,
  minHeight: GARDEN.minH,
  layer(v, X, prev) {
    const S = GARDEN;
    const { f } = X;
    const L = X.lit;
    let o = '';
    // vars that are no garden (no list of plants) draw nothing – the card's slot then shows the landscape alone
    if (!Array.isArray(v.plants)) return '';
    const goals = v.plants.slice(0, S.max);
    const n = goals.length;
    const p = (
      d: string,
      fill: string,
      part: string,
      extra: Record<string, string | number> = {},
    ) => {
      o += X.el('path', { d, fill, 'data-part': part, ...extra });
    };
    const two = n > 6;
    const front = two ? Math.ceil(n / 2) : n;
    const bx0 = S.x0 - 8;
    const bx1 = S.x1 + 6;
    const bw = bx1 - bx0;
    // the bed: turned soil with a lit edge and a row of stones – there in every state, also without a goal
    p(
      `M${bx0},${S.bedY + 1}q${f(bw / 2)},${two ? -22 : -10} ${bw},0q${f(-bw / 2)},7 ${-bw},0Z`,
      L('thing-soil'),
      'bed',
    );
    p(
      `M${bx0 + 6},${S.bedY - 1}q${f(bw / 2 - 6)},${two ? -17 : -7} ${bw - 12},0q${f(-bw / 2 + 6)},2.5 ${-(bw - 12)},0Z`,
      L('thing-soil-lit'),
      'bed-lit',
    );
    let st = '';
    for (let i = 0; i < 9; i++)
      st += X.circ(
        bx0 + 5 + i * ((bw - 10) / 8),
        S.bedY + 3.2 + Math.sin((i / 8) * 3.14) * 1.6,
        1.5,
      );
    p(st, L('thing-stone'), 'stones');
    if (!n) {
      // empty: a watering can and a name stick wait in the bed
      p(
        'M1528,300h13l1.5,9h-16ZM1541,302l7,-4l1,1.6l-6.4,5ZM1528,303q-5,-1 -5,3q0,3 4,3l0.3,-1.4q-2.6,0 -2.6,-1.8q0,-1.6 3,-1.4Z',
        L('thing-can'),
        'can',
      );
      p('M1530,300h9l0.6,3h-10Z', L('thing-can-lit'), 'can-lit');
      p('M1562,309v-9h-4v-5h10v5h-4v9Z', L('thing-sign'), 'stick');
    }
    // a bloom is new when it opened against the drawing before (only ever passed after the user's own act)
    const opened = (i: number): boolean => {
      const before = prev?.plants[i];
      return !!before && before.state !== OPEN && goals[i]!.state === OPEN;
    };
    const row = (from: number, to: number, y: number, k: number, xa: number, xb: number): void => {
      const len = to - from;
      const step = len > 1 ? (xb - xa) / (len - 1) : 0;
      const x = len > 1 ? xa : (xa + xb) / 2;
      const r = new Row();
      let born = '';
      for (let j = 0; j < len; j++) {
        const i = from + j;
        const g = goals[i]!;
        // the one celebration: the bloom that opened with the user's tick scales up from its bud (the kit animates
        // `data-new`); its heads are drawn on their own, after the row
        const fresh = opened(i) ? new Row() : null;
        plant(X, r, fresh ?? r, x + step * j, y, g.growth, g.state, bloom(i), k);
        if (fresh) born += `<g data-new="1">${fresh.markup(X)}</g>`;
      }
      o += r.markup(X) + born;
    };
    if (two) row(front, n, S.bedY + S.rowDy, S.k * 0.8, S.x0 + 10, S.x1 - 10);
    row(0, front, S.bedY, S.k, n < 4 ? S.x0 + 24 : S.x0, n < 4 ? S.x1 - 24 : S.x1);
    // everything scheduled for today is done: the lantern on the fence post is lit (night, dawn, dusk, golden hour) or
    // two butterflies sit over the bed (day)
    const on = v.allDone && n > 0;
    const lit = on && !!prev && !prev.allDone;
    p('M1484,281h2v-9h-2Z', L('thing-lamp-post'), 'lamp-post');
    p(
      'M1482.2,266h5.6v6h-5.6ZM1483,265l2,-2l2,2Z',
      on ? X.tok('thing-lamp') : L('thing-lamp-post', 0.6),
      'lamp',
      {
        'data-on': on ? 1 : 0,
      },
    );
    if (on) {
      let shine = '';
      if (X.dark || X.state.phase === 'golden')
        shine = X.el('circle', {
          cx: 1485,
          cy: 269,
          r: 11,
          fill: X.radial('thing-lamp', 0.5, 0),
          'data-part': 'lamp-glow',
        });
      else
        for (const b of [
          [1516, 286, 1],
          [1560, 281, -1],
        ] as const)
          shine += X.el('path', {
            d: `M${b[0]},${b[1]}q${3 * b[2]},-4 ${4.4 * b[2]},-0.6q0,2.6 ${-4.4 * b[2]},0.6q${1.6 * b[2]},2.6 ${3.4 * b[2]},2q-1,-2.4 ${-3.4 * b[2]},-2Z`,
            fill: L('thing-wing', 0.3),
            'data-part': 'butterfly',
          });
      // the last tick lights the lantern: its glow (or the butterflies) arrives with the bloom
      o += lit ? `<g data-new="1">${shine}</g>` : shine;
    }
    return o;
  },
};

import type { Spot } from './types';

/**
 * Spot `lake` – the lake below the massif (ToDos, package 6), shape by shape from `world.js` `lake`: one sailing boat
 * per thing ticked today at seven fixed places (at most seven; the text names the number). From golden hour on every
 * boat carries a lantern with its light on the water; under a night sky that shows stars (cover < 3, nothing falling,
 * no fog) as many bright stars stand low over the lake, joined to one figure, and the figure lies once more mirrored
 * on the water, so a strip shows it too. Nothing is drawn for what is open – no empty place, no outline of the figure.
 * `done` 0 is the still lake (the weather's own rowing boat at the jetty).
 */
export type LakeVars = {
  /** Top-level ToDos ticked today, 0 … 7 (`lakeVars`). */
  readonly done: number;
  /** The fallback sign `ticks`: the same count, 0 … 3. */
  readonly sign?: number;
};

/** The boats' places on the water, scene units (mockup `SPOTS.lake.slots`). */
export const LAKE_SLOTS: readonly (readonly [number, number])[] = [
  [1070, 286],
  [1112, 277],
  [1156, 292],
  [1200, 276],
  [1242, 288],
  [1100, 298],
  [1184, 284],
];
/** The figure's stars, before they are lowered over the lake (mockup `SPOTS.lake.stars`). */
export const LAKE_STARS: readonly (readonly [number, number])[] = [
  [1060, 56],
  [1096, 34],
  [1132, 50],
  [1170, 26],
  [1206, 46],
  [1242, 22],
  [1278, 42],
];
export const LAKE_MAX = 7;
/** How far the new boat sails in from the left (mockup `Cards.stills` "boat": 70 units). */
export const SAIL_IN = 70;

const count = (v: { done?: unknown } | undefined): number =>
  typeof v?.done === 'number' ? Math.max(0, Math.min(LAKE_MAX, Math.floor(v.done))) : 0;

export const lake: Spot<LakeVars> = {
  span: [1036, 1300],
  minHeight: 44,
  layer(vars, X, prev) {
    const { f } = X;
    const L = X.lit;
    const s = X.state;
    const n = count(vars);
    // one gradient per glow colour, shared by every glow (box units): the same pixels, a third of the elements
    let starGlow = '';
    let lampGlow = '';
    // the one new boat (and its star): only against a drawing seen before, and only when the count rose (an act)
    const fresh = prev !== undefined && n > count(prev) ? n - 1 : -1;
    let o = '';
    const p = (
      d: string,
      fill: string,
      part: string,
      extra: Record<string, string | number> = {},
    ) => {
      o += X.el('path', { d, fill, 'data-part': part, ...extra });
    };
    if (X.dark && s.cover < 3 && !X.falling && !s.fog && n) {
      // the figure stands low over the lake (inside every crop's height) and lies mirrored on the water
      const top = X.view[1] + 10;
      const st = LAKE_STARS.slice(0, n).map((q) => [q[0], Math.max(top, q[1] + 150)] as const);
      const mir = LAKE_STARS.slice(0, n).map((q) => [q[0], 300 - (q[1] - 22) * 0.36] as const);
      if (n > 1) {
        o += X.el('path', {
          d: X.pts(st),
          fill: 'none',
          stroke: X.tok('star'),
          'stroke-width': 1.2,
          opacity: 0.6,
          'data-part': 'figure',
        });
        o += X.el('path', {
          d: X.pts(mir),
          fill: 'none',
          stroke: X.tok('star'),
          'stroke-width': 0.9,
          opacity: 0.28,
          'data-part': 'figure-mirror',
        });
      }
      let d = '';
      let dm = '';
      let dNew = '';
      let dmNew = '';
      st.forEach((q, i) => {
        if (i === fresh) dNew = X.circ(q[0], q[1], 3);
        else d += X.circ(q[0], q[1], 3);
        o += X.el('circle', {
          cx: f(q[0]),
          cy: f(q[1]),
          r: 8,
          fill: (starGlow ||= X.radial('star', 0.4, 0)),
          'data-part': 'star-glow',
          'data-new': i === fresh ? '1' : undefined,
        });
      });
      mir.forEach((q, i) => {
        if (i === fresh) dmNew = X.circ(q[0], q[1], 1.8);
        else dm += X.circ(q[0], q[1], 1.8);
      });
      if (d) p(d, X.tok('star'), 'done-stars');
      if (dNew) p(dNew, X.tok('star'), 'done-stars', { 'data-new': '1' });
      if (dm) p(dm, X.tok('star'), 'done-stars-mirror', { opacity: 0.5 });
      if (dmNew) p(dmNew, X.tok('star'), 'done-stars-mirror', { opacity: 0.5, 'data-new': '1' });
    }
    const lanterns = X.dark || s.phase === 'golden';
    // Parts of one colour are one path for all the settled boats (the mockup's shapes, a fifth of the elements – the
    // landscape leaves a scene little room under its ceiling); where boats overlap, part lies over part by kind, not
    // boat by boat (a lantern's glow may lie over a nearer sail); the jibs one path per colour (the seventh shares the first's), and the new
    // boat stands apart, so only it sails in (the kit's `sail` arrival: transform and opacity only).
    const hull = ['', ''];
    const sail = ['', ''];
    const wake = ['', ''];
    const lamp = ['', ''];
    const lampMirror = ['', ''];
    const jibs = new Map<string, string[]>();
    let glows = '';
    for (let i = 0; i < n; i++) {
      const [x, y] = LAKE_SLOTS[i]!;
      const k = 1.7 * (0.8 + (y - 274) / 60);
      const j = i === fresh ? 1 : 0;
      hull[j] +=
        `M${f(x - 7 * k)},${f(y)}h${f(14 * k)}l${f(-2.6 * k)},${f(3.4 * k)}h${f(-8.8 * k)}Z`;
      sail[j] += `M${f(x + 0.6 * k)},${f(y - 1)}v${f(-12 * k)}l${f(7 * k)},${f(11 * k)}Z`;
      const jib = `bloom-${(i % 6) + 1}`;
      if (!jibs.has(jib)) jibs.set(jib, ['', '']);
      jibs.get(jib)![j] +=
        `M${f(x - 0.6 * k)},${f(y - 1)}v${f(-9 * k)}l${f(-5 * k)},${f(8.4 * k)}Z`;
      wake[j] += `M${f(x - 6 * k)},${f(y + 4.6 * k)}h${f(12 * k)}v${f(0.9)}h${f(-12 * k)}Z`;
      if (lanterns) {
        // the lantern at the mast and its light on the water
        glows += X.el('circle', {
          cx: f(x),
          cy: f(y - 3 * k),
          r: f(8 * k),
          fill: (lampGlow ||= X.radial('thing-lamp', 0.5, 0)),
          'data-part': 'lantern-glow',
          'data-new': j ? 'sail' : undefined,
        });
        lamp[j] += X.circ(x, y - 3 * k, 1.5 * k);
        lampMirror[j] +=
          `M${f(x - 1.2 * k)},${f(y + 5.5 * k)}h${f(2.4 * k)}v${f(5 * k)}h${f(-2.4 * k)}Z`;
      }
    }
    const both = (
      d: readonly string[],
      fill: string,
      part: string,
      extra: Record<string, string | number> = {},
    ) => {
      if (d[0]) p(d[0], fill, part, extra);
      if (d[1]) p(d[1], fill, part, { ...extra, 'data-new': 'sail' });
    };
    both(hull, L('thing-hull'), 'hull');
    both(sail, L('thing-wing', 0.5), 'sail');
    for (const [jib, d] of jibs) both(d, L(jib, 0.4), 'jib');
    both(wake, X.C.waterHi, 'wake', { opacity: 0.5 });
    o += glows;
    both(lamp, X.tok('thing-lamp'), 'lantern');
    both(lampMirror, X.tok('thing-lamp'), 'lantern-mirror', { opacity: 0.35 });
    return o;
  },
};

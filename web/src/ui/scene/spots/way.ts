import type { Spot, SpotCtx } from './types';

/**
 * Spot `way` – the meadow west of the lake (planner, package 3): the day as a way without a goal, ported shape by
 * shape from `docs/design/living-scenes/mockups/world.js` `way` (every `lit` factor kept). The walker goes along the
 * way with the time of day (`now` 0 … 1, `null`: no walker); every thing done today leaves a cairn beside the way
 * where he stood (`cairns`, at most `WAY_MAX`, 1 … 4 stones by the thing's minutes). In the evening (`evening`) and on a
 * closed day (`closed`) he sits by the fire at the way's end and the fire burns – with nothing done too, a little larger
 * the more cairns stand. Nothing stands for what is open. Differs from the mockup: the stones of all settled cairns
 * share one path per tone (`Tones`: shade = layers 0 and 2, lit = 1 and 3; only a sliver of overlap paints the other way
 * round), so twelve cairns cost two elements; a cairn's side comes from its own place (`sidesOf`), not its index; the
 * sitting walker's lantern glow takes the fire glow's gradient (0.55 for 0.5); the mockup's old `allDone` rest is not
 * ported (the module page: never tied to "all done").
 */
export type CairnSize = 1 | 2 | 3 | 4;

export interface WayCairn {
  readonly [field: string]: number;
  /** Where on the way, 0 (the day's begin) … 1 (its end). */
  readonly at: number;
  /** Stones: ≤ 15 min · ≤ 30 · ≤ 60 · more. */
  readonly size: CairnSize;
}

export type WayVars = {
  readonly cairns: readonly WayCairn[];
  /** Where the day stands, 0 … 1; `null` before the day began (no walker). */
  readonly now: number | null;
  /** The window's end has passed, or golden hour or later. */
  readonly evening: boolean;
  /** „Tag abschließen“ closed the day. */
  readonly closed: boolean;
};

/** The most cairns drawn (the text names the number). */
export const WAY_MAX = 12;
/** New cairns that settle, in one group: the furthest along (one act's cairns share his place); more ticked at once just stand. */
export const OWN_GROUPS = 3;

/** The mockup's `SPOTS.way`: span, lowest crop, the things' scale and the way's line. */
export const WAY = {
  span: [846, 1010] as const,
  minH: 40,
  k: 1.7,
  line: [
    [850, 315],
    [874, 309],
    [900, 313],
    [926, 305],
    [952, 309],
    [978, 302],
    [1006, 304],
  ] as const,
};

const cairnsOf = (v: Partial<WayVars> | undefined): readonly WayCairn[] =>
  Array.isArray(v?.cairns)
    ? v.cairns.slice(0, WAY_MAX).map((c) => ({
        at: Math.min(0.9, Math.max(0, Number.isFinite(c.at) ? c.at : 0)),
        size: Math.max(1, Math.min(4, Math.round(c.size || 1))) as CairnSize,
      }))
    : [];

/** A point on the way's line, `t` 0 … 1 (mockup `at`). */
function at(t: number): readonly [number, number] {
  const P0 = WAY.line;
  const u = Math.max(0, Math.min(1, t)) * (P0.length - 1);
  const i = Math.min(P0.length - 2, Math.floor(u));
  const r = u - i;
  return [P0[i]![0] + (P0[i + 1]![0] - P0[i]![0]) * r, P0[i]![1] + (P0[i + 1]![1] - P0[i]![1]) * r];
}

/**
 * The side of the way a cairn stands on, 0 or 1 (the mockup alternates by index): from its own place, so a cairn that
 * sorts in ahead never flips the others; cairns at the very same place take turns.
 */
export function sidesOf(cairns: readonly WayCairn[]): number[] {
  const seen = new Map<number, number>();
  return cairns.map((c) => {
    const key = Math.round(c.at * 1000);
    const n = seen.get(key) ?? 0;
    seen.set(key, n + 1);
    return (key + n) % 2;
  });
}

/** One cairn's stones in scene units (the mockup's `thing(x, y, inner)` with `scale(k)`, resolved), by layer. */
function stonesOf(X: SpotCtx, c: WayCairn, i: number): string[] {
  const { f } = X;
  const K = WAY.k;
  const w = at(c.at);
  const tx = w[0] + (i % 2 ? 3 : -3); // beside the way, alternating a step to either side of the line
  const ty = w[1] - 5.2;
  const out: string[] = [];
  let y = 0;
  for (let j = 0; j < c.size; j++) {
    // from the ground up, each a little smaller, lit side and shade
    const rx = 3.6 - j * 0.6;
    const ry = 2 - j * 0.2;
    const cx = (j % 2 ? 0.5 : -0.4) * (i % 2 ? 1 : -1);
    out.push(
      `M${f(tx + K * (cx - rx))},${f(ty + K * (y - ry))}a${f(K * rx)},${f(K * ry)} 0 1,1 ${f(2 * K * rx)},0a${f(K * rx)},${f(K * ry)} 0 1,1 ${f(-2 * K * rx)},0Z`,
    );
    y -= ry * 1.7;
  }
  return out;
}

export const way: Spot<WayVars> = {
  span: WAY.span,
  minHeight: WAY.minH,
  layer(vars, X, prev) {
    // vars without a list of cairns draw nothing (the kit's stub test, a module that did not answer)
    if (!Array.isArray(vars?.cairns)) return '';
    const { f } = X;
    const L = X.lit;
    const K = WAY.k;
    const P0 = WAY.line;
    const cairns = cairnsOf(vars);
    const n = cairns.length;
    const lit = X.dark || X.state.phase === 'golden';
    const rest = !!(vars.evening || vars.closed);
    let o = '';
    const q = (
      d: string,
      fill: string,
      part: string,
      extra: Record<string, string | number> = {},
    ) => X.el('path', { d, fill, 'data-part': part, ...extra });
    const p = (d: string, fill: string, part: string, extra?: Record<string, string | number>) => {
      o += q(d, fill, part, extra);
    };
    const thing = (x: number, y: number, part: string, inner: string) => {
      o += `<g data-part="${part}" transform="translate(${f(x)},${f(y)}) scale(${K})">${inner}</g>`;
    };
    const up = P0.map((w) => [w[0], w[1] - 2.2] as const);
    const down = [...P0].reverse().map((w) => [w[0], w[1] + 2.2] as const);
    p(X.pts([...up, ...down], true), X.mix(X.C.meadow, L('thing-path'), 0.6), 'way');
    // the fireplace at the way's end: cold by day, burning when he rests there
    const e = P0[P0.length - 1]!;
    const fx = e[0] - 9;
    const fy = e[1] - 3;
    const big = 0.8 + 0.14 * Math.min(6, n);
    // one gradient for the fire's glow and the sitting walker's lantern beside it (the mockup's 0.5 lies inside the
    // fire's 0.55 glow; one gradient less keeps a night in fog with twelve cairns under the 220 elements)
    const fireGlow = rest && lit ? X.radial('thing-lamp', 0.55, 0) : '';
    if (fireGlow)
      o += X.el('circle', {
        cx: f(fx),
        cy: f(fy - 5),
        r: f(16 + 3 * Math.min(6, n)),
        fill: fireGlow,
        'data-part': 'fire-glow',
      });
    p(
      X.circ(fx - 6, fy + 1, 2.2) +
        X.circ(fx + 6, fy + 1, 2.2) +
        X.circ(fx - 2.4, fy + 2.4, 2.2) +
        X.circ(fx + 2.6, fy + 2.4, 2.2),
      L('thing-stone'),
      'fire-stones',
    );
    p(
      `M${f(fx - 6)},${f(fy - 0.6)}l11,-3.4l0.8,2l-11,3.4ZM${f(fx + 6)},${f(fy - 0.6)}l-11,-3.4l-0.8,2l11,3.4Z`,
      L('thing-hull'),
      'fire-logs',
    );
    if (rest) {
      o += `<g data-part="fire" transform="translate(${f(fx)},${f(fy)}) scale(${f(big)})">${q('M0,-14q5.4,5.6 3.2,11.4q-1.4,3 -3.2,3q-2.6,0 -3.6,-3q-1.6,-5 3.6,-11.4Z', X.tok('thing-flame'), 'flame')}${q('M0,-8q2.4,3 1.2,5.6q-0.6,1.4 -1.2,1.4q-1.2,0 -1.6,-1.6q-0.6,-2.6 1.6,-5.4Z', X.tok('thing-lamp'), 'flame-core')}</g>`;
      if (!lit)
        p(
          X.circ(fx + 2, fy - 20, 2.6) +
            X.circ(fx + 5, fy - 26, 3.4) +
            X.circ(fx + 3, fy - 33, 4.2),
          X.C.smoke,
          'fire-smoke',
          { opacity: 0.7 },
        );
    }
    // the cairns' stones by tone: all shade stones (layers 0 and 2) in one path, all lit ones (layers 1 and 3) in another
    // – `data-stones` counts them per layer. The new cairns (an act raised the count: those not in the drawing before,
    // by place and height) stand in one group the kit lets settle once: at most `OWN_GROUPS`, the furthest along
    // (one act's cairns share his place), so the group does not fan out; more ticked at once just stand.
    const fresh = prev !== undefined ? added(cairns, cairnsOf(prev)) : new Set<number>();
    const animated = new Set(
      [...fresh].sort((a, b) => cairns[b]!.at - cairns[a]!.at || b - a).slice(0, OWN_GROUPS),
    );
    const sides = sidesOf(cairns);
    const settled = new Tones();
    const arriving = new Tones();
    cairns.forEach((c, i) =>
      stonesOf(X, c, sides[i]!).forEach((d, j) => (animated.has(i) ? arriving : settled).add(j, d)),
    );
    // the mockup's stone colours: shade, lit side (`stoneLit` = stone toward wing by 0.42; lit is affine)
    const shade = L('thing-stone');
    const litStone = X.mix(L('thing-stone'), L('thing-wing'), 0.42);
    o += settled.markup(q, shade, litStone);
    const fresh$ = arriving.markup(q, shade, litStone);
    if (fresh$) o += `<g data-part="cairn-new" data-new="1">${fresh$}</g>`;
    if (rest) {
      // he sits by the fire, the lantern beside him
      thing(
        fx - 14,
        fy + 1,
        'wanderer',
        (lit
          ? X.el('circle', {
              cx: 6,
              cy: -3,
              r: 9,
              fill: fireGlow,
              'data-part': 'lantern-glow',
            })
          : '') +
          q('M-3.4,0q0,-6.4 3.4,-6.4q3.4,0 3.4,6.4Z', L('thing-walker'), 'walker-sitting') +
          q(X.circ(0, -8, 2), L('thing-wing', 0.5), 'head') +
          q('M-4.4,-5.6h2.2v4.4h-2.2Z', L('flag', 0.5), 'pack') +
          q('M5.2,0v-4.4h1.6v4.4Z', L('thing-lamp-post'), 'lantern-post') +
          q(X.circ(6, -4.6, 1.4), lit ? X.tok('thing-lamp') : L('thing-sign'), 'lantern'),
      );
    } else if (vars.now != null && Number.isFinite(vars.now)) {
      const w = at(Math.min(0.9, Math.max(0, vars.now)));
      thing(
        w[0],
        w[1] - 2,
        'wanderer',
        (lit
          ? X.el('circle', {
              cx: 4,
              cy: -5,
              r: 9,
              fill: X.radial('thing-lamp', 0.5, 0),
              'data-part': 'lantern-glow',
            })
          : '') +
          q('M-2.6,0l2.6,-8.4l2.6,8.4Z', L('thing-walker'), 'walker') +
          q(X.circ(0, -10, 2), L('thing-wing', 0.5), 'head') +
          q('M-3.6,-7.6h2.2v4.4h-2.2Z', L('flag', 0.5), 'pack') +
          (lit ? q(X.circ(4, -5, 1.4), X.tok('thing-lamp'), 'lantern') : ''),
      );
    }
    return o;
  },
};

/**
 * The cairns an act added: those of `now` that the drawing before had not, matched by place and height (each cairn
 * of `before` answers one of `now`). None when the count did not rise (an un-tick, the walker moving, a new day).
 */
export function added(now: readonly WayCairn[], before: readonly WayCairn[]): Set<number> {
  const out = new Set<number>();
  if (now.length <= before.length) return out;
  const left = before.map((c) => `${c.at}|${c.size}`);
  now.forEach((c, i) => {
    const k = left.indexOf(`${c.at}|${c.size}`);
    if (k >= 0) left.splice(k, 1);
    else out.add(i);
  });
  return out;
}

/**
 * Stones gathered by tone (shade: layers 0 and 2, lit: 1 and 3), bottom layer first: two paths for any number of
 * cairns (A11Y §4 – the heaviest sky leaves the way about two dozen elements). Only the sliver where a lit stone
 * overlaps the shade stone above it paints the other way round than the mockup.
 */
class Tones {
  private readonly d = ['', '', '', ''];
  private readonly n = [0, 0, 0, 0];
  add(layer: number, path: string): void {
    this.d[layer] += path;
    this.n[layer]!++;
  }
  markup(
    q: (d: string, fill: string, part: string, extra?: Record<string, string | number>) => string,
    shade: string,
    lit: string,
  ): string {
    const one = (layers: readonly number[], fill: string): string => {
      const d = layers.map((j) => this.d[j]).join('');
      return d
        ? q(d, fill, 'stone', {
            'data-stones': this.n.map((n, j) => (layers.includes(j) ? n : 0)).join(' '),
          })
        : '';
    };
    return one([0, 2], shade) + one([1, 3], lit);
  }
}

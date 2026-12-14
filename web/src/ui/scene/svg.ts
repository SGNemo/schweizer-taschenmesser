/**
 * The scene kit's SVG utilities (living scenes, package 1): moved from `ui/weather-scene/draw.ts` unchanged – the
 * seeded generator, the attribute writer `el`, the short path writer `compactPath`, the colour book (`tok`, `Book`)
 * and the element counter. Pure; every value they write is a number, a closed enum or a token name.
 */
export function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const f = (n: number): number => Math.round(n * 10) / 10;
export type Attr = string | number | null | undefined;
const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '"': '&quot;' };
export function el(tag: string, o: Record<string, Attr>, inner?: string): string {
  let s = `<${tag}`;
  for (const k of Object.keys(o)) {
    const v = o[k];
    if (v == null || v === '') continue;
    // Values are numbers, closed enums of the state and token names only – nothing a person typed; escaped all the same.
    const val =
      k === 'd' && typeof v === 'string'
        ? compactPath(v)
        : typeof v === 'number'
          ? String(Math.round(v * 100) / 100).replace(/^(-?)0\./, '$1.')
          : String(v).replace(/[&<"]/g, (c) => ESC[c]!);
    s += ` ${k}="${val}"`;
  }
  return s + (inner == null ? '/>' : `>${inner}</${tag}>`);
}
/** One decimal, without a leading zero (`.5`, `-.5`). */
export const num = (v: number): string => {
  const r = Math.round(v * 10) / 10;
  const t = String(Object.is(r, -0) ? 0 : r);
  return t.replace(/^(-?)0\./, '$1.');
};
/**
 * The right edge every shape is cut at (scene units). The picture's right edge is x 1600 – nothing right of it is ever
 * seen, but a shape that reaches past it still counts as wider than the window (`e2e/seed/layout-overflow`). Inside the
 * body's translated group it is `W − body x` (see `drawBody`).
 */
let LIM = 1600;
/** The current right edge (`LIM`). */
export const pathLimit = (): number => LIM;
/** Sets the right edge for the paths written next (the body's translated group); returns the previous one. */
export function setPathLimit(v: number): number {
  const prev = LIM;
  LIM = v;
  return prev;
}
const ARGS: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, q: 4, t: 2, c: 6, s: 4, a: 7, z: 0 };
/** Paths already written, by right edge and data (see `compactPath`). */
const written = new Map<string, string>();
/** At most this many paths are kept; the whole cache starts again past it (a landscape has a few hundred). */
const WRITTEN_MAX = 5000;

/**
 * The same path, written short (A11Y §4 markup ceiling): every command relative, one decimal, no leading zeros. The
 * relative steps are taken between the rounded absolute points, so the shape does not drift. Pure in the path and the
 * right edge, so a written path is kept: a picture drawn again for a box a few px wider writes the same landscape
 * (resize, phase 2 package 3: about half the panorama's script time per drawing).
 */
export function compactPath(d: string): string {
  const key = `${LIM} ${d}`;
  const hit = written.get(key);
  if (hit !== undefined) return hit;
  const out = writePath(d);
  if (written.size >= WRITTEN_MAX) written.clear();
  written.set(key, out);
  return out;
}

function writePath(d: string): string {
  const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) ?? [];
  let out = '';
  // `ux, uy`: where the pen is in the drawing; `x, y`: where the written path is (cut at the right edge `LIM`).
  let ux = 0;
  let uy = 0;
  let x = 0;
  let y = 0;
  let usx = 0;
  let usy = 0;
  let sx = 0;
  let sy = 0;
  let i = 0;
  let cmd = '';
  let last = '';
  const put = (c: string, vals: number[]): void => {
    let body = '';
    for (const v of vals) {
      const t = num(v);
      body +=
        body && !t.startsWith('-') && !(t.startsWith('.') && /\.\d*$/.test(body)) ? ` ${t}` : t;
    }
    // the same command repeats implicitly (an `m` continues as `l`)
    if (c === last && c !== 'm') out += body.startsWith('-') ? body : ` ${body}`;
    else out += c + body;
    last = c === 'm' ? 'l' : c;
  };
  const r = (v: number): number => Math.round(v * 10) / 10;
  const cx = (v: number): number => Math.min(LIM, v);
  /** A straight piece to the drawing's (tx, ty): where it crosses the edge, the crossing comes first. */
  const lineTo = (tx: number, ty: number): void => {
    if (ux <= LIM !== tx <= LIM && tx !== ux) {
      const yi = r(uy + ((ty - uy) * (LIM - ux)) / (tx - ux));
      put('l', [r(LIM - x), r(yi - y)]);
      x = LIM;
      y = yi;
    }
    const nx = cx(tx);
    const dx = r(nx - x);
    const dy = r(ty - y);
    if (dy === 0) put('h', [dx]);
    else if (dx === 0) put('v', [dy]);
    else put('l', [dx, dy]);
    x = nx;
    y = ty;
    ux = tx;
    uy = ty;
  };
  while (i < tokens.length) {
    const tk = tokens[i]!;
    if (/[a-zA-Z]/.test(tk)) {
      cmd = tk;
      i++;
      if (cmd === 'z' || cmd === 'Z') {
        // the closing piece may cross the edge too
        if (ux <= LIM !== usx <= LIM && usx !== ux) {
          const yi = r(uy + ((usy - uy) * (LIM - ux)) / (usx - ux));
          put('l', [r(LIM - x), r(yi - y)]);
        }
        out += 'z';
        last = 'z';
        ux = usx;
        uy = usy;
        x = sx;
        y = sy;
        continue;
      }
    }
    const lower = cmd.toLowerCase();
    const n = ARGS[lower]!;
    const a = tokens.slice(i, i + n).map(Number);
    i += n;
    const rel = cmd === lower;
    const px = (k: number): number => r(rel ? ux + a[k]! : a[k]!);
    const py = (k: number): number => r(rel ? uy + a[k]! : a[k]!);
    if (lower === 'h') lineTo(px(0), uy);
    else if (lower === 'v') lineTo(ux, r(rel ? uy + a[0]! : a[0]!));
    else if (lower === 'l') lineTo(px(0), py(1));
    else if (lower === 'm') {
      const tx = px(0);
      const ty = py(1);
      put('m', [r(cx(tx) - x), r(ty - y)]);
      ux = usx = tx;
      uy = usy = ty;
      x = sx = cx(tx);
      y = sy = ty;
      cmd = rel ? 'l' : 'L';
    } else if (lower === 'a') {
      const tx = px(5);
      const ty = py(6);
      const nx = cx(tx);
      // the two flags need no separator (SVG path grammar): `a5 5 0 1110 0`
      put('a', [a[0]!, a[1]!, a[2]!]);
      const dy = num(ty - y);
      out += ` ${a[3] ? 1 : 0}${a[4] ? 1 : 0}${num(nx - x)}${dy.startsWith('-') ? '' : ' '}${dy}`;
      last = 'a+';
      x = nx;
      y = ty;
      ux = tx;
      uy = ty;
    } else {
      // curves: control and end points held at the edge (only ever the last units of a crown or a billow)
      const vals: number[] = [];
      for (let k = 0; k < n; k += 2) vals.push(r(cx(px(k)) - x), r(py(k + 1) - y));
      put(lower, vals);
      const tx = px(n - 2);
      const ty = py(n - 1);
      x = cx(tx);
      y = ty;
      ux = tx;
      uy = ty;
    }
  }
  return out;
}

/* ============================== colours as CSS ============================== */
/**
 * A colour: a palette key becomes its token; an expression (`var(…)`, a keyword) stays. Only ever called with literals
 * and expressions built in this file, never with outside data.
 */
export function tok(h: string): string {
  return /^(var\(|color-mix\(|url\(|white$|black$|none$|currentColor$)/.test(h)
    ? h
    : `var(--scene-${h})`;
}
/** The colour expressions of one scene, each declared once (`--c0` …) on the `<svg>`. */
export class Book {
  vars: Record<string, string> = {};
  private memo = new Map<string, string>();
  ref(expr: string): string {
    let v = this.memo.get(expr);
    if (!v) {
      const name = `--c${this.memo.size}`;
      this.vars[name] = expr;
      v = `var(${name})`;
      this.memo.set(expr, v);
    }
    return v;
  }
  /** `a` blended toward `b` by `t` (0 = a, 1 = b): the mockup's `mix`. */
  mix(a: string, b: string, t: number): string {
    if (t <= 0) return tok(a);
    if (t >= 1) return tok(b);
    return this.ref(`color-mix(in srgb, ${tok(a)}, ${tok(b)} ${f(t * 100)}%)`);
  }
  /**
   * The mockup's `greyOf` (0.3 R + 0.59 G + 0.11 B): a precomputed `--scene-grey-<token>` – no relative colour
   * syntax, which older Safari and WebViews lack. Only palette tokens are greyed (`lit` is affine, so a mix is lit
   * part by part).
   */
  grey(c: string): string {
    if (!/^[a-z0-9-]+$/.test(c)) throw new Error(`grey of a token only: ${c}`);
    return tok(`grey-${c}`);
  }
}

/** Elements of a scene's markup (A11Y §4 counts `svg.querySelectorAll('*')`; the `<svg>` itself is the component's). */
export const countElements = (inner: string): number => (inner.match(/<[a-zA-Z]/g) ?? []).length;

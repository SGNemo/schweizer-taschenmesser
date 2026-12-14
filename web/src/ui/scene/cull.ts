/**
 * Culling for a crop (living scenes, package 1, CONCEPT-KIT §2): every drawn part declares its extent – here read from
 * its own geometry (a path's points, a circle's centre and radius, a rect's box) – and a part whose box does not meet
 * the crop is not emitted. Parts that cannot be measured safely stay: anything with a `transform` of its own or under a
 * transformed group, `<use>`, everything inside `<defs>`, clip paths, masks and gradients, and anything with an `id`
 * (it may be referenced). A group left empty by the culling goes too, unless it carries an `id`.
 */

/** `[x, y, w, h]` in scene units. */
export type ViewBox = readonly [number, number, number, number];

/** Units added round the crop, so a stroke or a soft edge just outside still shows. */
export const CULL_MARGIN = 6;

const MEASURED = new Set(['path', 'circle', 'ellipse', 'rect', 'line']);
const OPAQUE = new Set([
  'defs',
  'clipPath',
  'mask',
  'linearGradient',
  'radialGradient',
  'pattern',
  'symbol',
  'filter',
]);
const ARGS: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, q: 4, t: 2, c: 6, s: 4, a: 7, z: 0 };

type Bounds = [number, number, number, number]; // x0, y0, x1, y1

function attrsOf(tag: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of tag.matchAll(/([a-zA-Z:-]+)="([^"]*)"/g)) out[m[1]!] = m[2]!;
  return out;
}

/** The box of a path's data: every end and control point; an arc also its radii round its end points. */
export function pathBounds(d: string): Bounds | null {
  const t = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g);
  if (!t) return null;
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  let cmd = '';
  let i = 0;
  const b: Bounds = [Infinity, Infinity, -Infinity, -Infinity];
  const put = (px: number, py: number, pad = 0) => {
    b[0] = Math.min(b[0], px - pad);
    b[1] = Math.min(b[1], py - pad);
    b[2] = Math.max(b[2], px + pad);
    b[3] = Math.max(b[3], py + pad);
  };
  while (i < t.length) {
    if (/[a-zA-Z]/.test(t[i]!)) {
      cmd = t[i++]!;
      if (cmd === 'z' || cmd === 'Z') {
        x = sx;
        y = sy;
        continue;
      }
    }
    const lower = cmd.toLowerCase();
    const n = ARGS[lower];
    if (n === undefined || n === 0) return null;
    let a: number[];
    if (lower === 'a') {
      // the two flags may be written without separators (`a5 5 0 1110 0`): split them off digit by digit
      a = [];
      while (a.length < 7 && i < t.length && !/[a-zA-Z]/.test(t[i]!)) {
        const tk = t[i]!;
        if ((a.length === 3 || a.length === 4) && /^[01]\d/.test(tk)) {
          a.push(Number(tk[0]));
          t[i] = tk.slice(1);
          continue;
        }
        a.push(Number(tk));
        i++;
      }
    } else {
      a = t.slice(i, i + n).map(Number);
      i += n;
    }
    if (a.length < n || a.some((v) => !Number.isFinite(v))) return null;
    const rel = cmd === lower;
    const ox = rel ? x : 0;
    const oy = rel ? y : 0;
    if (lower === 'h') x = ox + a[0]!;
    else if (lower === 'v') y = oy + a[0]!;
    else if (lower === 'a') {
      const ex = ox + a[5]!;
      const ey = oy + a[6]!;
      const r = Math.max(Math.abs(a[0]!), Math.abs(a[1]!));
      put(x, y, r);
      put(ex, ey, r);
      x = ex;
      y = ey;
    } else {
      for (let k = 0; k < n; k += 2) put(ox + a[k]!, oy + a[k + 1]!);
      x = ox + a[n - 2]!;
      y = oy + a[n - 1]!;
    }
    put(x, y);
    if (lower === 'm') {
      sx = x;
      sy = y;
      cmd = rel ? 'l' : 'L';
    }
  }
  return Number.isFinite(b[0]) ? b : null;
}

/** Boxes of paths already measured (a picture drawn again for a new box culls the same paths); see `compactPath`. */
const measured = new Map<string, Bounds | null>();
const MEASURED_MAX = 5000;

function pathBox(d: string): Bounds | null {
  const hit = measured.get(d);
  if (hit !== undefined) return hit;
  const b = pathBounds(d);
  if (measured.size >= MEASURED_MAX) measured.clear();
  measured.set(d, b);
  return b;
}

function boundsOf(name: string, a: Record<string, string>): Bounds | null {
  const n = (k: string) => Number(a[k] ?? 0);
  if (name === 'path') return a.d ? pathBox(a.d) : null;
  if (name === 'circle')
    return [n('cx') - n('r'), n('cy') - n('r'), n('cx') + n('r'), n('cy') + n('r')];
  if (name === 'ellipse')
    return [n('cx') - n('rx'), n('cy') - n('ry'), n('cx') + n('rx'), n('cy') + n('ry')];
  if (name === 'rect') return [n('x'), n('y'), n('x') + n('width'), n('y') + n('height')];
  if (name === 'line')
    return [
      Math.min(n('x1'), n('x2')),
      Math.min(n('y1'), n('y2')),
      Math.max(n('x1'), n('x2')),
      Math.max(n('y1'), n('y2')),
    ];
  return null;
}

/** True when the part's box meets the crop (with the margin). */
const meets = (b: Bounds, v: ViewBox, m: number): boolean =>
  b[2] >= v[0] - m && b[0] <= v[0] + v[2] + m && b[3] >= v[1] - m && b[1] <= v[1] + v[3] + m;

interface Frame {
  open: string;
  name: string;
  body: string;
  /** Inside a transform, defs or an id: nothing below is culled. */
  keep: boolean;
}

/**
 * The markup without the parts that lie wholly outside `view` (scene units). Pure; markup without a crop is never
 * passed here, so the weather head stays exactly as it was.
 */
export function cullMarkup(markup: string, view: ViewBox, margin = CULL_MARGIN): string {
  const root: Frame = { open: '', name: '', body: '', keep: false };
  const stack: Frame[] = [root];
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)((?:\s+[a-zA-Z_:][-a-zA-Z0-9_:.]*="[^"]*")*)\s*(\/?)>/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(markup))) {
    const top = stack[stack.length - 1]!;
    top.body += markup.slice(last, m.index);
    last = re.lastIndex;
    const [tag, closing, name, attrs, selfClose] = m;
    if (closing) {
      // a closing tag without its opening one (never written by the kit): give the markup back as it came
      if (stack.length < 2) return markup;
      const done = stack.pop()!;
      const parent = stack[stack.length - 1]!;
      // an empty group (everything in it culled) goes, unless something may point at it
      const empty = done.name === 'g' && done.body === '' && !/\sid="/.test(done.open);
      if (!empty || done.keep) parent.body += `${done.open}${done.body}</${done.name}>`;
      continue;
    }
    const a = attrsOf(attrs ?? '');
    const keep = top.keep || 'transform' in a || 'id' in a || OPAQUE.has(name!);
    if (selfClose) {
      if (!keep && MEASURED.has(name!)) {
        const b = boundsOf(name!, a);
        if (b && !meets(b, view, margin)) continue;
      }
      top.body += tag;
      continue;
    }
    stack.push({ open: tag, name: name!, body: '', keep });
  }
  stack[stack.length - 1]!.body += markup.slice(last);
  // unbalanced markup (never written by the kit): give it back as it came
  return stack.length === 1 ? root.body : markup;
}

/** The top-level elements of a markup string (balanced tags), in order. */
function topLevel(markup: string): string[] {
  const out: string[] = [];
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)(?:\s+[a-zA-Z_:][-a-zA-Z0-9_:.]*="[^"]*")*\s*(\/?)>/g;
  let depth = 0;
  let start = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(markup))) {
    if (m[1]) {
      if (--depth === 0) out.push(markup.slice(start, re.lastIndex));
    } else if (m[3]) {
      if (depth === 0) out.push(m[0]);
    } else if (depth++ === 0) start = m.index;
  }
  return out;
}

const refsIn = (markup: string): Set<string> =>
  new Set([...markup.matchAll(/(?:url\(#|href="#)([^)"]+)/g)].map((m) => m[1]!));

/**
 * The `<defs>` a culled crop still uses: a gradient, clip or tile whose id nothing points at any more (its part was
 * culled) is left out; defs pointing at defs are followed.
 */
export function pruneDefs(defs: string, used: string): string {
  const items = topLevel(defs).map((el) => ({ el, id: /\sid="([^"]+)"/.exec(el)?.[1] }));
  const need = refsIn(used);
  let grew = true;
  while (grew) {
    grew = false;
    for (const it of items)
      if (it.id && need.has(it.id))
        for (const r of refsIn(it.el))
          if (!need.has(r)) {
            need.add(r);
            grew = true;
          }
  }
  return items
    .filter((it) => !it.id || need.has(it.id))
    .map((it) => it.el)
    .join('');
}

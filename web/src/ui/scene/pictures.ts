import type { SceneState } from '@/core/weather/scene';
import { skyKey } from '@/core/weather/scene';
import { sceneSvg, skyOffsets, type LayerCtx, type SceneSvg } from '@/ui/weather-scene/draw';
import type { ViewBox } from './cull';
import { SPOT_ORDER, type Spot, type SpotId, type SpotVars } from './spots';
import { spotCtx } from './spotCtx';
import { el, f, tok } from './svg';
import { isUpright, LAND, upBodyAt, viewFor, viewUp } from './view';

/**
 * The crop's width in px as `xMaxYMax slice` shows it: the larger of the two scales (a box taller than the crop's
 * shape scales by its height), so rain and wind keep their px size. No box: the default.
 */
export function slicePx(crop: ViewBox, box: readonly [number, number]): number | undefined {
  if (!(box[0] > 0 && box[1] > 0)) return undefined;
  return Math.max(box[0] / crop[2], box[1] / crop[3]) * crop[2];
}

/** One spot's things, wrapped for the module layer (`data-spot`). */
export function spotLayer<V extends SpotVars>(
  id: SpotId | 'test',
  spot: Spot<V>,
  vars: V,
  ctx: LayerCtx,
  prev?: V,
  form: 'wide' | 'upright' = 'wide',
): string {
  const at = form === 'upright' ? ' data-form="upright"' : '';
  return `<g data-spot="${id}"${at}>${spot.layer(vars, spotCtx(ctx, form), prev)}</g>`;
}

/**
 * A spot's scene for a picture box `[w, h]` px (CONCEPT-KIT §4): the crop `viewFor` of the landscape under the shared
 * sky, the spot's things in the module layer, everything outside the crop culled, rain and wind in the picture's
 * scale, no text side (`quietX` far left), never moving. The box's own shape picks the form (pictures round 2): from
 * 1.6 high to 1 wide on a spot with `up` is upright (`viewUp`, the body in the middle of its sky), every lower box the
 * built crop.
 */
export function spotScene<V extends SpotVars>(
  sky: SceneState,
  id: SpotId | 'test',
  spot: Spot<V>,
  vars: V,
  box: readonly [number, number],
  o: { prev?: V; idPrefix?: string } = {},
): SceneSvg {
  const form = isUpright(spot.up, box) ? 'upright' : 'wide';
  const crop = form === 'upright' ? viewUp(spot.up!, box) : viewFor(spot, box);
  return sceneSvg(
    { ...sky, motion: false },
    {
      crop,
      cropPx: slicePx(crop, box),
      quietX: -2000,
      ...(form === 'upright' ? { bodyAt: upBodyAt(crop) } : {}),
      idPrefix: o.idPrefix ?? `sp${id}`,
      layer: (ctx) => spotLayer(id, spot, vars, ctx, o.prev, form),
    },
  );
}

/** The panorama's view (00-common "Panorama"): desktop the right 1240 units; phone the right part at scale 0.52. */
export const PANORAMA = {
  desktopUnits: 1240,
  phoneK: 0.52,
  quietShare: 1 / 3,
  /** The head's text (greeting, date, weather line) on the desktop: the left third, the upper 62 % of the picture. */
  textHeight: 0.62,
} as const;

/** The text's box on the desktop panorama, scene units: no star in it (A11Y §2). The phone carries no text. */
export function panoramaTextBox(view: ViewBox): ViewBox {
  return [view[0], view[1], view[2] * PANORAMA.quietShare, view[3] * PANORAMA.textHeight];
}

export function panoramaView(box: readonly [number, number], phone: boolean): ViewBox {
  const [w, h] = box[0] > 0 && box[1] > 0 ? box : phone ? [412, 168] : [1240, 240];
  // desktop: the right 1240 units, and on wider content one unit per px (up to the whole landscape), so the picture
  // always keeps 240 units of height – sky above the summits, as in the mockup
  const vw = phone
    ? Math.min(LAND.W, w / PANORAMA.phoneK)
    : Math.min(LAND.W, Math.max(PANORAMA.desktopUnits, w));
  const k = w / vw;
  const vh = Math.min(LAND.H + 200, h / k);
  return [Math.round(LAND.W - vw), Math.round(LAND.H - vh), Math.round(vw), Math.round(vh)];
}

/** What the panorama draws for one spot: the spot and the vars of every module picture placed there. */
export interface PanoramaPart {
  id: SpotId;
  spot: Spot<SpotVars>;
  vars: SpotVars;
  prev?: SpotVars;
}

/**
 * The panorama "Mein Tag" (CONCEPT-HOME §3): the landscape in one `<svg>` with every module's things at their spot,
 * back to front in the mockup's order. With the stubs of package 1 it is the plain landscape. Desktop: the quiet
 * third at the left keeps the head's text; phone: no text on it.
 */
export function panoramaScene(
  sky: SceneState,
  parts: readonly PanoramaPart[],
  box: readonly [number, number],
  phone: boolean,
  idPrefix = 'pano',
  aurora?: string,
): SceneSvg {
  const view = panoramaView(box, phone);
  // the body at the mockup's fixed spot (cards.js `panorama`): right of the text, left of the tools, in the sky
  const bodyAt: readonly [number, number] = phone
    ? [Math.round(view[0] + view[2] * 0.8), view[1] + 44]
    : [Math.round(view[0] + view[2] * 0.62), view[1] + 46];
  const ordered = [...parts].sort((a, b) => SPOT_ORDER.indexOf(a.id) - SPOT_ORDER.indexOf(b.id));
  const drawn = sceneSvg(
    { ...sky, motion: false },
    {
      crop: view,
      cropPx: slicePx(view, box),
      quietX: phone ? -2000 : Math.round(view[0] + view[2] * PANORAMA.quietShare),
      textBox: phone ? undefined : panoramaTextBox(view),
      bodyAt,
      idPrefix,
      layer: ordered.length
        ? (ctx) => ordered.map((p) => spotLayer(p.id, p.spot, p.vars, ctx, p.prev)).join('')
        : undefined,
    },
  );
  const dark = !(sky.phase === 'day' || sky.phase === 'golden');
  return aurora ? withPanoramaAurora(drawn, aurora, view, phone, dark, idPrefix) : drawn;
}

/**
 * The music's aurora in the panorama's sky (modules/extras.md "Musik": "in the panorama the same ribbons hang in the
 * sky while music plays"): the three ribbons of the sky tile in the upper part of the view, behind sun, moon and the
 * massif, as a faint veil (maintainer: not loud on the overview): no rays, no blur, high in the sky. On the desktop they
 * keep right of the head's text (its quiet third stays plain sky, A11Y §2). A tone other than a token or `#rrggbb` draws none.
 */
function withPanoramaAurora(
  drawn: SceneSvg,
  tone: string,
  view: ViewBox,
  phone: boolean,
  dark: boolean,
  idp: string,
): SceneSvg {
  if (!AURORA_TONE.test(tone)) return drawn;
  const [vx, vy, vw, vh] = view;
  // desktop: from the end of the quiet third on, with the ribbons' own 4 % overhang kept out of the text
  const x0 = phone ? vx : vx + vw * PANORAMA.quietShare + vw * 0.05;
  const w = vx + vw - x0;
  // the upper 45 %: high in the sky, away from the things of the day
  const h = vh * 0.45;
  const vars: Record<string, string> = { ...drawn.vars };
  const behind = auroraRibbons(tone, [x0, vy, w, h], dark, `${idp}-au`, vars, true);
  // behind sun and moon (the tile's rule); without a body (overcast) before the first layer after the sky
  const bi = drawn.inner.indexOf('data-layer="body"');
  const at =
    bi >= 0 ? bi : drawn.inner.indexOf('data-layer=', drawn.inner.indexOf('data-layer="sky"') + 1);
  const gi = at < 0 ? -1 : drawn.inner.lastIndexOf('<g', at);
  const inner =
    gi < 0
      ? drawn.inner.replace(/<\/g>$/, `${behind}</g>`)
      : drawn.inner.slice(0, gi) + behind + drawn.inner.slice(gi);
  return { ...drawn, vars, inner };
}

/** A colour `[r, g, b]` (0 … 255) as `#rrggbb` – how a module hands the kit a tone through its vars (no text). */
export function rgbHex(rgb: readonly number[]): string | undefined {
  if (rgb.length !== 3 || !rgb.every((n) => Number.isFinite(n))) return undefined;
  return `#${rgb
    .map((n) =>
      Math.max(0, Math.min(255, Math.round(n)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

/** A box in px inside a picture: `[x, y, w, h]`. */
export type PxBox = readonly [number, number, number, number];

export interface TileOptions {
  /** The body keeps to this share of the tile's width (clock: the right 40 %, `[0.6, 1]`). */
  bodyZone?: readonly [number, number];
  /** The text's box in px inside the tile: the body's disc and glow stay out of it, or the body is left out. */
  textBox?: PxBox;
  /** A colour expression (the cover's tone, music): three ribbons of aurora behind the body. */
  aurora?: string;
  /** No moon, day or night (music, maintainer 2026-11-29): the sun keeps its place, the night sky has no body. */
  noMoon?: boolean;
  /** The stars of a dark sky, which "Schlicht" leaves out (music: "Himmel mit Sternen"). */
  stars?: boolean;
  idPrefix?: string;
}

/** What an aurora tone may be. */
export const AURORA_TONE = /^(var\(--[a-z0-9-]+\)|#[0-9a-f]{6})$/i;

/** The sky tile's crop height and body radius (mockup `tile`). */
export const TILE = { vh: 120, minW: 96, y: 30, r: 24, glow: 2 } as const;

interface TileSvg extends SceneSvg {
  /** Where the body stands in px inside the tile (centre and radius with its glow), or null. */
  bodyPx: { x: number; y: number; r: number } | null;
}

const meets = (c: { x: number; y: number; r: number }, b: PxBox): boolean => {
  const nx = Math.max(b[0], Math.min(c.x, b[0] + b[2]));
  const ny = Math.max(b[1], Math.min(c.y, b[1] + b[3]));
  return (c.x - nx) ** 2 + (c.y - ny) ** 2 < c.r ** 2;
};

/**
 * A sky tile (mockup `tile`, clock and music): the weather's level "Schlicht" (sky and body) over a two-tone ridge
 * along the foot. The body stands whole inside the tile within `bodyZone`; its disc and glow never touch the text's
 * box (A11Y §2) – where they would, the body is left out. Aurora: three ribbons in the given tone behind the body.
 */
export function tileScene(
  sky: SceneState,
  box: readonly [number, number],
  o: TileOptions = {},
): TileSvg {
  const [bw, bh] = box[0] > 0 && box[1] > 0 ? box : [72, 80];
  const h = TILE.vh;
  const w = Math.min(LAND.W, Math.max(TILE.minW, (h * bw) / bh));
  // the crop ends at the landscape's right edge (x 1600), where its sky ends: a crop past it left an undrawn strip at a
  // wide tile's right edge, a crop short of it let the sky's shapes reach past the tile (layout boxes beyond a page
  // edge). "Schlicht" draws sky and body only, placed by the tile, so the crop's place shows nowhere
  const v: ViewBox = [LAND.W - w, TILE.y, w, h];
  const s: SceneState = {
    ...sky,
    level: 'plain',
    motion: false,
    cond: 'clear',
    cover: 0,
    thunder: 0,
    fog: 0,
    veil: false,
    ...(o.noMoon
      ? {
          dayMoon: false,
          body: sky.body.kind === 'moon' ? { kind: 'none', t: sky.body.t } : sky.body,
        }
      : {}),
  };
  const t = s.body.t ?? 0.5;
  const r = TILE.r;
  const z = o.bodyZone ?? [0, 1];
  const zx = v[0] + w * z[0];
  const zw = w * (z[1] - z[0]);
  const at: readonly [number, number] = [
    zx + r + (zw - 2 * r) * t,
    v[1] + h * 0.8 - r - (h * 0.8 - 2 * r - 6) * Math.sin(Math.PI * t),
  ];
  // xMidYMid slice: the scale that fills the box, the overflow split evenly
  const k = Math.max(bw / w, bh / h);
  const ox = (w * k - bw) / 2;
  const oy = (h * k - bh) / 2;
  let bodyPx: TileSvg['bodyPx'] =
    s.body.kind === 'none'
      ? null
      : { x: (at[0] - v[0]) * k - ox, y: (at[1] - v[1]) * k - oy, r: r * TILE.glow * k };
  const drawState: SceneState =
    bodyPx && o.textBox && meets(bodyPx, o.textBox)
      ? { ...s, body: { kind: 'none', t }, mode: '', dayMoon: false }
      : s;
  if (drawState !== s) bodyPx = null;
  const drawn = sceneSvg(drawState, {
    view: v,
    quietX: -2000,
    bodyAt: at,
    idPrefix: o.idPrefix ?? 'tile',
    stars: o.stars,
  });
  const key = skyKey(drawState);
  const stops = skyOffsets(key, drawState.theme);
  const low = tok(`sky-${key}-${stops.length - 1}`);
  const dark = !(drawState.phase === 'day' || drawState.phase === 'golden');
  const vars: Record<string, string> = { ...drawn.vars };
  const mix = (name: string, a: string, b: string, p: number): string => {
    vars[name] = `color-mix(in srgb, ${a}, ${b} ${f(p * 100)}%)`;
    return `var(${name})`;
  };
  const far = mix('--hz0', low, tok(dark ? 'horizon-far-night' : 'horizon-far'), dark ? 0.5 : 0.42);
  const near = mix(
    '--hz1',
    low,
    tok(dark ? 'horizon-near-night' : 'horizon-near'),
    dark ? 0.66 : 0.6,
  );
  const x0 = v[0];
  const y0 = v[1] + h;
  const ridge =
    el('path', {
      'data-part': 'horizon-far',
      fill: far,
      d: `M${f(x0)},${f(y0)}v${f(-h * 0.16)}l${f(w * 0.12)},${f(-h * 0.07)}l${f(w * 0.1)},${f(h * 0.05)}l${f(w * 0.14)},${f(-h * 0.12)}l${f(w * 0.1)},${f(h * 0.08)}l${f(w * 0.12)},${f(-h * 0.05)}l${f(w * 0.16)},${f(h * 0.06)}l${f(w * 0.12)},${f(-h * 0.09)}l${f(w * 0.14)},${f(h * 0.1)}v${f(h * 0.2)}Z`,
    }) +
    el('path', {
      'data-part': 'horizon-near',
      fill: near,
      d: `M${f(x0)},${f(y0)}v${f(-h * 0.07)}q${f(w * 0.25)},${f(-h * 0.06)} ${f(w * 0.5)},${f(-h * 0.01)}t${f(w * 0.5)},${f(-h * 0.02)}v${f(h * 0.12)}Z`,
    });
  let inner = drawn.inner;
  // the tone goes into a style var: only a token or a plain hex colour, never an expression from elsewhere
  if (o.aurora && AURORA_TONE.test(o.aurora)) {
    const behind = auroraRibbons(o.aurora, v, dark, o.idPrefix ?? 'tile', vars);
    // the ribbons hang behind sun and moon
    const bi = inner.indexOf('data-layer="body"');
    const gi = bi < 0 ? -1 : inner.lastIndexOf('<g', bi);
    inner =
      gi < 0
        ? inner.replace(/<\/g>$/, `${behind}</g>`)
        : inner.slice(0, gi) + behind + inner.slice(gi);
  }
  inner = inner.replace(/<\/g>$/, `${ridge}</g>`);
  return { ...drawn, vars, inner, bodyPx };
}

/** Aurora for a tile (mockup `tile` opts.aurora): three waving ribbons, bright at their lower edge, rays upward. */
function auroraRibbons(
  tone: string,
  v: ViewBox,
  dark: boolean,
  idp: string,
  vars: Record<string, string>,
  /**
   * The panorama: a faint veil – no rays, no blur filter and no group per ribbon (its ceiling is tight), long ribbons
   * that fade in and out at both ends.
   */
  panorama?: boolean,
): string {
  const [x0, y, w, h] = v;
  vars['--au0'] = `color-mix(in srgb, ${tone}, ${tok('aurora-1')} 38%)`;
  vars['--au1'] = tone;
  vars['--au2'] = `color-mix(in srgb, ${tone}, white 40%)`;
  // calm (maintainer, 2026-11-29: "not so loud, rather less on the overview"): a soft glow on the card, a faint veil
  // in the panorama
  const strong = panorama ? (dark ? 0.42 : 0.2) : dark ? 0.55 : 0.32;
  const fid = `${idp}-aub`;
  let defs = panorama
    ? ''
    : el(
        'filter',
        { id: fid, x: '-10%', y: '-10%', width: '120%', height: '120%' },
        el('feGaussianBlur', { stdDeviation: 1.6 }),
      );
  let out = '';
  const bands: readonly (readonly [number, number, number, number, number])[] = [
    [0.34, 0.1, 0.9, 0.34, 0],
    [0.5, 0.075, 1.5, 0.3, 2.1],
    [0.62, 0.06, 2.3, 0.24, 4],
  ];
  bands.forEach((c, i) => {
    // the panorama's ribbons are long: more, gentler steps, and they fade in and out at both ends (an open sky has no
    // tile edge to cut them)
    const soft = !!panorama;
    const n = soft ? 36 : 28;
    const lo: [number, number][] = [];
    const hi: [number, number][] = [];
    let rays = '';
    for (let j = 0; j <= n; j++) {
      const x = soft ? x0 + (w * j) / n : x0 - w * 0.04 + (w * 1.08 * j) / n;
      const fade = soft ? Math.sin((Math.PI * j) / n) ** 0.8 : 1;
      const yb =
        y +
        h * c[0] +
        h * c[1] * Math.sin((c[2] * 6.283 * j) / n + c[4]) +
        h * (soft ? 0.012 : 0.03) * Math.sin(5.1 * j + i);
      const hh =
        h *
        c[3] *
        fade *
        (soft
          ? 0.78 + 0.22 * Math.sin(0.9 * j + c[4] * 2 + i)
          : 0.62 + 0.38 * Math.sin(1.7 * j + c[4] * 2 + i));
      lo.push([x, yb]);
      hi.push([x, yb - hh]);
      if (j % 2 === 0 && fade > 0.15)
        rays += `M${f(x)},${f(yb)}v${f(-hh * (0.9 + 0.5 * (((j * 7 + i * 3) % 5) / 5)))}`;
    }
    const d = `M${lo.map((q) => `${f(q[0])},${f(q[1])}`).join('L')}L${hi
      .reverse()
      .map((q) => `${f(q[0])},${f(q[1])}`)
      .join('L')}Z`;
    const gid = `${idp}-aug${i}`;
    const col = `var(--au${i})`;
    defs += el(
      'linearGradient',
      {
        id: gid,
        gradientUnits: 'userSpaceOnUse',
        x1: 0,
        y1: f(y + h * (c[0] + c[1])),
        x2: 0,
        y2: f(y + h * (c[0] - c[1] - c[3])),
      },
      el('stop', { offset: 0, 'stop-color': col, 'stop-opacity': 0.78 * strong }) +
        el('stop', { offset: 0.35, 'stop-color': col, 'stop-opacity': 0.4 * strong }) +
        el('stop', { offset: 1, 'stop-color': col, 'stop-opacity': 0 }),
    );
    const rayPath = el('path', {
      d: rays,
      fill: 'none',
      stroke: `url(#${gid})`,
      'stroke-width': f(w * 0.012),
      'stroke-linecap': 'round',
    });
    out += panorama
      ? el('path', { d, fill: `url(#${gid})`, 'data-part': 'aurora' })
      : el(
          'g',
          { 'data-part': 'aurora', filter: `url(#${fid})` },
          el('path', { d, fill: `url(#${gid})` }) + rayPath,
        );
  });
  return `<defs>${defs}</defs>${out}`;
}

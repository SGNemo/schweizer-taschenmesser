import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { asShared } from '@/core/scene/sharedSky';
import type { Forecast } from '@/core/weather/api';
import { sceneOf, type SceneHour, type SceneState } from '@/core/weather/scene';
import { panoramaScene, panoramaTextBox, panoramaView } from '@/ui/scene/pictures';
import { G, sceneSvg, skyOffsets, type SceneSvg } from '@/ui/weather-scene/draw';

/**
 * Living scenes, package 2 (A11Y §2): greeting and date on the desktop panorama stand on plain sky in the sky's ink,
 * ≥ 4.5 : 1 for every sky key in both themes – measured as the weather head's text is (`contrastV2.test.ts`): the
 * ink against every tone that can lie under the quiet third (the sky's stops, the hazed far layers, the deck, fog).
 * The shared sky has no sky event, so the event skies are not walked. No star is drawn in the text's box.
 */
const css = readFileSync(resolve(__dirname, '../ui/tokens.css'), 'utf8');
function block(header: string): Record<string, string> {
  const start = css.indexOf(header);
  const open = css.indexOf('{', start);
  const close = css.indexOf('}', open);
  const out: Record<string, string> = {};
  for (const m of css.slice(open + 1, close).matchAll(/(--[\w-]+):\s*([^;]+);/g))
    out[m[1]!] = m[2]!.trim();
  return out;
}
const light = block(':root {\n  --font-sans');
const themes = { light, dark: { ...light, ...block(":root[data-theme='dark']") } } as const;

type RGB = [number, number, number];
const hexRgb = (h: string): RGB =>
  h
    .replace('#', '')
    .match(/../g)!
    .map((x) => parseInt(x, 16)) as RGB;
const lin = (c: number) =>
  c / 255 <= 0.03928 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4;
const lum = (c: RGB) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
const ratio = (a: RGB, b: RGB) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};
const mixRgb = (a: RGB, b: RGB, t: number): RGB => a.map((v, i) => v + (b[i]! - v) * t) as RGB;

/** Evaluates the scene's colour expressions: `var(--cN)`, `var(--scene-*)`, keywords, `color-mix`. */
function evaluator(vars: Record<string, string>, theme: 'light' | 'dark') {
  const t = themes[theme];
  const memo = new Map<string, RGB>();
  const ev = (x: string): RGB => {
    x = x.trim();
    const hit = memo.get(x);
    if (hit) return hit;
    let r: RGB;
    if (x === 'white') r = [255, 255, 255];
    else if (x === 'black') r = [0, 0, 0];
    else if (x.startsWith('#')) r = hexRgb(x);
    else if (x.startsWith('var(')) {
      const name = x.slice(4, -1);
      r = ev(
        vars[name] ??
          t[name] ??
          (() => {
            throw new Error(`unknown ${name}`);
          })(),
      );
    } else if (x.startsWith('color-mix(')) {
      const m = /^color-mix\(in srgb, (var\([^)]+\)|\w+), (var\([^)]+\)|\w+) ([\d.]+)%\)$/.exec(x)!;
      r = mixRgb(ev(m[1]!), ev(m[2]!), Number(m[3]) / 100);
    } else throw new Error(`cannot read ${x}`);
    const rounded = r.map((v) => Math.max(0, Math.min(255, Math.round(v)))) as RGB;
    memo.set(x, rounded);
    return rounded;
  };
  return ev;
}

const forecast = (night: boolean, time: string): Forecast => ({
  temp: 12,
  group: 'clear',
  time,
  now: { night },
  days: [
    {
      date: time.slice(0, 10),
      min: 8,
      max: 20,
      group: 'clear',
      rain: 0,
      sunrise: '05:20',
      sunset: '21:30',
    },
  ],
});
const MOON = { lit: 0.8, tilt: 30, alt: 35, az: 170, full: false, superMoon: false };
/** One state per sky key (the mockup's measure list) and the heaviest cases. */
const CASES: [string, string, SceneHour, Partial<SceneState>?][] = [
  ['day', '12:00', { code: 0, cloud: 5 }],
  ['heat', '12:00', { code: 0, temp: 32 }],
  ['golden', '20:50', { code: 0 }],
  ['dawn', '05:00', { code: 0, night: true }],
  ['dusk', '21:50', { code: 0, night: true }],
  ['overcast', '12:00', { code: 3, cloud: 95 }],
  ['drizzle', '12:00', { code: 53, cloud: 100 }],
  ['rain', '12:00', { code: 63, cloud: 100 }],
  ['storm', '12:00', { code: 95, mm: 4 }],
  ['snow', '12:00', { code: 73, cloud: 100, snowDepth: 0.1, temp: -2 }],
  ['fog', '12:00', { code: 45, vis: 800 }],
  ['dust', '12:00', { code: 0 }, { event: 'dust' }],
  ['eclipse-sky', '12:00', { code: 0 }, { event: 'solarTotal' }],
  ['night', '01:00', { code: 0, night: true }],
  ['night-full', '01:00', { code: 0, night: true }, { moon: { illum: 1, tilt: 0, size: 1.2 } }],
  ['night-overcast', '01:00', { code: 3, cloud: 95, night: true }],
  ['night-rain', '01:00', { code: 63, cloud: 100, night: true }],
  ['night-snow', '01:00', { code: 73, cloud: 100, night: true, temp: -2 }],
  ['night-fog', '01:00', { code: 45, vis: 800, night: true }],
  ['storm', '12:00', { code: 99, wind: 60, mm: 12 }], // storm 3 + hail + wind 3
  ['snow', '12:00', { code: 75, wind: 60, snowDepth: 0.3, temp: -3 }], // snow 3 + wind 3
  ['day', '12:00', { code: 2, cloud: 80, wind: 25 }], // broken cover (3)
  ['fog', '12:00', { code: 45, vis: 200 }], // fog 2
];
function stateOf(
  time: string,
  h: SceneHour,
  over: Partial<SceneState>,
  theme: 'light' | 'dark',
  season: 'summer' | 'winter',
): SceneState {
  const night = !!h.night;
  const date = season === 'winter' ? '2026-01-15' : '2026-07-02';
  const s = sceneOf({
    forecast: forecast(night, `${date}T${time}`),
    hour: { temp: 12, ...h, time: `${date}T${time}` },
    at: 0,
    nowMs: 0,
    lat: 47,
    theme,
    moon: night ? MOON : undefined,
  });
  const m = { ...s, ...over };
  if (over.event === 'solarTotal' || over.event === 'dust') m.eventAmount = 1;
  if (over.moon) m.body = { kind: 'moon', t: 0.5, alt: 40 };
  return m;
}

/** The tones under text: sky stops, the hazed stop of every far layer's gradient, the cloud sheets; translucent things over the sky's bottom. */
function tonesUnderText(
  d: SceneSvg,
  s: SceneState,
  theme: 'light' | 'dark',
  phone: boolean,
  quietX = 640,
  /** The right edge of the text, scene units (the head: the quiet edge; the card: 80 before it). */
  textX = quietX,
): { what: string; c: RGB }[] {
  const ev = evaluator(d.vars, theme);
  const out: { what: string; c: RGB }[] = [];
  const key = d.sky;
  skyOffsets(key, theme).forEach((_, i) =>
    out.push({ what: `sky ${i}`, c: ev(`var(--scene-sky-${key}-${i})`) }),
  );
  const bottom = ev(`var(--scene-sky-${key}-${skyOffsets(key, theme).length - 1})`);
  if (!phone) {
    // the quiet side: every far layer is a gradient whose first stops are its hazed tone
    for (const g of d.inner.matchAll(
      /<linearGradient x1="0" y1="0" x2="(\d+)" y2="0" gradientUnits="userSpaceOnUse" id="[^"]+"><stop offset="0" stop-color="([^"]+)"/g,
    ))
      out.push({ what: `hazed layer`, c: ev(g[2]!) });
  }
  // the deck's and the storm base's sheets run across the whole width
  for (const p of d.inner.matchAll(/<path d="[^"]+" fill="([^"]+)" data-part="deck"/g))
    out.push({ what: 'deck', c: ev(p[1]!) });
  // Fog bands start 80 units left of the quiet edge and fade in over 22 % of their width (draw.ts `fogBand`): at the
  // text column's right edge (the quiet edge) a band shows at that share of its opacity. The strongest band (0.6 in
  // fog 2) and, in fog 2, the veil (0.24, the same fade) over the sky's bottom.
  if (s.fog && !phone) {
    const q0 = quietX;
    const bx = q0 - 80;
    const fade = Math.max(0, Math.min(1, (textX - bx) / (G.W + 200 - q0) / 0.22));
    const fogC = ev(
      `color-mix(in srgb, var(--scene-sky-${key}-${skyOffsets(key, theme).length - 1}), white 55%)`,
    );
    let c = mixRgb(bottom, fogC, (s.fog >= 2 ? 0.6 : 0.5) * fade);
    if (s.fog >= 2) c = mixRgb(c, fogC, 0.24 * fade);
    out.push({ what: 'fog bands at the quiet edge', c });
  }
  return out;
}

const CASES_PANO = CASES.filter(([, , , over]) => !over?.event);
const BOX = [1240, 240] as const;
/** The overview's head and the cockpit's lower strip (2026-12-01): the same text on the same picture. */
const BOXES = [BOX, [1600, 152] as const];

describe('greeting and date on the panorama ≥ 4.5 : 1 (A11Y §2)', () => {
  for (const box of BOXES)
    for (const theme of ['light', 'dark'] as const)
      for (const season of ['summer', 'winter'] as const)
        it.each(CASES_PANO)(
          `%s (${theme}, ${season}, ${box.join('×')}) at %s %o`,
          (key, time, h, over = {}) => {
            const s = asShared(stateOf(time, h, over, theme, season));
            const d = panoramaScene(s, [], box, false);
            const view = panoramaView(box, false);
            const quietX = Math.round(view[0] + view[2] / 3);
            const ink = hexRgb(light[d.ink === 'light' ? '--ink-light' : '--ink-dark']!);
            for (const t of tonesUnderText(d, s, theme, false, quietX))
              expect(
                ratio(ink, t.c),
                `${key} ${theme} ${season} ${t.what} rgb(${t.c.join(',')})`,
              ).toBeGreaterThanOrEqual(4.5);
          },
        );
});

describe('the text box keeps plain sky', () => {
  it('draws no star inside it, and leaves the stars outside it as they were', () => {
    const night = asShared(stateOf('01:00', { code: 0, night: true }, {}, 'light', 'summer'));
    const view = panoramaView(BOX, false);
    // the arcs of the star circles (each circle is two `a` commands in the stars' paths)
    const stars = (o: Parameters<typeof sceneSvg>[1]) =>
      [...sceneSvg(night, o).inner.matchAll(/<g data-layer="stars">(.*?)<\/g>/g)]
        .flatMap((m) => [...m[1]!.matchAll(/ d="([^"]*)"/g)])
        .reduce((n, m) => n + (m[1]!.match(/a/g) ?? []).length, 0);
    const all = stars({ view, quietX: 600 });
    const kept = stars({ view, quietX: 600, textBox: panoramaTextBox(view) });
    expect(all).toBeGreaterThan(0);
    expect(kept).toBeLessThan(all);
    expect(stars({ view, quietX: 600, textBox: [0, -400, G.W, 1000] })).toBe(0);
  });
});

it('QA round 7: the overview head at 160 px keeps greeting and date ≥ 4.5 : 1', () => {
  const box = [1240, 160] as const;
  for (const theme of ['light', 'dark'] as const)
    for (const season of ['summer', 'winter'] as const)
      for (const [key, time, h, over = {}] of CASES_PANO) {
        const s = asShared(stateOf(time, h, over, theme, season));
        const d = panoramaScene(s, [], box, false);
        const view = panoramaView(box, false);
        const quietX = Math.round(view[0] + view[2] / 3);
        const ink = hexRgb(light[d.ink === 'light' ? '--ink-light' : '--ink-dark']!);
        for (const t of tonesUnderText(d, s, theme, false, quietX))
          expect(
            ratio(ink, t.c),
            `${key} ${theme} ${season} ${t.what} rgb(${t.c.join(',')})`,
          ).toBeGreaterThanOrEqual(4.5);
      }
});

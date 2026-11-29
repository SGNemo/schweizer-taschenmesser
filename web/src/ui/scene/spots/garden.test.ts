import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { PANORAMA_CEILING, pictureCost, SCENE_CEILING, withinCeiling } from '../budget';
import { panoramaScene, spotScene } from '../pictures';
import { viewFor } from '../view';
import { ring } from '../signs/ring';
import { skyGrid } from '../testing';
import {
  BUD,
  garden,
  GARDEN,
  growthOf,
  HALF,
  OPEN,
  type GardenPlant,
  type GardenVars,
} from './garden';

/** Living scenes, package 4: the garden (handoff 04-habits, 00-common "Every package proves"). */

const GRID = skyGrid();
const DAY = GRID.find((s) => s.phase === 'day' && s.cond === 'clear' && s.theme === 'light')!;
const NIGHT = GRID.find((s) => s.phase === 'night' && s.cond === 'clear' && s.theme === 'light')!;
const DUSK = GRID.find((s) => s.phase === 'dusk' && s.cond === 'clear' && s.theme === 'light')!;
const GOLDEN = GRID.find((s) => s.phase === 'golden' && s.cond === 'clear' && s.theme === 'light')!;
const RAIN = GRID.find((s) => s.phase === 'day' && s.cond === 'rain' && s.theme === 'light')!;
const BOX = [336, 269] as const;
const STRIP = [380, 112] as const;

const pl = (state: GardenPlant['state'], growth: GardenPlant['growth']): GardenPlant => ({
  state,
  growth,
});
const vars = (plants: GardenPlant[], allDone = false): GardenVars => ({
  plants,
  allDone,
  sign: [plants.filter((p) => p.state === OPEN).length, plants.length],
});

/** The seven states of modules/habits.md (the mockup's SEED_GOALS for "normal"). */
const STATES: Record<string, GardenVars> = {
  leer: vars([]),
  wenig: vars([pl(BUD, 0)]),
  normal: vars([pl(HALF, 2), pl(OPEN, 3), pl(BUD, 1), pl(BUD, 0)]),
  viel: vars(
    Array.from({ length: 10 }, (_, i) => pl(i % 3 === 0 ? OPEN : BUD, (i % 4) as 0 | 1 | 2 | 3)),
  ),
  besonders: vars([pl(OPEN, 2), pl(OPEN, 3), pl(OPEN, 1), pl(OPEN, 0)], true),
  // a rest day is no state of its own: a closed bud
  Pausentag: vars([pl(BUD, 2), pl(OPEN, 3), pl(BUD, 1)]),
  // no goal scheduled today: the plants of all goals as closed buds
  frei: vars([pl(BUD, 2), pl(BUD, 3), pl(BUD, 1), pl(BUD, 0)]),
};

/** How many shapes of a part are drawn: shapes of one colour share a path, `data-n` says how many it holds. */
const count = (markup: string, part: string): number =>
  [...markup.matchAll(/<[a-z]+ [^>]*>/g)]
    .map((m) => m[0])
    .filter((tag) => tag.includes(`data-part="${part}"`))
    .reduce((n, tag) => n + Number(/data-n="(\d+)"/.exec(tag)?.[1] ?? 1), 0);
/** Elements (not shapes) of a part. */
const elements = (markup: string, part: string): number =>
  markup.match(new RegExp(`data-part="${part}"`, 'g'))?.length ?? 0;
const layer = (v: GardenVars, sky = DAY, prev?: GardenVars) => ({
  inner: spotScene(sky, 'garden', garden, v, BOX, prev ? { prev } : {}).inner,
});

describe("garden: vars → parts (the module page's table as cases)", () => {
  it.each([
    // state, can + stick, stems, buds, cups (half), cores (open heads; a sprout's open day is a dot), butterflies
    ['leer', 1, 0, 0, 0, 0, 0],
    ['wenig', 0, 1, 0, 0, 0, 0],
    ['normal', 0, 4, 1, 1, 3, 0],
    ['viel', 0, 10, 6, 0, 5, 0],
    ['besonders', 0, 4, 0, 0, 5, 2],
    ['Pausentag', 0, 3, 2, 0, 3, 0],
    ['frei', 0, 4, 5, 0, 0, 0],
  ] as const)('%s', (name, can, stems, buds, cups, cores, butterflies) => {
    const { inner } = layer(STATES[name]!);
    expect(count(inner, 'bed')).toBe(1);
    expect(count(inner, 'stones')).toBe(1);
    expect(count(inner, 'can')).toBe(can);
    expect(count(inner, 'stick')).toBe(can);
    expect(count(inner, 'stem')).toBe(stems);
    expect(count(inner, 'bud')).toBe(buds);
    expect(count(inner, 'tip')).toBe(buds);
    expect(count(inner, 'cup')).toBe(cups);
    expect(count(inner, 'core')).toBe(cores);
    expect(count(inner, 'butterfly')).toBe(butterflies);
    expect(count(inner, 'lamp')).toBe(1);
    expect(inner.includes('data-on="1"')).toBe(name === 'besonders');
  });

  it('grows in four steps at 0 · 3 · 10 · 30 days', () => {
    expect([0, 2, 3, 9, 10, 29, 30, 400].map(growthOf)).toEqual([0, 0, 1, 1, 2, 2, 3, 3]);
    const leaves = [0, 1, 2, 3].map((g) => count(layer(vars([pl(BUD, g as 0)])).inner, 'leaf'));
    expect(leaves).toEqual([2, 4, 5, 5]);
    // the bush has three heads
    expect(count(layer(vars([pl(BUD, 3)])).inner, 'bud')).toBe(3);
  });

  it('draws at most twelve plants, in two rows from seven on', () => {
    const many = vars(Array.from({ length: 15 }, () => pl(BUD, 1)));
    expect(count(layer(many).inner, 'bud')).toBe(GARDEN.max);
    const six = layer(vars(Array.from({ length: 6 }, () => pl(BUD, 1)))).inner;
    const seven = layer(vars(Array.from({ length: 7 }, () => pl(BUD, 1)))).inner;
    // two rows: the back row's stems are thinner (k × 0.8), so the stems take two paths
    expect(elements(six, 'stem')).toBe(1);
    expect(elements(seven, 'stem')).toBe(2);
    expect(count(seven, 'stem')).toBe(7);
  });

  it('a count goal over its target is an open bloom, never bigger', () => {
    // the vars hold no count: the same state draws the same bloom
    expect(layer(vars([pl(OPEN, 2)])).inner).toBe(layer(vars([pl(OPEN, 2)])).inner);
  });

  it('lights the lantern at golden hour, dusk and night; butterflies by day', () => {
    const all = STATES.besonders!;
    for (const sky of [GOLDEN, DUSK, NIGHT]) {
      expect(count(layer(all, sky).inner, 'lamp-glow')).toBe(1);
      expect(count(layer(all, sky).inner, 'butterfly')).toBe(0);
    }
    expect(count(layer(all, DAY).inner, 'lamp-glow')).toBe(0);
    expect(count(layer(all, RAIN).inner, 'butterfly')).toBe(2);
  });

  it('draws nothing for vars that are no garden', () => {
    expect(garden.layer({} as never, {} as never)).toBe('');
  });
});

describe('garden: rule 3 – nothing shrinks or goes by time, a pause, a higher target or a deleted day', () => {
  const parts = ['bed', 'stones', 'leaf', 'bud', 'bloom', 'core', 'cup', 'tip'];
  const sum = (m: string) => parts.reduce((n, p) => n + count(m, p), 0);

  it(
    'the same vars draw the same parts under every sky (time alone changes no thing)',
    { timeout: 60_000 },
    () => {
      for (const [name, v] of Object.entries(STATES)) {
        const base = parts.map((p) => count(layer(v, DAY).inner, p));
        for (const sky of GRID.filter((_, i) => i % 23 === 0))
          expect(
            parts.map((p) => count(layer(v, sky).inner, p)),
            `${name} ${sky.phase} ${sky.cond}`,
          ).toEqual(base);
      }
    },
  );

  it('a growing plant never loses a leaf; an open thing has only its quiet form', () => {
    for (const g of [0, 1, 2] as const)
      expect(count(layer(vars([pl(BUD, (g + 1) as 1)])).inner, 'leaf')).toBeGreaterThanOrEqual(
        count(layer(vars([pl(BUD, g)])).inner, 'leaf'),
      );
    // an open (not yet done) goal: a bud with its tip, nothing more
    const open = layer(vars([pl(BUD, 2)])).inner;
    expect(count(open, 'bloom') + count(open, 'core') + count(open, 'cup')).toBe(0);
    expect(sum(open)).toBeGreaterThan(0);
  });
});

describe('garden: the one celebration (CONCEPT-KIT §6)', () => {
  it('the bloom that opened scales from its bud; the last one lights the lantern', () => {
    const before = vars([pl(OPEN, 2), pl(BUD, 2)]);
    const after = vars([pl(OPEN, 2), pl(OPEN, 2)], true);
    const { inner } = layer(after, NIGHT, before);
    expect(inner.match(/data-new="1"/g)).toHaveLength(2);
    const group = /<g data-new="1">(.*?)<\/g>/.exec(inner)![1]!;
    expect(count(group, 'bloom')).toBe(1);
    expect(count(group, 'core')).toBe(1);
    expect(/<g data-new="1">[^]*?lamp-glow/.test(inner)).toBe(true);
  });
  it('marks nothing without prev, nor for a bloom that closed', () => {
    expect(layer(STATES.besonders!, DAY).inner).not.toContain('data-new');
    expect(layer(vars([pl(BUD, 2)]), DAY, vars([pl(OPEN, 2)])).inner).not.toContain('data-new');
  });
});

describe('garden: cost (A11Y §4)', () => {
  it(
    'stays under the scene ceiling in every sky, card and strip, with twelve plants',
    { timeout: 60_000 },
    () => {
      let worst = { elements: 0, bytes: 0 };
      const twelve = vars(
        Array.from({ length: 12 }, (_, i) => pl(i % 2 ? OPEN : HALF, 3)),
        false,
      );
      for (const v of [...Object.values(STATES), twelve])
        for (const box of [
          BOX,
          STRIP,
          [340, 250] as const,
          [380, 120] as const,
          [768, 120] as const,
          [1099, 120] as const,
        ])
          for (const sky of GRID.filter((_, i) => i % 7 === 0 || i % 12 === 11)) {
            const c = pictureCost(spotScene(sky, 'garden', garden, v, box));
            worst = {
              elements: Math.max(worst.elements, c.elements),
              bytes: Math.max(worst.bytes, c.bytes),
            };
            expect(
              withinCeiling(c, SCENE_CEILING),
              `${box.join('×')} ${sky.phase} ${sky.cond}`,
            ).toBe(true);
          }
      if (process.env.SCENE_COST) console.log('garden worst', worst);
    },
  );
});

describe('garden: in the panorama (00-common 5a)', () => {
  it('draws the same parts there from the same vars, under its ceiling', () => {
    const v = STATES.normal!;
    const p = panoramaScene(
      DAY,
      [{ id: 'garden', spot: garden as never, vars: v }],
      [1240, 240],
      false,
    );
    const g = /<g data-spot="garden">(.*?)<\/g>/.exec(p.inner)![1]!;
    for (const part of ['stem', 'bud', 'bloom', 'cup', 'core', 'leaf'])
      expect(count(g, part), part).toBe(count(layer(v).inner, part));
    expect(withinCeiling(pictureCost(p), PANORAMA_CEILING)).toBe(true);
  });
});

describe('garden: no string in a picture (00-common 6)', () => {
  it('the vars of every state hold numbers and flags only', () => {
    for (const v of Object.values(STATES)) expect(JSON.stringify(v)).not.toMatch(/"[^"]*":"/);
  });
});

describe('ring: the fallback sign', () => {
  const html = (v: Parameters<typeof ring.render>[0]) => {
    const r = ring.render(v);
    return r ? renderToStaticMarkup(r) : null;
  };
  it('draws done of scheduled as an arc, a closed ring when all are done, only the track at none', () => {
    expect(html([0, 4])).toContain('data-part="track"');
    expect(html([0, 4])).not.toContain('data-part="arc"');
    expect(html([1, 4])).toMatch(/<path[^>]*data-part="arc"/);
    expect(html([4, 4])).toMatch(/<circle[^>]*stroke-width="4.4"[^>]*data-part="arc"/);
    expect(html([9, 4])).toMatch(/<circle[^>]*data-part="arc"/);
    expect(html([0, 0])).not.toContain('data-part="arc"');
  });
  it("keeps the card's mark for anything but a pair", () => {
    expect(html(null)).toBeNull();
    expect(html(3)).toBeNull();
    expect(html([1])).toBeNull();
  });
  it('stays under the sign ceiling and draws in the module hue', () => {
    const m = html([3, 5])!;
    expect(m.match(/<(svg|circle|path)/g)!.length).toBeLessThanOrEqual(24);
    expect(m).not.toMatch(/#[0-9a-f]{3,6}/i);
    expect(m).toContain('currentColor');
  });
  it('the hue stands off the plain card ≥ 3:1 in both themes (A11Y §3)', () => {
    const css = readFileSync(resolve(__dirname, '../../tokens.css'), 'utf8');
    const val = (header: string, name: string): string => {
      const start = css.indexOf(header);
      const block = css.slice(css.indexOf('{', start), css.indexOf('}', start));
      return new RegExp(`${name}:\\s*(#[0-9a-f]{6})`, 'i').exec(block)![1]!;
    };
    const lum = (hex: string) =>
      hex
        .slice(1)
        .match(/../g)!
        .map((h) => parseInt(h, 16) / 255)
        .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
        .reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i]!, 0);
    const ratio = (a: string, b: string) => {
      const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
      return (hi! + 0.05) / (lo! + 0.05);
    };
    for (const header of [':root {\n  --font-sans', ":root[data-theme='dark']"])
      expect(
        ratio(val(header, '--mod-violet'), val(header, '--surface-raised')),
        header,
      ).toBeGreaterThanOrEqual(3);
  });
});

describe('garden: the lantern in a phone strip (follow-up, 2026-11-29)', () => {
  it('shows the lantern on its post in every strip and card crop', () => {
    for (const box of [STRIP, [364, 112], [412, 112], [380, 120], BOX, [340, 250]] as const) {
      const v = viewFor(garden, box);
      // the lantern's cap top (y 263) and its post (x 1482 … 1488) lie inside the crop
      expect(v[1], box.join('×')).toBeLessThanOrEqual(263);
      expect(v[0], box.join('×')).toBeLessThanOrEqual(1482);
    }
  });
});

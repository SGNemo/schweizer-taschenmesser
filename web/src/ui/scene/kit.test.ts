import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { defaultScene } from '@/core/weather/scene';
import { G, sceneSvg } from '@/ui/weather-scene/draw';
import {
  pictureCost,
  PANORAMA_CEILING,
  SCENE_CEILING,
  TILE_AURORA_CEILING,
  TILE_CEILING,
  withinCeiling,
} from './budget';
import { cullMarkup, pathBounds, pruneDefs } from './cull';
import { panoramaScene, panoramaView, spotScene, tileScene } from './pictures';
import { SPOTS, SPOT_ORDER, type SpotId } from './spots';
import { testSpot, type TestVars } from './spots/testSpot';
import { skyGrid } from './testing';
import { LAND, MAX_R, viewFor } from './view';

const tokenCss = readFileSync(resolve(__dirname, '../tokens.css'), 'utf8');
const GRID = skyGrid();
const BOX = [336, 269] as const; // the overview card's picture (A11Y §4)
const parts = (markup: string, part: string): number =>
  (markup.match(new RegExp(`data-part="${part}"`, 'g')) ?? []).length;

describe('viewFor (00-common "Crop")', () => {
  it('takes the span as the width, caps the shape at 0.8 high to 1 wide and stands on the landscape foot', () => {
    expect(viewFor({ span: [1470, 1596], minHeight: 46 }, [336, 600])).toEqual([
      1470, 219, 126, 101,
    ]);
    expect(viewFor({ span: [1470, 1596], minHeight: 46 }, [300, 150])).toEqual([
      1470, 257, 126, 63,
    ]);
    expect(viewFor({ span: [1470, 1596], minHeight: 46 })[3]).toBe(Math.round(126 * MAX_R));
    for (const box of [
      [336, 269],
      [412, 112],
      [340, 900],
      [1200, 120],
    ] as const) {
      const v = viewFor(SPOTS.garden, box);
      expect(v[1] + v[3]).toBe(LAND.H);
      expect(v[3] / v[2]).toBeLessThanOrEqual(MAX_R + 0.01);
    }
  });
  it('widens a strip lower than the spot needs to the left, keeping the right edge', () => {
    // a 412 × 60 strip: 0.146 high → 18 units, below the wire's 88
    const v = viewFor(SPOTS.wire, [412, 60]);
    expect(v[3]).toBe(88);
    expect(v[0] + v[2]).toBe(1004);
    expect(v[2]).toBeGreaterThan(1004 - 856);
  });
});

describe('the registries (package 1: every id of the round as a stub)', () => {
  it('has every spot, and a stub draws nothing yet: an empty module layer', () => {
    expect(Object.keys(SPOTS).sort()).toEqual(['camp', 'garden', 'lake', 'party', 'way', 'wire']);
    expect([...SPOT_ORDER].sort()).toEqual(Object.keys(SPOTS).sort());
    // the spots still stubs (a module package removes its own id when it fills the spot; package 7: camp, party, wire)
    const STUBS: readonly SpotId[] = ['lake', 'garden'];
    for (const id of STUBS) {
      const s = spotScene(GRID[0]!, id, SPOTS[id] as never, {} as never, BOX);
      // an empty group is culled like any part outside: nothing of the module is drawn
      expect(s.inner).not.toContain('data-layer="module"');
      expect(s.inner).not.toContain(`data-spot="${id}"`);
    }
  });
});

describe('a crop (CONCEPT-KIT §2: culling, the module layer, rain in the picture scale)', () => {
  const vars: TestVars = { n: 5, done: 2 };
  it("leaves out every part outside the crop and keeps the spot's things inside it", () => {
    const s = spotScene(GRID[0]!, 'test', testSpot, vars, BOX);
    expect(parts(s.inner, 'post')).toBe(5);
    expect(parts(s.inner, 'flag')).toBe(2);
    expect(parts(s.inner, 'far')).toBe(0);
    expect(s.viewBox).toBe(viewFor(testSpot, BOX).join(' '));
  });
  it(
    'draws fewer elements than the whole landscape and stays under the scene ceiling in every sky',
    { timeout: 60_000 },
    () => {
      let worst = { elements: 0, bytes: 0 };
      for (const [i, sky] of GRID.entries()) {
        const crop = spotScene(sky, 'test', testSpot, vars, BOX);
        const cost = pictureCost(crop);
        if (i % 5 === 0)
          expect(cost.elements).toBeLessThan(
            pictureCost(sceneSvg(sky, { view: viewFor(testSpot, BOX), quietX: -2000 })).elements,
          );
        expect(withinCeiling(cost, SCENE_CEILING), `${sky.phase} ${sky.cond} ${sky.theme}`).toBe(
          true,
        );
        worst = {
          elements: Math.max(worst.elements, cost.elements),
          bytes: Math.max(worst.bytes, cost.bytes),
        };
      }
      // every spot's crop (empty stubs: the landscape alone) and at a strip on the phone
      for (const id of SPOT_ORDER)
        for (const box of [BOX, [412, 112]] as const)
          for (const sky of GRID.filter((_, i) => i % 4 === 0))
            expect(
              withinCeiling(
                pictureCost(spotScene(sky, id, SPOTS[id] as never, {} as never, box)),
                SCENE_CEILING,
              ),
              `${id} ${box.join('×')} ${sky.phase} ${sky.cond}`,
            ).toBe(true);
      expect(worst.elements).toBeLessThanOrEqual(SCENE_CEILING.elements);
      if (process.env.SCENE_COST) console.log('worst crop', worst);
    },
  );
  it('draws the module layer after the land and before precipitation and wind', () => {
    const rain = GRID.find((s) => s.cond === 'rain' && s.wind === 3 && s.phase === 'day')!;
    const s = spotScene(rain, 'test', testSpot, vars, BOX);
    const mod = s.inner.indexOf('data-layer="module"');
    expect(mod).toBeGreaterThan(s.inner.indexOf('data-layer="ridgeNear"'));
    expect(mod).toBeLessThan(s.inner.indexOf('data-layer="precip"'));
    expect(mod).toBeLessThan(s.inner.indexOf('data-layer="wind"'));
  });
  it('keeps rain marks in px: thinner in scene units by the picture scale, and fewer for a small picture', () => {
    const rain = GRID.find((s) => s.cond === 'rain' && s.phase === 'day' && s.wind === 0)!;
    const width = (box: readonly [number, number]) => {
      const s = spotScene(rain, 'test', testSpot, vars, box);
      const m = /stroke-width="([\d.]+)"[^>]*data-part="rain"/.exec(s.inner);
      return Number(m![1]);
    };
    const k = BOX[0] / viewFor(testSpot, BOX)[2];
    // the head's 1.9 px stroke at intensity 3
    expect(width(BOX)).toBeCloseTo(1.9 / k, 1);
    const count = (box: readonly [number, number]) =>
      (spotScene(rain, 'test', testSpot, vars, box).inner.match(/data-part="rain"[^>]*/)?.[0] ?? '')
        .length;
    expect(count([168, 134])).toBeLessThanOrEqual(count(BOX));
  });
  it('never moves and draws no sky event, whatever the state says', () => {
    const s = spotScene(
      { ...GRID[0]!, motion: true, event: 'rainbow', eventAmount: 1 },
      'test',
      testSpot,
      vars,
      BOX,
    );
    expect(s.inner).not.toContain('sc-drift');
    expect(s.inner).not.toContain('sc-fall');
  });
  it('uses tokens only, and every token it names exists (a missing grey would draw black)', () => {
    for (const sky of GRID.filter((_, i) => i % 7 === 0)) {
      const s = spotScene(sky, 'test', testSpot, vars, BOX);
      expect(s.inner).not.toMatch(/="#[0-9a-f]{3,6}"/i);
      const all = s.inner + Object.values(s.vars).join(' ');
      for (const m of all.matchAll(/var\(--scene-([^)]*)\)/g))
        expect(tokenCss, m[0]).toContain(`--scene-${m[1]}:`);
    }
  });
  it('marks the one new thing against the vars drawn before (the celebration), never on the first drawing', () => {
    const first = spotScene(GRID[0]!, 'test', testSpot, { n: 5, done: 3 }, BOX);
    expect(first.inner).not.toContain('data-new');
    const next = spotScene(GRID[0]!, 'test', testSpot, { n: 5, done: 3 }, BOX, {
      prev: { n: 5, done: 2 },
    });
    expect(next.inner.match(/data-new/g)).toHaveLength(1);
  });
});

describe('the defs of a crop', () => {
  it('define every gradient, clip and tile the crop points at (pruneDefs keeps what is used)', () => {
    for (const sky of GRID.filter((_, i) => i % 6 === 0)) {
      for (const p of [
        spotScene(sky, 'test', testSpot, { n: 3, done: 1 }, BOX),
        panoramaScene(sky, [], [1240, 240], false),
      ]) {
        const defs = p.inner.slice(0, p.inner.indexOf('</defs>'));
        const ids = new Set([...defs.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
        for (const m of p.inner.matchAll(/(?:url\(#|href="#)([^)"]+)/g))
          expect(ids.has(m[1]!), `${sky.phase} ${sky.cond}: #${m[1]}`).toBe(true);
      }
    }
  });
  it('keeps a gradient whose attributes hold digits (x1, y1)', () => {
    expect(
      pruneDefs(
        '<linearGradient id="g" x1="0" y1="0"><stop offset="0"/></linearGradient>',
        '<path fill="url(#g)"/>',
      ),
    ).toBe('<linearGradient id="g" x1="0" y1="0"><stop offset="0"/></linearGradient>');
  });
});

describe('cullMarkup', () => {
  it('gives unbalanced markup back unchanged instead of failing', () => {
    expect(cullMarkup('<path d="M0,0h1"/></g></g>', [0, 0, 10, 10])).toBe(
      '<path d="M0,0h1"/></g></g>',
    );
  });
  it("reads a path's box from absolute and relative commands and arcs", () => {
    expect(pathBounds('M10,20l5,5h10v-30z')).toEqual([10, -5, 25, 25]);
    expect(pathBounds('M0,0a5 5 0 1110 0')).toEqual([-5, -5, 15, 5]);
  });
  it('drops parts outside, keeps parts inside, defs, ids and transformed groups, and empty groups go', () => {
    const m =
      '<defs><path id="a" d="M0,0h1"/></defs><g data-layer="x"><path d="M0,0h5"/></g>' +
      '<g transform="translate(5 5)"><path d="M0,0h5"/></g><g id="t"><circle cx="0" cy="0" r="1"/></g>' +
      '<rect x="100" y="100" width="10" height="10"/>';
    const out = cullMarkup(m, [90, 90, 40, 40], 0);
    expect(out).toContain('<defs><path id="a" d="M0,0h1"/></defs>');
    expect(out).not.toContain('data-layer="x"');
    expect(out).toContain('<g transform="translate(5 5)"><path d="M0,0h5"/></g>');
    expect(out).toContain('<g id="t"><circle cx="0" cy="0" r="1"/></g>');
    expect(out).toContain('<rect x="100"');
  });
});

describe('the panorama (CONCEPT-HOME §3)', () => {
  it(
    'is the plain landscape with the stubs, under its ceiling, in one svg, on desktop and phone',
    { timeout: 60_000 },
    () => {
      for (const sky of GRID)
        for (const [box, phone] of [
          [[1240, 240], false],
          [[412, 168], true],
        ] as const) {
          // a mark at every spot (the stubs draw nothing): the order and the ceiling with the things in place
          const p = panoramaScene(
            sky,
            [...SPOT_ORDER].reverse().map((id) => ({
              id,
              spot: {
                ...SPOTS[id],
                layer: () => `<path data-part="mark" d="M${SPOTS[id].span[0]},300h8v8h-8Z"/>`,
              },
              vars: {},
            })),
            box,
            phone,
          );
          expect(
            withinCeiling(pictureCost(p), PANORAMA_CEILING),
            `${sky.phase} ${sky.cond} ${phone}`,
          ).toBe(true);
          // back to front in the mockup's order
          const order = [...p.inner.matchAll(/data-spot="([a-z]+)"/g)].map((m) => m[1] as SpotId);
          expect(order).toEqual(SPOT_ORDER);
        }
    },
  );
  it('shows the right 1240 units on desktop and the right part at scale 0.52 on the phone', () => {
    expect(panoramaView([1240, 240], false)).toEqual([360, 80, 1240, 240]);
    // a lower strip (the cockpit's) keeps the middle of the 240-unit band, not only the foreground
    expect(panoramaView([1600, 152], false)).toEqual([0, 124, 1600, 152]);
    // the overview's head on a content wider than the landscape stays anchored at the bottom
    expect(panoramaView([2000, 240], false)).toEqual([0, 128, 1600, 192]);
    const v = panoramaView([412, 168], true);
    expect(v[0] + v[2]).toBe(LAND.W);
    expect(v[2]).toBe(Math.round(412 / 0.52));
  });
  it('keeps a scaled desktop crop in its box ratio, in whole units (panorama-resize spec: 0.2 %)', () => {
    // the overview's head at 1440 px with the sidebar open: 1112 px – before, 1240 × 178 units (0.24 % off)
    expect(panoramaView([1112, 160], false)).toEqual([356, 111, 1244, 179]);
    for (let w = 900; w <= 2400; w += 7)
      for (const h of [120, 152, 160, 240]) {
        const v = panoramaView([w, h], false);
        if (v[3] >= LAND.H + 200) continue;
        expect(Math.abs(v[2] / v[3] / (w / h) - 1), `${w}×${h}`).toBeLessThan(0.001);
        expect(v[0] + v[2], `${w}×${h}`).toBe(LAND.W);
        expect(v[2], `${w}×${h}`).toBeGreaterThanOrEqual(1240);
      }
  });
});

describe('a sky tile (mockup `tile`, A11Y §2 and §4)', () => {
  const sky = {
    ...defaultScene('light', 6),
    body: { kind: 'sun' as const, t: 0.5 },
    mode: 'clear' as const,
  };
  it('is sky, body and a two-tone ridge, under 30 elements; with aurora under 44', () => {
    for (const box of [
      [162, 120],
      [220, 120],
      [363, 120],
    ] as const) {
      const t = tileScene(sky, box, { bodyZone: [0.6, 1] });
      expect(parts(t.inner, 'horizon-far')).toBe(1);
      expect(parts(t.inner, 'horizon-near')).toBe(1);
      expect(t.inner).toContain('data-layer="body"');
      expect(withinCeiling(pictureCost(t), TILE_CEILING)).toBe(true);
      const night = tileScene(
        {
          ...sky,
          phase: 'night',
          body: { kind: 'moon', t: 0.5, alt: 40 },
          moon: { illum: 0.8, tilt: -90, size: 1 },
        },
        box,
        { aurora: 'var(--hue-orchid)' },
      );
      expect(parts(night.inner, 'aurora')).toBe(3);
      expect(withinCeiling(pictureCost(night), TILE_AURORA_CEILING)).toBe(true);
      // the ribbons hang behind the body
      expect(night.inner.indexOf('data-part="aurora"')).toBeLessThan(
        night.inner.indexOf('data-layer="body"'),
      );
    }
  });
  it('keeps a wide tile inside the landscape (no undrawn strip at its right edge)', () => {
    for (const box of [
      [162, 80],
      [386, 89],
      [455, 85],
      [918, 85],
      [2400, 60],
    ] as const) {
      const [x, , w] = tileScene(sky, box).viewBox.split(' ').map(Number) as [
        number,
        number,
        number,
      ];
      expect(x).toBeGreaterThanOrEqual(0);
      // ends where the sky ends: nothing of the scene reaches past the tile's right edge
      expect(x + w).toBeCloseTo(1600, 1);
    }
  });
  it('draws aurora only for a token or a hex tone', () => {
    const night = { ...sky, phase: 'night' as const };
    expect(tileScene(night, [220, 120], { aurora: '#a98be0' }).inner).toContain(
      'data-part="aurora"',
    );
    expect(tileScene(night, [220, 120], { aurora: 'red;background:url(x)' }).inner).not.toContain(
      'data-part="aurora"',
    );
  });
  it('keeps the body in its zone and out of the text box, else leaves it out', () => {
    const t = tileScene(sky, [220, 120], { bodyZone: [0.6, 1] });
    expect(t.bodyPx!.x).toBeGreaterThan(220 * 0.6 - 1);
    const clear = tileScene(sky, [220, 120], { bodyZone: [0.6, 1], textBox: [12, 12, 100, 60] });
    expect(clear.inner).toContain('data-layer="body"');
    const over = tileScene(sky, [220, 120], { bodyZone: [0.6, 1], textBox: [12, 12, 200, 100] });
    expect(over.inner).not.toContain('data-layer="body"');
    expect(over.bodyPx).toBeNull();
  });
});

it("the kit draws in the weather's landscape (its size is the weather's)", () => {
  expect([G.W, G.H]).toEqual([LAND.W, LAND.H]);
});

it('every manifest picture names a spot and a sign the kit knows (runtime twin of check:modules)', async () => {
  const { allManifests } = await import('@/core/modules/registry');
  const { SIGNS } = await import('./signs');
  for (const m of allManifests)
    for (const w of m.widgets) {
      if (!w.picture) continue;
      if (w.picture.spot) expect(Object.keys(SPOTS), `${m.id}:${w.id}`).toContain(w.picture.spot);
      if (w.picture.sign) expect(Object.keys(SIGNS), `${m.id}:${w.id}`).toContain(w.picture.sign);
      if (w.picture.own) expect(`${m.id}:${w.id}`).toBe('weather:today');
    }
});

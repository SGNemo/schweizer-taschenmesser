import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { SceneState } from '@/core/weather/scene';
import { pictureCost, PANORAMA_CEILING, SCENE_CEILING, withinCeiling } from '../budget';
import { panoramaScene, spotScene } from '../pictures';
import { ticks } from '../signs/ticks';
import { skyGrid } from '../testing';
import { lake, LAKE_MAX, type LakeVars } from './lake';

/**
 * Package 6 – the lake (handoff/06-todos, modules/todos.md): which parts are drawn for which count under which sky,
 * the celebration, the ceilings, the panorama, the sign and its contrast. 00-common "Every package proves" 1, 3, 4,
 * 4a, 5a, 6.
 */
const GRID = skyGrid();
const BOX = [336, 269] as const; // the overview card's picture
const STRIP = [380, 112] as const; // a one-column card, the phone
const parts = (markup: string, part: string): number =>
  (markup.match(new RegExp(`data-part="${part}"`, 'g')) ?? []).length;
const sky = (phase: SceneState['phase'], cond: SceneState['cond'], theme = 'light'): SceneState =>
  GRID.find((s) => s.phase === phase && s.cond === cond && s.theme === theme && s.wind === 0)!;

const SKIES = {
  day: sky('day', 'clear'),
  golden: sky('golden', 'clear'),
  dusk: sky('dusk', 'clear'),
  clearNight: sky('night', 'clear'),
  overcastNight: sky('night', 'overcast'),
  rain: sky('day', 'rain'),
} as const;
type SkyName = keyof typeof SKIES;
/** How many shapes a part draws: same-colour shapes share one path, one sub-path (`M`/`m`) each. */
const shapes = (markup: string, part: string): number =>
  [...markup.matchAll(new RegExp(`<path d="([^"]+)"[^>]*data-part="${part}"`, 'g'))].reduce(
    (n, m) => n + (m[1]!.match(/[Mm]/g) ?? []).length,
    0,
  );
/** How many stars the figure joins: its path's coordinate pairs (the markup is minified, relative commands). */
const figureStars = (m: string): number => {
  const d = /<path d="([^"]+)"[^>]*data-part="figure"/.exec(m)?.[1] ?? '';
  return (d.match(/-?\d*\.?\d+/g) ?? []).length / 2;
};
const draw = (s: SceneState, done: number, box: readonly [number, number] = BOX, prev?: LakeVars) =>
  spotScene(s, 'lake', lake, { done }, box, { prev }).inner;

/** Lanterns from golden hour on; stars only under a sky that shows them. */
const LANTERNS: Record<SkyName, boolean> = {
  day: false,
  golden: true,
  dusk: true,
  clearNight: true,
  overcastNight: true,
  rain: false,
};
const STARS: Record<SkyName, boolean> = {
  day: false,
  golden: false,
  dusk: true, // the mockup's `dark` holds at dusk: a clear dusk shows the figure
  clearNight: true,
  overcastNight: false,
  rain: false,
};

describe('the lake: vars → parts (the states 0, 1, 2, 7, 12 under every sky of the acceptance)', () => {
  for (const name of Object.keys(SKIES) as SkyName[])
    for (const done of [0, 1, 2, 7, 12]) {
      const boats = Math.min(LAKE_MAX, done);
      it(`${name}, ${done} ticked: ${boats} boats`, () => {
        for (const box of [BOX, STRIP]) {
          const m = draw(SKIES[name], done, box);
          expect(shapes(m, 'hull')).toBe(boats);
          expect(shapes(m, 'sail')).toBe(boats);
          expect(shapes(m, 'jib')).toBe(boats);
          expect(shapes(m, 'wake')).toBe(boats);
          expect(shapes(m, 'lantern')).toBe(LANTERNS[name] ? boats : 0);
          expect(shapes(m, 'lantern-mirror')).toBe(LANTERNS[name] ? boats : 0);
          const stars = STARS[name] ? boats : 0;
          expect(parts(m, 'star-glow')).toBe(stars);
          // the figure and its mirror: drawn in the card and in the strip alike
          expect(parts(m, 'done-stars')).toBe(stars ? 1 : 0);
          expect(parts(m, 'done-stars-mirror')).toBe(stars ? 1 : 0);
          expect(parts(m, 'figure')).toBe(stars > 1 ? 1 : 0);
          expect(parts(m, 'figure-mirror')).toBe(stars > 1 ? 1 : 0);
          if (done === 0) expect(m).not.toContain('data-layer="module"');
        }
      });
    }
  it('a clear night with seven: the whole figure, seven stars joined by six lines', () => {
    const m = draw(SKIES.clearNight, 7);
    expect(figureStars(m)).toBe(7);
  });
  it('no stars in fog, snow or rain at night, and none under a cover of three or more', () => {
    for (const cond of ['fog', 'rain', 'snow', 'partly', 'overcast'] as const) {
      const s = GRID.find((g) => g.phase === 'night' && g.cond === cond)!;
      expect(parts(draw(s, 5), 'star-glow'), cond).toBe(0);
    }
  });
});

describe('rule 3: nothing for what is open, nothing taken away by time', () => {
  it(
    'the boats are the same in every sky of the grid (time alone moves only light, lanterns and stars)',
    { timeout: 60_000 },
    () => {
      for (const s of GRID) expect(shapes(draw(s, 4), 'hull')).toBe(4);
    },
  );
  it('draws no part beyond the count – no empty place, no outline of the figure ahead', () => {
    for (const s of [SKIES.day, SKIES.clearNight])
      for (let done = 0; done <= 9; done++) {
        const m = draw(s, done);
        const n = Math.min(LAKE_MAX, done);
        expect(shapes(m, 'hull')).toBe(n);
        expect(parts(m, 'figure')).toBe(s === SKIES.clearNight && n > 1 ? 1 : 0);
        if (s === SKIES.clearNight && n > 1) {
          expect(figureStars(m)).toBe(n);
        }
      }
  });
  it('the eighth thing changes nothing in the picture', () => {
    expect(draw(SKIES.clearNight, 8)).toBe(draw(SKIES.clearNight, 7));
    expect(draw(SKIES.day, 40)).toBe(draw(SKIES.day, 7));
  });
});

describe('the celebration: the new boat sails in, at night its star lights with it', () => {
  it('marks nothing on the first drawing, the new boat against the drawing before', () => {
    expect(draw(SKIES.day, 3)).not.toContain('data-new');
    const m = draw(SKIES.day, 3, BOX, { done: 2 });
    // hull, sail, jib, wake of the third boat
    expect(m.match(/data-new="sail"/g)).toHaveLength(4);
    expect(m).not.toContain('data-new="1"');
  });
  it('at night the boat brings its lantern and its star (glow, star, mirror)', () => {
    const m = draw(SKIES.clearNight, 3, BOX, { done: 2 });
    expect(m.match(/data-new="sail"/g)).toHaveLength(7);
    expect(m.match(/data-new="1"/g)).toHaveLength(3);
  });
  it('un-ticking and a new day mark nothing (the boat leaves without animation)', () => {
    expect(draw(SKIES.clearNight, 2, BOX, { done: 3 })).not.toContain('data-new');
    expect(draw(SKIES.day, 0, BOX, { done: 5 })).not.toContain('data-new');
    expect(draw(SKIES.day, 7, BOX, { done: 7 })).not.toContain('data-new');
    // beyond seven nothing new arrives
    expect(draw(SKIES.day, 9, BOX, { done: 8 })).not.toContain('data-new');
  });
});

describe('cost, tokens and the panorama', () => {
  const tokenCss = readFileSync(resolve(__dirname, '../../tokens.css'), 'utf8');
  it(
    'stays under the scene ceiling in every sky with seven boats, in the card and in the strip',
    { timeout: 60_000 },
    () => {
      for (const s of GRID)
        for (const box of [BOX, STRIP]) {
          const d = spotScene(s, 'lake', lake, { done: 7 }, box);
          expect(
            withinCeiling(pictureCost(d), SCENE_CEILING),
            `${s.phase} ${s.cond} ${s.theme}`,
          ).toBe(true);
        }
    },
  );
  it('uses tokens only, and every token it names exists', () => {
    for (const s of Object.values(SKIES)) {
      const d = spotScene(s, 'lake', lake, { done: 7 }, BOX);
      expect(d.inner).not.toMatch(/="#[0-9a-f]{3,6}"/i);
      for (const m of (d.inner + Object.values(d.vars).join(' ')).matchAll(
        /var\(--scene-([^)]*)\)/g,
      ))
        expect(tokenCss, m[0]).toContain(`--scene-${m[1]}:`);
    }
  });
  it('shows the same things in the panorama, from the same vars, under its ceiling', () => {
    for (const phone of [false, true]) {
      const box = phone ? ([412, 168] as const) : ([1240, 240] as const);
      const with7 = panoramaScene(
        SKIES.clearNight,
        [{ id: 'lake', spot: lake as never, vars: { done: 7 } }],
        box,
        phone,
      ).inner;
      expect(shapes(with7, 'hull')).toBe(7);
      expect(parts(with7, 'star-glow')).toBe(7);
      expect(withinCeiling(pictureCost(with7), PANORAMA_CEILING)).toBe(true);
      // "Bild zeigen" off: the module is not among the panorama's parts
      expect(shapes(panoramaScene(SKIES.clearNight, [], box, phone).inner, 'hull')).toBe(0);
    }
  });
});

describe('the sign `ticks` (the today card with up to three ticks)', () => {
  it('draws 0 … 3 ticks for 0 … 3+ things, nothing for no value', () => {
    for (const [v, n] of [
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
      [7, 3],
    ] as const) {
      const html = renderToStaticMarkup(ticks.render(v)!);
      expect((html.match(/data-part="tick"/g) ?? []).length).toBe(n);
      expect(html).toContain('currentColor');
    }
    expect(ticks.render(null)).toBeNull();
    expect(ticks.render([1, 2])).toBeNull();
  });
  it('the module hue stands ≥ 3:1 on the card in both themes (A11Y §3)', () => {
    const css = readFileSync(resolve(__dirname, '../../tokens.css'), 'utf8');
    const all = (name: string) =>
      [...css.matchAll(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, 'gi'))].map((m) => m[1]!);
    const lum = (hex: string) => {
      const c = [1, 3, 5]
        .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
      return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
    };
    const ratio = (a: string, b: string) => {
      const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
      return (x! + 0.05) / (y! + 0.05);
    };
    const hue = all('mod-moss');
    const card = all('surface-raised');
    expect(ratio(hue[0]!, card[0]!)).toBeGreaterThanOrEqual(3); // light
    expect(ratio(hue[1]!, card[1]!)).toBeGreaterThanOrEqual(3); // dark
  });
});

describe('the sail arrival (scene.module.css)', () => {
  const css = readFileSync(resolve(__dirname, '../scene.module.css'), 'utf8');
  it('moves by transform and opacity only, under 0.7 s, and stops with less motion', () => {
    const sail = /@keyframes sail \{([\s\S]*?)\n\}/.exec(css)?.[1] ?? '';
    expect(sail).toContain('translate(-70px, 0)');
    for (const prop of sail.matchAll(/^\s*([a-z-]+):/gm))
      expect(['opacity', 'transform']).toContain(prop[1]);
    // it only renames the kit's arrival (600 ms, ease-out); the reduce rules come after it and win
    expect(css.indexOf("[data-new='sail']")).toBeLessThan(css.indexOf('prefers-reduced-motion'));
    expect(css).toMatch(
      /\.celebrate :global\(\[data-new='sail'\]\) \{\s*animation-name: sail;\s*\}/,
    );
  });
});

describe('the picture slot on the phone (home/Pictures.module.css)', () => {
  it('keeps the slot a positioned box, so the drawing stays inside the strip and never covers the card', () => {
    const css = readFileSync(resolve(__dirname, '../../../home/Pictures.module.css'), 'utf8');
    const slotRules = [...css.matchAll(/\[data-card-picture\][^{]*\{([^}]*)\}/g)].map((m) => m[1]!);
    expect(slotRules.length).toBeGreaterThan(0);
    for (const body of slotRules) expect(body).not.toMatch(/position:\s*static/);
  });
});

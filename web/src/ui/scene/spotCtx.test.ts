import { describe, expect, it } from 'vitest';
import type { SceneState } from '@/core/weather/scene';
import { sceneSvg } from '@/ui/weather-scene/draw';
import { spotCtx } from './spotCtx';
import type { SpotCtx } from './spots/types';
import { skyGrid } from './testing';

/** The full landscape with a layer that keeps the spot context it was given. */
function drawWith(sky: SceneState): { inner: string; X: SpotCtx } {
  let X: SpotCtx | undefined;
  const { inner } = sceneSvg(sky, {
    layer: (ctx) => {
      X = spotCtx(ctx);
      // ask for every colour, as a spot would
      void [X.C.meadow, X.C.water, X.C.waterHi, X.C.smoke];
      return '';
    },
  });
  return { inner, X: X! };
}

/** The value of `attr` on every element with `data-part="<part>"` outside the module layer. */
function attrsOf(inner: string, part: string, attr: string): string[] {
  const re = new RegExp(`<[a-z]+[^>]*data-part="${part}"[^>]*>`, 'g');
  return (inner.match(re) ?? []).flatMap((tag) => {
    const m = new RegExp(`\\s${attr}="([^"]+)"`).exec(tag);
    return m ? [m[1]!] : [];
  });
}

/** Every sky of the grid and the dry meadow of a hot day, each drawn once for all tests (a full landscape each). */
let drawnOnce: { sky: SceneState; inner: string; X: SpotCtx }[] | undefined;
const drawnSkies = () => {
  if (!drawnOnce) {
    const grid = skyGrid();
    drawnOnce = [
      ...grid,
      ...grid.filter((s) => s.cond === 'clear').map((s) => ({ ...s, heat: true })),
    ].map((sky) => ({ sky, ...drawWith(sky) }));
  }
  return drawnOnce;
};
// about 300 full landscapes: slow on a busy runner (as kit.test.ts's grid)
const SLOW = 60_000;

describe("the spot context (package 1b: what the mockup's X gives a spot)", () => {
  it(
    "gives the landscape's own colours (X.C): the same expressions the ground, lake, glitter and smoke use",
    () => {
      const seen = { meadow: 0, water: 0, waterHi: 0, smoke: 0 };
      for (const { sky, inner, X } of drawnSkies()) {
        const tag = `${sky.theme} ${sky.phase} ${sky.cond} heat=${sky.heat}`;
        if (!sky.snowCover)
          for (const v of attrsOf(inner, 'ground', 'fill')) {
            expect(v, tag).toBe(X.C.meadow);
            seen.meadow++;
          }
        for (const v of attrsOf(inner, 'lake', 'fill'))
          if (v !== X.C.water) expect(sky.snowCover || sky.frost, tag).toBeTruthy();
          else seen.water++;
        for (const part of ['glitter', 'ripples'])
          for (const v of attrsOf(inner, part, 'stroke')) {
            expect(v, tag).toBe(X.C.waterHi);
            seen.waterHi++;
          }
        for (const v of attrsOf(inner, 'smoke', 'fill')) {
          expect(v, tag).toBe(X.C.smoke);
          seen.smoke++;
        }
      }
      // every colour was seen in use, so the checks above did check something
      for (const [k, n] of Object.entries(seen)) expect(n, k).toBeGreaterThan(0);
    },
    SLOW,
  );

  it(
    'says whether rain or snow falls (X.s.falling) exactly when the landscape draws precipitation',
    () => {
      for (const { sky, inner, X } of drawnSkies()) {
        const precip = inner.includes('data-layer="precip"');
        expect(X.falling !== '', `${sky.phase} ${sky.cond}`).toBe(precip);
        if (precip) expect(X.falling).toBe(/snow/i.test(sky.cond) ? 'snow' : 'rain');
      }
    },
    SLOW,
  );

  it('gives a palette colour unlit (X.PAL.c) and keeps the layer context as it was', () => {
    const { X } = drawWith(skyGrid()[0]!);
    expect(X.tok('star')).toBe('var(--scene-star)');
    expect(X.tok('thing-lamp')).toBe('var(--scene-thing-lamp)');
    expect(typeof X.lit).toBe('function');
    expect(X.view).toHaveLength(4);
  });
});

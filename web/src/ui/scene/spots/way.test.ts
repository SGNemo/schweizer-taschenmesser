import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, expectTypeOf, it } from 'vitest';
import type { SceneState } from '@/core/weather/scene';
import { pictureCost, PANORAMA_CEILING, SCENE_CEILING, withinCeiling } from '../budget';
import { panoramaScene, spotScene } from '../pictures';
import { skyGrid } from '../testing';
import type { SpotVars } from './types';
import { sidesOf, way, WAY_MAX, type CairnSize, type WayVars } from './way';

/**
 * Package 3 – the way (handoff/03-planner, modules/planner.md): which parts are drawn for which vars under which sky,
 * the cairns' four heights, the fire of the evening and of the closed day, the celebration, the ceilings, the
 * panorama. 00-common "Every package proves" 1, 2, 4, 4a, 5a, 6.
 */
const GRID = skyGrid();
const BOX = [336, 269] as const; // a card's picture
const ROOM = [520, 200] as const; // the room's right column on the desktop
const PHONE = [380, 96] as const; // the room on the phone
const STRIP = [380, 112] as const;
const BOXES = [BOX, ROOM, PHONE, STRIP] as const;
const parts = (markup: string, part: string): number =>
  (markup.match(new RegExp(`data-part="${part}"`, 'g')) ?? []).length;
/** Stones per layer: the counts of `data-stones` on every stone path (settled and new). */
const level = (m: string, j: number): number =>
  [...m.matchAll(/data-stones="([^"]+)"/g)].reduce((n, x) => n + Number(x[1]!.split(' ')[j]), 0);
/** Cairns per height: those with ≥ s stones minus those with ≥ s + 1. */
const bySize = (m: string): number[] =>
  [1, 2, 3, 4].map((s) => level(m, s - 1) - (s < 4 ? level(m, s) : 0));
const sky = (phase: SceneState['phase'], cond: SceneState['cond'] = 'clear', theme = 'light') =>
  GRID.find((s) => s.phase === phase && s.cond === cond && s.theme === theme && s.wind === 0)!;
const DAY = sky('day');
const NIGHT = sky('night');
const GOLDEN = sky('golden');
const cairns = (sizes: readonly CairnSize[]) =>
  sizes.map((size, i) => ({ at: (i + 1) / (sizes.length + 1), size }));
const vars = (o: Partial<WayVars> = {}): WayVars => ({
  cairns: [],
  now: 0.4,
  evening: false,
  closed: false,
  ...o,
});
const draw = (s: SceneState, v: WayVars, box: readonly [number, number] = BOX, prev?: WayVars) =>
  spotScene(s, 'way', way, v, box, { prev }).inner;

describe('the way: vars → parts (modules/planner.md "Variables")', () => {
  it('nothing done by day: the way, the cold fireplace and the walker – no cairn, no fire', () => {
    for (const box of BOXES) {
      const m = draw(DAY, vars(), box);
      expect(parts(m, 'way')).toBe(1);
      expect(parts(m, 'fire-stones')).toBe(1);
      expect(parts(m, 'fire-logs')).toBe(1);
      expect(parts(m, 'walker')).toBe(1);
      expect(parts(m, 'walker-sitting')).toBe(0);
      expect(parts(m, 'fire')).toBe(0);
      expect(parts(m, 'stone')).toBe(0);
      expect(parts(m, 'lantern')).toBe(0);
    }
  });
  it('one cairn per thing, in four heights by its minutes', () => {
    const m = draw(DAY, vars({ cairns: cairns([1, 2, 3, 4, 4, 1]) }));
    expect(bySize(m)).toEqual([2, 1, 1, 2]);
    expect(level(m, 0)).toBe(6);
  });
  it('twelve and more: twelve drawn', () => {
    const twelve = cairns(Array.from({ length: 12 }, (_, i) => ((i % 4) + 1) as CairnSize));
    const more = [...twelve, ...cairns([4, 4, 4])];
    expect(level(draw(DAY, vars({ cairns: twelve })), 0)).toBe(WAY_MAX);
    expect(level(draw(DAY, vars({ cairns: more })), 0)).toBe(WAY_MAX);
  });
  it('before the day begins: no walker', () => {
    const m = draw(DAY, vars({ now: null }));
    expect(parts(m, 'walker')).toBe(0);
    expect(parts(m, 'walker-sitting')).toBe(0);
  });
  it('the evening: he sits by the fire and it burns – with nothing done too', () => {
    for (const s of [DAY, GOLDEN, NIGHT]) {
      const m = draw(s, vars({ evening: true }));
      expect(parts(m, 'fire')).toBe(1);
      expect(parts(m, 'flame')).toBe(1);
      expect(parts(m, 'walker-sitting')).toBe(1);
      expect(parts(m, 'walker')).toBe(0);
      expect(parts(m, 'lantern-post')).toBe(1);
      // the glow in the dark and at golden hour, smoke by day
      expect(parts(m, 'fire-glow')).toBe(s === DAY ? 0 : 1);
      expect(parts(m, 'fire-smoke')).toBe(s === DAY ? 1 : 0);
    }
  });
  it('the closed day: the same picture as the evening, at any hour', () => {
    expect(draw(DAY, vars({ closed: true }))).toBe(draw(DAY, vars({ evening: true })));
    expect(parts(draw(DAY, vars({ closed: true, now: null })), 'fire')).toBe(1);
  });
  it('the fire is a little larger the more cairns stand (continuous, up to six)', () => {
    const scale = (n: number) =>
      Number(
        /data-part="fire" transform="[^"]*scale\(([\d.]+)\)/.exec(
          draw(DAY, vars({ evening: true, cairns: cairns(Array(n).fill(1)) })),
        )?.[1],
      );
    expect(scale(0)).toBeCloseTo(0.8);
    expect(scale(1)).toBeGreaterThan(scale(0));
    expect(scale(6)).toBeGreaterThan(scale(3));
    expect(scale(9)).toBe(scale(6));
  });
  it('the walker carries his lantern from golden hour on, by day none', () => {
    expect(parts(draw(GOLDEN, vars()), 'lantern')).toBe(1);
    expect(parts(draw(NIGHT, vars()), 'lantern-glow')).toBe(1);
    expect(parts(draw(DAY, vars()), 'lantern')).toBe(0);
  });
  it('vars without a list of cairns draw nothing (the kit stub test)', () => {
    expect(way.layer({} as WayVars, {} as never)).toBe('');
  });
});

describe('rule 3: nothing for what is open, nothing taken away by time', () => {
  it(
    'the cairns are the same under every sky of the grid (time moves only light, lantern, glow and smoke)',
    { timeout: 60_000 },
    () => {
      const v = vars({ cairns: cairns([1, 2, 3, 4]) });
      for (const s of GRID) expect(bySize(draw(s, v))).toEqual([1, 1, 1, 1]);
    },
  );
  it('the walker moving along the day changes no count of things', () => {
    const v = (now: number) => vars({ now, cairns: cairns([2, 3]) });
    const count = (m: string) => [parts(m, 'walker'), level(m, 0), parts(m, 'way')];
    for (let t = 0; t <= 1; t += 0.1)
      expect(count(draw(DAY, v(t)))).toEqual(count(draw(DAY, v(0))));
  });
});

describe('the celebration: the new cairn settles, and only after an act', () => {
  const two = vars({
    cairns: [
      { at: 0.1, size: 2 },
      { at: 0.3, size: 3 },
    ],
  });
  const three = vars({
    cairns: [
      { at: 0.1, size: 2 },
      { at: 0.3, size: 3 },
      { at: 0.4, size: 4 },
    ],
  });
  it('marks nothing on the first drawing; the new cairn against the drawing before', () => {
    expect(draw(DAY, three)).not.toContain('data-new');
    const m = draw(DAY, three, BOX, two);
    expect(m.match(/data-new="1"/g)).toHaveLength(1);
    // the new cairn's four stones stand in its group (by tone: shade 0 and 2, lit 1 and 3)
    const g = /<g data-part="cairn-new" data-new="1">(.*?)<\/g>/.exec(m)?.[1] ?? '';
    expect(g).toContain('data-stones="1 0 1 0"');
    expect(g).toContain('data-stones="0 1 0 1"');
    expect(bySize(m)).toEqual([0, 1, 1, 1]);
  });
  it('the cairn just added settles, not the one furthest along (a ToDo at 0.47, then a routine)', () => {
    const todo = vars({ now: 0.6, cairns: [{ at: 0.47, size: 3 }] });
    const both = vars({
      now: 0.6,
      cairns: [
        { at: 0.077, size: 1 },
        { at: 0.47, size: 3 },
      ],
    });
    const m = draw(DAY, both, BOX, todo);
    const groups = [...m.matchAll(/<g data-part="cairn-new" data-new="1">(.*?)<\/g>/g)];
    expect(groups).toHaveLength(1);
    // the routine's one stone is new; the ToDo's three stand settled
    expect(groups[0]![1]).toContain('data-stones="1 0 0 0"');
    expect(level(groups[0]![1]!, 1)).toBe(0);
    expect(level(m, 2)).toBe(1);
  });
  it('several at once („schon erledigt“) settle together, in one group', () => {
    const one = vars({ cairns: [{ at: 0.2, size: 2 }] });
    const three = vars({
      cairns: [
        { at: 0.2, size: 2 },
        { at: 0.3, size: 1 },
        { at: 0.35, size: 4 },
      ],
    });
    const m = draw(DAY, three, BOX, one);
    const g = /<g data-part="cairn-new" data-new="1">(.*?)<\/g>/.exec(m)?.[1] ?? '';
    expect(m.match(/data-part="cairn-new" data-new="1"/g)).toHaveLength(1);
    expect(level(g, 0)).toBe(2);
    expect(bySize(m)).toEqual([1, 1, 0, 1]);
  });
  it('a dozen at once: the three nearest the walker settle in one group, the other nine just stand', () => {
    const twelve = vars({ cairns: cairns(Array(12).fill(4)) });
    const m = draw(NIGHT, twelve, BOX, vars());
    const groups = [...m.matchAll(/<g data-part="cairn-new" data-new="1">(.*?)<\/g>/g)];
    expect(groups).toHaveLength(1);
    expect(level(groups[0]![1]!, 0)).toBe(3);
    // the three furthest along are the ones that settle
    expect(groups[0]![1]).toContain(`data-stones="3 0 3 0"`);
    expect(level(m.replace(groups[0]![0], ''), 0)).toBe(9);
    expect(level(m, 3)).toBe(12);
  });
  it('a cairn keeps its side of the way when an earlier one sorts in ahead', () => {
    const later = [
      { at: 0.4, size: 2 as const },
      { at: 0.6, size: 3 as const },
    ];
    const before = sidesOf(later);
    const after = sidesOf([{ at: 0.1, size: 1 }, ...later]);
    expect(after.slice(1)).toEqual(before);
    // two at the very same place stand on both sides
    const same = sidesOf([
      { at: 0.3, size: 1 },
      { at: 0.3, size: 1 },
    ]);
    expect(new Set(same).size).toBe(2);
  });
  it('un-ticking, the walker moving and a thirteenth thing mark nothing', () => {
    expect(draw(DAY, two, BOX, three)).not.toContain('data-new');
    expect(draw(DAY, { ...three, now: 0.6 }, BOX, three)).not.toContain('data-new');
    const twelve = vars({ cairns: cairns(Array(12).fill(1)) });
    const thirteen = vars({ cairns: cairns(Array(13).fill(1)) });
    expect(draw(DAY, thirteen, BOX, twelve)).not.toContain('data-new');
  });
});

describe('cost, tokens, the panorama and the type', () => {
  const tokenCss = readFileSync(resolve(__dirname, '../../tokens.css'), 'utf8');
  const heavy = (evening: boolean): WayVars => vars({ evening, cairns: cairns(Array(12).fill(4)) });
  it(
    'stays under the scene ceiling in every sky with twelve tall cairns, in the card, the room and the strip',
    { timeout: 120_000 },
    () => {
      for (const s of GRID)
        for (const box of BOXES)
          for (const evening of [false, true]) {
            const d = spotScene(s, 'way', way, heavy(evening), box, {
              // one tick (the twelfth beside eleven settled) in the evening, a dozen at once by day
              prev: evening
                ? { ...heavy(true), cairns: heavy(true).cairns.slice(0, 11) }
                : vars({ cairns: cairns(Array(11).fill(4)) }),
            });
            expect(
              withinCeiling(pictureCost(d), SCENE_CEILING),
              `${s.phase} ${s.cond} ${s.theme} ${box.join('×')}`,
            ).toBe(true);
          }
    },
  );
  it('the way adds at most 24 elements of its own, the arrival group included', () => {
    const v = heavy(true);
    const m = draw(NIGHT, v, BOX, { ...v, cairns: v.cairns.slice(0, 9) });
    expect(m).toContain('data-new="1"');
    const own = /data-spot="way"[^>]*>(.*)<\/g>/s.exec(m)?.[1] ?? m;
    expect(own.match(/<[a-zA-Z]/g)!.length).toBeLessThanOrEqual(24);
  });
  it('uses tokens only, and every token it names exists', () => {
    for (const s of [DAY, GOLDEN, NIGHT, sky('dusk'), sky('day', 'rain', 'dark')]) {
      const d = spotScene(s, 'way', way, heavy(true), BOX);
      expect(d.inner).not.toMatch(/="#[0-9a-f]{3,6}"/i);
      for (const m of (d.inner + Object.values(d.vars).join(' ')).matchAll(
        /var\(--scene-([^)]*)\)/g,
      ))
        expect(tokenCss, m[0]).toContain(`--scene-${m[1]}:`);
    }
  });
  it('every drawn part names itself (data-part)', () => {
    const m = draw(
      NIGHT,
      heavy(true),
      BOX,
      vars({ evening: true, cairns: cairns(Array(11).fill(4)) }),
    );
    const own = /data-spot="way"[^>]*>(.*)<\/g>/s.exec(m)?.[1] ?? '';
    for (const tag of own.matchAll(/<(path|circle|g)\b[^>]*>/g))
      expect(tag[0], tag[0]).toContain('data-part=');
  });
  it('draws the same things in the panorama, under its ceiling', () => {
    for (const phone of [false, true]) {
      const box = phone ? ([412, 168] as const) : ([1240, 240] as const);
      const m = panoramaScene(
        NIGHT,
        [{ id: 'way', spot: way as never, vars: heavy(true) as SpotVars }],
        box,
        phone,
      ).inner;
      expect(level(m, 0)).toBe(12);
      expect(parts(m, 'fire')).toBe(1);
      expect(withinCeiling(pictureCost(m), PANORAMA_CEILING)).toBe(true);
      expect(level(panoramaScene(NIGHT, [], box, phone).inner, 0)).toBe(0);
    }
  });
  it('WayVars holds no string (00-common 6)', () => {
    expectTypeOf<WayVars>().toExtend<SpotVars>();
    const bad: WayVars = {
      // @ts-expect-error – a title never reaches the way
      cairns: [{ at: 0.2, size: 1, title: 'x' }],
      now: 0,
      evening: false,
      closed: false,
    };
    void bad;
  });
});

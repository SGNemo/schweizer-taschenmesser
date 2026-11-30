import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Phase, SceneState } from '@/core/weather/scene';
import { PANORAMA_CEILING, pictureCost, SCENE_CEILING, withinCeiling } from '../budget';
import { panoramaScene, spotScene } from '../pictures';
import { skyGrid } from '../testing';
import { camp, campStep, type CampVars } from './camp';
import { party, type PartyVars } from './party';
import { wire, type WireVars } from './wire';

/**
 * Living scenes, package 7 (handoff/07-extras.md, modules/extras.md): the camp, the lampions and the birds, each
 * state of the module page × day and night, the one celebration, time alone, the ceilings.
 */
const tokenCss = readFileSync(resolve(__dirname, '../../tokens.css'), 'utf8');
const GRID = skyGrid();
const BOXES = [
  [336, 269], // the overview card's picture
  [412, 112], // the phone's strip
] as const;
const sky = (phase: Phase, theme: 'light' | 'dark' = 'light'): SceneState =>
  GRID.find((s) => s.phase === phase && s.theme === theme && s.cond === 'clear' && s.wind === 0)!;
const DAY = sky('day');
const NIGHT = sky('night');
const parts = (markup: string, part: string): number =>
  (markup.match(new RegExp(`data-part="${part}"`, 'g')) ?? []).length;
const count = (markup: string, names: readonly string[]): Record<string, number> =>
  Object.fromEntries(names.map((n) => [n, parts(markup, n)]));

const CAMP_PARTS = [
  'rucksack',
  'tent',
  'tent-lit',
  'tent-door',
  'tent-lamp',
  'fire-stones',
  'fire-logs',
  'chair',
  'pennant',
  'fire-glow',
  'flame',
] as const;
const drawCamp = (v: CampVars, s = DAY, prev?: CampVars) =>
  spotScene(s, 'camp', camp, v, BOXES[0], { prev }).inner;

describe('camp – the packing list builds a camp on the shore', () => {
  const none = Object.fromEntries(CAMP_PARTS.map((p) => [p, 0]));
  it.each([
    ['no list (the plain shore)', null, {}, {}],
    ['0 … < ⅓: a rucksack', 0, { rucksack: 1 }, { rucksack: 1 }],
    ['0.3: still the rucksack', 0.3, { rucksack: 1 }, { rucksack: 1 }],
    [
      '≥ ⅓: plus the tent (a lamp in its door at night)',
      0.34,
      { rucksack: 1, tent: 1, 'tent-lit': 1, 'tent-door': 1 },
      { rucksack: 1, tent: 1, 'tent-lit': 1, 'tent-door': 1, 'tent-lamp': 1 },
    ],
    [
      '≥ ⅔: plus the fire ring and a chair',
      0.67,
      {
        rucksack: 1,
        tent: 1,
        'tent-lit': 1,
        'tent-door': 1,
        'fire-stones': 1,
        'fire-logs': 1,
        chair: 1,
      },
      {
        rucksack: 1,
        tent: 1,
        'tent-lit': 1,
        'tent-door': 1,
        'tent-lamp': 1,
        'fire-stones': 1,
        'fire-logs': 1,
        chair: 1,
      },
    ],
    [
      'everything packed: the pennant is up and the fire burns (a glow at night)',
      1,
      {
        rucksack: 1,
        tent: 1,
        'tent-lit': 1,
        'tent-door': 1,
        'fire-stones': 1,
        'fire-logs': 1,
        chair: 1,
        pennant: 1,
        flame: 1,
      },
      {
        rucksack: 1,
        tent: 1,
        'tent-lit': 1,
        'tent-door': 1,
        'tent-lamp': 1,
        'fire-stones': 1,
        'fire-logs': 1,
        chair: 1,
        pennant: 1,
        flame: 1,
        'fire-glow': 1,
      },
    ],
  ] as const)('%s', (_, packed, day, night) => {
    expect(count(drawCamp({ packed }), CAMP_PARTS)).toEqual({ ...none, ...day });
    expect(count(drawCamp({ packed }, NIGHT), CAMP_PARTS)).toEqual({ ...none, ...night });
  });
  it('glows from golden hour on, as the mockup', () => {
    expect(parts(drawCamp({ packed: 1 }, sky('golden')), 'fire-glow')).toBe(1);
    expect(parts(drawCamp({ packed: 1 }, sky('golden')), 'tent-lamp')).toBe(0);
    expect(parts(drawCamp({ packed: 1 }, sky('dusk')), 'tent-lamp')).toBe(1);
  });
  it('marks only the step a tick crosses, the highest of two, never on the first drawing or without a step', () => {
    const fresh = (m: string) => m.match(/data-new/g)?.length ?? 0;
    expect(fresh(drawCamp({ packed: 0.5 }))).toBe(0);
    expect(fresh(drawCamp({ packed: 0.5 }, DAY, { packed: 0.4 }))).toBe(0);
    const tent = drawCamp({ packed: 0.4 }, DAY, { packed: 0.3 });
    expect(fresh(tent)).toBe(1);
    expect(/<g data-new="1">[^]*data-part="tent"[^]*<\/g>/.test(tent)).toBe(true);
    const jump = drawCamp({ packed: 1 }, DAY, { packed: 0.5 });
    expect(fresh(jump)).toBe(1);
    expect(jump.slice(jump.indexOf('data-new'))).toContain('data-part="pennant"');
    expect(jump.slice(jump.indexOf('data-new'))).not.toContain('data-part="chair"');
    // un-ticking takes nothing down by an animation: the camp follows the true progress
    expect(fresh(drawCamp({ packed: 0.4 }, DAY, { packed: 1 }))).toBe(0);
    expect(fresh(drawCamp({ packed: null }, DAY, { packed: 0.2 }))).toBe(0);
  });
  it('only rises with the progress (rule 3)', () => {
    let last = 0;
    for (let k = 0; k <= 12; k++) {
      const n = drawCamp({ packed: k / 12 }).match(/data-part=/g)?.length ?? 0;
      expect(n).toBeGreaterThanOrEqual(last);
      last = n;
    }
    expect([0, 0.33, 0.34, 0.66, 0.67, 0.99, 1].map(campStep)).toEqual([0, 0, 1, 1, 2, 2, 3]);
    // exact thirds, also as the shares a list gives (1 of 3, 4 of 12, 2 of 3, 8 of 12)
    expect([1 / 3, 4 / 12, 2 / 3, 8 / 12, 3 / 12, 7 / 12].map(campStep)).toEqual([
      1, 1, 2, 2, 0, 1,
    ]);
  });
});

const PARTY_PARTS = ['poles', 'line', 'lampion', 'lampion-glow', 'pennant'] as const;
const drawParty = (v: PartyVars, s = DAY, box: readonly [number, number] = BOXES[0]) =>
  spotScene(s, 'party', party, v, box).inner;
/** Pictures round 2 (handoff 3 §1): the wide form, the strip and the page's strip and panel. */
const PARTY_BOXES = [...BOXES, [364, 112], [476, 250], [900, 120]] as const;

describe('party – lampions at the fence (pictures round 2, handoff 3 §1)', () => {
  it.each([
    ['nobody within 30 days', { soon: 0, days: null }, [0, 0, 0, 0, 0]],
    ['nobody within 30 days, the nearest in 40', { soon: 0, days: 40 }, [0, 0, 0, 0, 0]],
    ['1, the nearest in 19 days: it hangs alone', { soon: 1, days: 19 }, [1, 1, 1, 0, 0]],
    ['2, the nearest in 8 days: no pennants yet', { soon: 2, days: 8 }, [1, 1, 2, 0, 0]],
    ['3, the nearest in 5 days: pennants, the first glows', { soon: 3, days: 5 }, [1, 1, 3, 1, 5]],
    ['1, in a week', { soon: 1, days: 7 }, [1, 1, 1, 1, 5]],
    ['4, one tomorrow', { soon: 4, days: 1 }, [1, 1, 4, 1, 5]],
    ['4, one today: every lampion glows', { soon: 4, days: 0 }, [1, 1, 4, 4, 5]],
    ['6 (of more), one today', { soon: 6, days: 0 }, [1, 1, 6, 6, 5]],
    ['more than six never hangs a seventh', { soon: 9, days: 3 }, [1, 1, 6, 1, 5]],
  ] as const)('%s', (_, v, [poles, line, lampion, glow, pennant]) => {
    for (const s of [DAY, NIGHT])
      for (const box of PARTY_BOXES)
        expect(count(drawParty(v, s, box), PARTY_PARTS), `${s.phase} ${box.join('×')}`).toEqual({
          poles,
          line,
          lampion,
          'lampion-glow': glow,
          pennant,
        });
  });
  it('hangs the lampions from the left at the six places, 1.35 × the built size', () => {
    const m = drawParty({ soon: 2, days: 10 });
    const ds = [...m.matchAll(/d="(m[^"]*)"[^>]*data-part="lampion"/gi)].map((x) => x[1]);
    expect(ds).toHaveLength(2);
    // t = 0.5 / 6 → x = 1466.17, the shape from x − 4.3 at y + 1.6; 8.6 × 12.4 units (6.4 × 9.2 built)
    expect(ds[0]).toMatch(/^m1461\.9 265\.4q0-6\.2 4\.3-6\.2/i);
    // the second at t = 1.5 / 6
    expect(ds[1]).toMatch(/^m1480\.2 /i);
  });
  it('reaches higher in a strip (minHeight 76)', () => {
    expect(party.minHeight).toBe(76);
  });
  it('lights by time alone: nothing new is ever marked, and the line never shrinks on the way to the day', () => {
    // three birthdays within 30 days, the nearest walking from 30 days to the day itself
    let last = 0;
    for (let d = 30; d >= 0; d--) {
      const m = drawParty({ soon: 3, days: d });
      expect(m).not.toContain('data-new');
      const n = m.match(/data-part=/g)?.length ?? 0;
      expect(n).toBeGreaterThanOrEqual(last);
      last = n;
    }
  });
  it('draws the same bytes for the same two numbers (no lampion stands for a person)', () => {
    expect(drawParty({ soon: 3, days: 5 })).toBe(drawParty({ soon: 3, days: 5 }));
    expect(drawParty({ soon: 3, days: 5 }, NIGHT)).toBe(drawParty({ soon: 3, days: 5 }, NIGHT));
  });
  it('treats broken numbers as the plain cabin or as far away', () => {
    expect(parts(drawParty({ soon: Number.NaN, days: 0 }), 'lampion')).toBe(0);
    expect(parts(drawParty({ soon: -2, days: 0 }), 'lampion')).toBe(0);
    const far = drawParty({ soon: 2, days: Number.NaN });
    expect(count(far, PARTY_PARTS)).toMatchObject({ lampion: 2, 'lampion-glow': 0, pennant: 0 });
  });
});

describe('party – the ceilings for 0…6 lampions with and without pennants × skyGrid() (handoff 3 tests 7)', () => {
  const STATES = [0, 1, 2, 3, 4, 5, 6].flatMap((soon) =>
    [null, 12, 3, 0].map((days) => ({ soon, days })),
  );
  const PAGE_BOXES = [BOXES[0], [364, 112], [476, 250]] as const;
  it(
    'the heaviest state (six glowing lampions, pennants) stays under the ceiling in every sky and box',
    {
      timeout: 120_000,
    },
    () => {
      for (const box of PAGE_BOXES)
        for (const s of GRID) {
          const drawn = spotScene(s, 'party', party, { soon: 6, days: 0 }, box);
          expect(
            withinCeiling(pictureCost(drawn), SCENE_CEILING),
            `${box.join('×')} ${s.phase} ${s.cond} ${s.theme}`,
          ).toBe(true);
        }
    },
  );
  it(
    'every other state costs no more than the heaviest, in a day, a night and a stormy sky',
    { timeout: 60_000 },
    () => {
      const skies = [DAY, NIGHT, GRID.find((s) => s.cond !== 'clear' && s.phase === 'night')!];
      for (const box of PAGE_BOXES)
        for (const s of skies) {
          const top = pictureCost(spotScene(s, 'party', party, { soon: 6, days: 0 }, box));
          for (const v of STATES) {
            const c = pictureCost(spotScene(s, 'party', party, v, box));
            expect(withinCeiling(c, SCENE_CEILING), `${v.soon} ${v.days} ${box.join('×')}`).toBe(
              true,
            );
            expect(withinCeiling(c, top), `${v.soon} ${v.days} ${box.join('×')} ≤ heaviest`).toBe(
              true,
            );
          }
        }
    },
  );
});

const drawWire = (v: WireVars, s = DAY, box: readonly [number, number] = BOXES[0]) =>
  spotScene(s, 'wire', wire, v, box).inner;

describe('wire – birds on the wire', () => {
  it.each([
    ['a free day: the empty wire', { sitting: 0, flown: 0 }, [1, 1, 0, 0]],
    ['three to come, two over', { sitting: 3, flown: 2 }, [1, 1, 3, 2]],
    ['one running now (it sits)', { sitting: 1, flown: 0 }, [1, 1, 1, 0]],
    ['more than eight to come, more than three over', { sitting: 12, flown: 7 }, [1, 1, 8, 3]],
  ] as const)('%s', (_, v, [poles, wireN, bird, flying]) => {
    for (const s of [DAY, NIGHT])
      expect(count(drawWire(v, s), ['poles', 'wire', 'bird', 'bird-belly', 'bird-flying'])).toEqual(
        {
          poles,
          wire: wireN,
          bird,
          'bird-belly': bird,
          'bird-flying': flying,
        },
      );
  });
  it('shows the birds on the wire in every form, even the lowest strip (minHeight 88)', () => {
    const strip = drawWire({ sitting: 4, flown: 0 }, DAY, [412, 60]);
    expect(parts(strip, 'bird')).toBe(4);
    expect(parts(strip, 'wire')).toBe(1);
  });
  it('lets a bird leave by time alone: no part is marked new, and each appointment stays a bird until three fly', () => {
    // a day of five appointments, hour by hour: one leaves the wire for the air each time one is over
    for (let over = 0; over <= 5; over++) {
      const m = drawWire({ sitting: 5 - over, flown: over });
      expect(m).not.toContain('data-new');
      expect(parts(m, 'bird') + parts(m, 'bird-flying')).toBe(Math.min(5, 5 - over + 3));
    }
  });
});

describe('the three small scenes – ceilings and tokens (A11Y §4)', () => {
  const heavy = [
    ['camp', camp, { packed: 1 }],
    ['party', party, { soon: 6, days: 0 }],
    ['wire', wire, { sitting: 8, flown: 3 }],
  ] as const;
  it(
    'stay under the scene ceiling in every sky and both boxes, with tokens only',
    { timeout: 60_000 },
    () => {
      for (const [id, spot, vars] of heavy)
        for (const box of BOXES)
          for (const s of GRID.filter((_, i) => i % 3 === 0)) {
            const drawn = spotScene(s, id, spot as never, vars as never, box);
            expect(
              withinCeiling(pictureCost(drawn), SCENE_CEILING),
              `${id} ${box.join('×')} ${s.phase} ${s.cond} ${s.theme}`,
            ).toBe(true);
            expect(drawn.inner).not.toMatch(/="#[0-9a-f]{3,6}"/i);
            for (const m of (drawn.inner + Object.values(drawn.vars).join(' ')).matchAll(
              /var\(--scene-([^)]*)\)/g,
            ))
              expect(tokenCss, m[0]).toContain(`--scene-${m[1]}:`);
          }
    },
  );
  it('stand in the panorama from the same vars, under its ceiling', () => {
    for (const s of GRID.filter((_, i) => i % 8 === 0))
      for (const [box, phone] of [
        [[1240, 240], false],
        [[412, 168], true],
      ] as const) {
        const p = panoramaScene(
          s,
          heavy.map(([id, spot, vars]) => ({ id, spot: spot as never, vars })),
          box,
          phone,
        );
        expect(
          withinCeiling(pictureCost(p), PANORAMA_CEILING),
          `${s.phase} ${s.cond} ${phone}`,
        ).toBe(true);
        if (!phone) {
          // the desktop panorama shows the right 1240 units: the camp and the lampions (the wire lies further west)
          expect(p.inner).toContain('data-part="pennant"');
          expect(parts(p.inner, 'lampion')).toBe(6);
          expect(parts(p.inner, 'lampion-glow')).toBe(6);
        }
      }
  });
});

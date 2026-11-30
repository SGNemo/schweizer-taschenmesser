import { describe, expect, it } from 'vitest';
import type { WidgetPicture } from '@/core/modules/types';
import { pictureKinds, type KindCard, type KindOptions } from './pictureKinds';

const weather: KindCard = {
  key: 'weather:today',
  moduleId: 'weather',
  picture: { step: 2, own: true },
};
const scene = (id: string, sign = true): KindCard => ({
  key: `${id}:a`,
  moduleId: id,
  picture: {
    step: 2,
    spot: 'garden',
    ...(sign ? { sign: 'ring' } : {}),
    vars: () => Promise.resolve({ default: () => null }),
  } as WidgetPicture,
});
const signCard = (id: string): KindCard => ({
  key: `${id}:a`,
  moduleId: id,
  picture: { step: 1, sign: 'shelf', vars: () => Promise.resolve({ default: () => null }) },
});
const tile = (id: string): KindCard => ({ key: `${id}:a`, moduleId: id, picture: { step: 1 } });
const plain = (id: string): KindCard => ({ key: `${id}:a`, moduleId: id });
const all: KindOptions = { view: 'all', pictures: 'playful', off: [] };
const kinds = (cards: KindCard[], o: Partial<KindOptions> = {}) =>
  Object.values(pictureKinds(cards, { ...all, ...o }));

describe('pictureKinds (CONCEPT-HOME §4)', () => {
  it.each([
    // [what, cards, options, kinds in reading order]
    ['no pictures: nothing', [plain('a'), plain('b')], {}, ['none', 'none']],
    ['weather alone is a scene', [weather], {}, ['scene']],
    [
      'up to six scenes, the weather counted',
      [weather, ...'abcdef'.split('').map((x) => scene(x))],
      {},
      ['scene', 'scene', 'scene', 'scene', 'scene', 'scene', 'sign'],
    ],
    [
      'the seventh without a fallback sign keeps its mark',
      ['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((x, i) => scene(x, i < 6)),
      {},
      ['scene', 'scene', 'scene', 'scene', 'scene', 'scene', 'none'],
    ],
    [
      'the weather counts wherever it stands',
      [...'abcde'.split('').map((x) => scene(x)), weather, scene('f')],
      {},
      ['scene', 'scene', 'scene', 'scene', 'scene', 'scene', 'sign'],
    ],
    [
      'cockpit: two',
      [scene('a'), weather, scene('b')],
      { view: 'cockpit' as const },
      ['scene', 'scene', 'sign'],
    ],
    [
      "cockpit with the large display's weather tile: it takes one of the two places",
      [scene('a'), scene('b'), weather],
      { view: 'cockpit' as const, reserved: 1 },
      ['scene', 'sign', 'scene'],
    ],
    [
      'home view "Ruhig": none (the weather stays its own)',
      [scene('a'), weather],
      { view: 'calm' as const },
      ['sign', 'scene'],
    ],
    [
      'a sky scene (music, step 2 without a spot) counts; none in the cockpit beyond two or under "Ruhig"',
      [scene('a'), { key: 'music:player', moduleId: 'music', picture: { step: 2 } } as KindCard],
      {},
      ['scene', 'scene'],
    ],
    [
      'a sky scene beyond the cockpit cap or under "Ruhig" keeps its mark',
      [
        weather,
        scene('a'),
        { key: 'music:player', moduleId: 'music', picture: { step: 2 } } as KindCard,
      ],
      { view: 'cockpit' as const },
      ['scene', 'scene', 'none'],
    ],
    [
      'a sky scene under "Ruhig"',
      [{ key: 'music:player', moduleId: 'music', picture: { step: 2 } } as KindCard],
      { view: 'calm' as const },
      ['none'],
    ],
    [
      '"Dezent": every scene shows its sign',
      [scene('a'), signCard('b')],
      { pictures: 'subtle' as const },
      ['sign', 'sign'],
    ],
    [
      '"Aufgeräumt": nothing but the weather\'s own',
      [scene('a'), signCard('b'), weather],
      { pictures: 'tidy' as const },
      ['none', 'none', 'scene'],
    ],
    [
      '"Bild zeigen" off frees its place',
      [scene('a'), ...'bcdefg'.split('').map((x) => scene(x))],
      { off: ['a'] },
      ['none', 'scene', 'scene', 'scene', 'scene', 'scene', 'scene'],
    ],
    ['step 1: the sign; a sky tile has none', [signCard('a'), tile('b')], {}, ['sign', 'none']],
    [
      'two scenes side by side stay scenes (no neighbour rule)',
      [scene('a'), scene('b')],
      {},
      ['scene', 'scene'],
    ],
  ])('%s', (_, cards, o, expected) => {
    expect(kinds(cards as KindCard[], o)).toEqual(expected);
  });

  it('keys follow the cards and nothing is reordered', () => {
    const cards = [scene('b'), weather, scene('a')];
    expect(Object.keys(pictureKinds(cards, all))).toEqual(cards.map((c) => c.key));
  });
});

describe("`wide: 'none'` (pictures round 2): no picture in the wide place, the strip elsewhere", () => {
  const wire = (widePlace?: boolean): KindCard => ({
    key: 'calendar:today',
    moduleId: 'calendar',
    picture: {
      step: 2,
      spot: 'wire',
      sign: 'ring',
      wide: 'none',
      vars: () => Promise.resolve({ default: () => null }),
    } as WidgetPicture,
    widePlace,
  });
  it('is none in the wide place and takes no place in the cap', () => {
    const cards = [wire(true), ...['a', 'b', 'c', 'd', 'e', 'f'].map((id) => scene(id))];
    expect(kinds(cards)).toEqual(['none', ...Array(6).fill('scene')]);
  });
  it('is a scene (its strip) on every other card – the phone, size s – as before', () => {
    expect(kinds([wire(false)])).toEqual(['scene']);
    expect(kinds([wire(undefined)])).toEqual(['scene']);
  });
  it("leaves 'corner' and 'upright' pictures scenes in the wide place", () => {
    for (const wide of ['corner', 'upright'] as const) {
      const c = scene('todos');
      expect(kinds([{ ...c, widePlace: true, picture: { ...c.picture!, wide } }])).toEqual([
        'scene',
      ]);
    }
  });
});

describe('the calendar card "Heute & Morgen" (pictures round 2, package 4)', () => {
  const calendarCard = async (size: 's' | 'm' | 'l', pageWide: boolean, desktop: boolean) => {
    const { allManifests } = await import('@/core/modules/registry');
    const w = allManifests
      .find((m) => m.id === 'calendar')!
      .widgets!.find((x) => x.id === 'today')!;
    const { isWidePlace } = await import('./widePlace');
    return {
      key: 'calendar:today',
      moduleId: 'calendar',
      picture: w.picture,
      widePlace: isWidePlace(size, pageWide, desktop),
    } satisfies KindCard;
  };
  const six = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => scene(id));

  it.each(['m', 'l'] as const)(
    'size %s in the wide place: none, and the next scene card gets its place',
    async (size) => {
      const cal = await calendarCard(size, true, true);
      expect(cal.picture?.wide).toBe('none');
      expect(kinds([cal, ...six])).toEqual(['none', ...Array(6).fill('scene')]);
      expect(kinds([cal, scene('a'), scene('b')], { view: 'cockpit' })).toEqual([
        'none',
        'scene',
        'scene',
      ]);
    },
  );
  it('size s on a wide page: the strip (scene), counted in the cap', async () => {
    const cal = await calendarCard('s', true, true);
    expect(kinds([cal, ...six])).toEqual([...Array(6).fill('scene'), 'sign']);
  });
  it('size l at 412 (the phone, one column): the strip stays', async () => {
    const cal = await calendarCard('l', false, false);
    expect(kinds([cal])).toEqual(['scene']);
  });
}, 30_000);

describe('cards without a picture of their own (maintainer report 2026-11-29: "ein komisches Feld wie ein Block")', () => {
  it('every widget of every module without a picture is "none" on the overview and in the cockpit, with room to spare', async () => {
    const { allManifests } = await import('@/core/modules/registry');
    const bare = allManifests.flatMap((m) =>
      (m.widgets ?? [])
        .filter((w) => !w.picture)
        .map((w): KindCard => ({ key: `${m.id}:${w.id}`, moduleId: m.id })),
    );
    // at least the two that were reported
    expect(bare.map((c) => c.key)).toEqual(expect.arrayContaining(['chat:recent', 'mail:inbox']));
    for (const view of ['all', 'cockpit'] as const) {
      const out = pictureKinds(bare, { view, pictures: 'playful', off: [] });
      const placed = Object.entries(out).filter(([, k]) => k !== 'none');
      expect(placed, view).toEqual([]);
    }
  }, 30_000);

  it('the picture slot CSS only ever applies to a card of kind scene', async () => {
    const { readFileSync } = await import('node:fs');
    const { resolve } = await import('node:path');
    const css = readFileSync(resolve(__dirname, 'Pictures.css'), 'utf8').replace(
      /\/\*[\s\S]*?\*\//g,
      '',
    );
    const selectors = [...css.matchAll(/([^{}]*\[data-card-picture\][^{}]*)\{/g)].map((m) =>
      m[1]!.trim(),
    );
    expect(selectors.length).toBeGreaterThan(0);
    for (const sel of selectors)
      for (const part of sel.split(','))
        expect(part, 'a slot rule without the scene kind').toMatch(/\[data-picture='scene'\]/);
  });
});

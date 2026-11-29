import { describe, expect, it } from 'vitest';
import type { WidgetPicture } from '@/core/modules/types';
import { pictureKinds, withFoldedPicture, type KindCard, type KindOptions } from './pictureKinds';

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

describe('withFoldedPicture (package 7: the calendar\'s birds on the "Heute" card)', () => {
  const today: KindCard = { key: 'todos:next', moduleId: 'todos' };
  const wire: KindCard = {
    key: 'calendar:today',
    moduleId: 'calendar',
    picture: { step: 2, spot: 'wire', vars: () => Promise.resolve({ default: () => null }) },
  };
  it('lends the folded picture to the "Heute" card, which then counts as a scene of the calendar', () => {
    const cards = withFoldedPicture([today, plain('b')], 'todos:next', wire);
    expect(cards[0]).toMatchObject({
      key: 'todos:next',
      moduleId: 'calendar',
      picture: wire.picture,
    });
    expect(pictureKinds(cards, all)['todos:next']).toBe('scene');
    // the calendar's "Bild zeigen" off takes it away
    expect(pictureKinds(cards, { ...all, off: ['calendar'] })['todos:next']).toBe('none');
  });
  it("lends nothing without a folded picture, and never over the card's own", () => {
    expect(withFoldedPicture([today], 'todos:next', undefined)).toEqual([today]);
    const own = scene('todos');
    const withOwn = { ...own, key: 'todos:next' };
    expect(withFoldedPicture([withOwn], 'todos:next', wire)[0]).toBe(withOwn);
  });
});

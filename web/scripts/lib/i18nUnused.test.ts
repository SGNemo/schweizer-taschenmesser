import { describe, expect, it } from 'vitest';
import { findUnusedTexts, groupByArea, textPaths } from './i18nUnused';

const source = {
  pantry: {
    title: 'Vorräte',
    countOf: (n: number) => `${n} Stück`,
    days: ['Mo', 'Di'],
    errors: { 'no-space': 'Kein Platz', gone: 'weg' },
  },
  nav: { more: 'Mehr' },
};

describe('textPaths', () => {
  it('lists texts, treating functions and lists as one text', () => {
    expect(textPaths(source)).toEqual([
      'pantry.title',
      'pantry.countOf',
      'pantry.days',
      'pantry.errors.no-space',
      'pantry.errors.gone',
      'nav.more',
    ]);
  });
});

describe('findUnusedTexts', () => {
  const paths = textPaths(source);

  it('reports names no code mentions as a whole word', () => {
    const code = 'const a = t.pantry.title; const b = t.nav.more; const c = x.countOfAll;';
    expect(findUnusedTexts(paths, code)).toEqual([
      'pantry.countOf',
      'pantry.days',
      'pantry.errors.gone',
    ]);
  });

  it('skips names that are no identifier (picked by a computed key)', () => {
    expect(findUnusedTexts(['pantry.errors.no-space', 'x.10min'], '')).toEqual([]);
  });

  it('honours the allow-list, with a wildcard for a group', () => {
    const allowed = new Set(['pantry.countOf', 'pantry.errors.*']);
    expect(findUnusedTexts(paths, 'title more', allowed)).toEqual(['pantry.days']);
  });
});

describe('groupByArea', () => {
  it('groups by the first part', () => {
    expect([...groupByArea(['a.b.c', 'a.d', 'e.f'])]).toEqual([
      ['a', ['b.c', 'd']],
      ['e', ['f']],
    ]);
  });
});

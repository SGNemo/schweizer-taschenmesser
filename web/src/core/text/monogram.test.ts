import { describe, expect, it } from 'vitest';
import { monogram } from './monogram';

describe('monogram', () => {
  it.each([
    ['Streaming Plus', 'SP'],
    ['Spotify', 'S'],
    ['  netflix  ', 'N'],
    ['Disney+ Family Plan', 'DF'],
    ['Éclair-Abo', 'ÉA'],
    ['123 Fitness', '1F'],
    ['+++', '?'],
    ['', '?'],
  ])('first two words: %j → %s', (name, expected) => expect(monogram(name)).toBe(expected));

  it('takes the last word for a person', () => {
    expect(monogram('anna maria beispiel', { lastWord: true })).toBe('AB');
    expect(monogram('Oma', { lastWord: true })).toBe('O');
    expect(monogram('  ', { lastWord: true })).toBe('?');
    expect(monogram('Anna-Lena Beispiel', { lastWord: true, spacesOnly: true })).toBe('AB');
    expect(monogram('Hans-Peter', { lastWord: true, spacesOnly: true })).toBe('H');
  });

  it('gives one letter with its own empty mark', () => {
    expect(monogram('example.com', { letters: 1, empty: '·' })).toBe('E');
    expect(monogram('--', { letters: 1, empty: '·' })).toBe('·');
  });
});

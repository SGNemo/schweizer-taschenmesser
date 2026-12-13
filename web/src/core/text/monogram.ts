/**
 * Letters that stand for a name where no picture is shown (an avatar, a service tile, a site without icon).
 * Words split at spaces, `-`, `_` and `.`; a word without a letter or digit („+++“) does not count, and each
 * word gives its first letter or digit („Éclair-Abo“ → „ÉA“, „(Anna)“ → „A“).
 */
export interface MonogramOptions {
  /** 1 or 2 letters (default 2). */
  letters?: 1 | 2;
  /** The second letter from the last word („Anna Maria Beispiel“ → „AB“, people) instead of the second (default). */
  lastWord?: boolean;
  /** Words split at spaces only („Anna-Lena“ → „A“, people); default also at `-`, `_` and `.`. */
  spacesOnly?: boolean;
  /** Shown when nothing is left (default „?“). */
  empty?: string;
}

const LETTER = /[\p{L}\p{N}]/u;

export function monogram(name: string, options: MonogramOptions = {}): string {
  const { letters = 2, lastWord = false, spacesOnly = false, empty = '?' } = options;
  const firsts = name
    .trim()
    .split(spacesOnly ? /\s+/ : /[\s\-_.]+/)
    .map((w) => [...w].find((c) => LETTER.test(c)))
    .filter((c): c is string => c !== undefined);
  if (firsts.length === 0) return empty;
  const second =
    letters === 2 && firsts.length > 1 ? firsts[lastWord ? firsts.length - 1 : 1]! : '';
  return (firsts[0]! + second).toLocaleUpperCase();
}

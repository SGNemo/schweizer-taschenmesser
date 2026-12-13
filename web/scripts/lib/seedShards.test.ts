import { describe, expect, it } from 'vitest';
import { median, splitIntoShards, timingsFromReport } from './seedShards.ts';

describe('splitIntoShards', () => {
  it('deals the longest files first to the emptiest shard', () => {
    const timings = { a: 10, b: 9, c: 5, d: 4, e: 1 };
    expect(splitIntoShards(['a', 'b', 'c', 'd', 'e'], timings, 2)).toEqual([
      ['a', 'd', 'e'], // 10 + 4 + 1 (e goes to the first of two equal shards)
      ['b', 'c'], // 9 + 5
    ]);
  });

  it('puts every file in exactly one shard', () => {
    const files = Array.from({ length: 40 }, (_, i) => `f${i}`);
    const timings = Object.fromEntries(files.map((f, i) => [f, ((i * 7) % 13) + 1]));
    const shards = splitIntoShards(files, timings, 3);
    expect(shards.flat().sort()).toEqual([...files].sort());
  });

  it('gives a file without a timing the median of the known ones', () => {
    // known: 2, 4, 6 → median 4; "new" weighs 4 and lands next to the 6.
    expect(splitIntoShards(['x', 'y', 'z', 'new'], { x: 6, y: 4, z: 2 }, 2)).toEqual([
      ['x', 'z'],
      ['new', 'y'],
    ]);
  });

  it('is deterministic: equal times go by name', () => {
    expect(splitIntoShards(['b', 'a', 'c'], {}, 3)).toEqual([['a'], ['b'], ['c']]);
  });

  it('refuses a shard count below one', () => {
    expect(() => splitIntoShards(['a'], {}, 0)).toThrow(/shards/);
  });
});

describe('median', () => {
  it('handles even, odd and empty lists', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(median([])).toBe(1);
  });
});

describe('timingsFromReport', () => {
  it('sums every result per file in seconds, keyed relative to web/', () => {
    const report = {
      suites: [
        {
          file: 'seed/a.seed.spec.ts',
          specs: [{ tests: [{ results: [{ duration: 1500 }, { duration: 500 }] }] }],
          suites: [{ specs: [{ tests: [{ results: [{ duration: 3000 }] }] }] }],
        },
        { file: 'seed/b.seed.spec.ts', specs: [{ tests: [{ results: [{ duration: 100 }] }] }] },
      ],
    };
    expect(timingsFromReport(report)).toEqual({
      'e2e/seed/a.seed.spec.ts': 5,
      'e2e/seed/b.seed.spec.ts': 1,
    });
  });
});

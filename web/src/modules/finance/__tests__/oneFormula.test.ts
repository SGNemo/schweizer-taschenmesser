import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Every source file of the app outside the tests. */
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : sources(path);
    return /\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name) ? [path] : [];
  });
}

// One formula (handoff/00-common.md): free money is computed only in modules/finance/free.ts.
describe('free money has one formula', () => {
  const root = new URL('../../../', import.meta.url).pathname;
  const files = sources(root).map((p) => ({ p, src: readFileSync(p, 'utf8') }));
  it('no other "available" computation', () => {
    expect(files.filter((f) => /\bavailability\(/.test(f.src)).map((f) => f.p)).toEqual([]);
  });
  it('the forecast end is never used as a figure', () => {
    const hits = files.filter(
      (f) =>
        /buildForecast\([^)]*\)\.end/.test(f.src) ||
        (/\.end\.balanceMinor/.test(f.src) && !f.p.endsWith('forecast.ts')),
    );
    expect(hits.map((f) => f.p)).toEqual([]);
  });
  it('computeFree is called only through freeData.ts, "Geht das?" (check.ts) and income settling', () => {
    const callers = files
      .filter((f) => /\bcomputeFree\(/.test(f.src) && !f.p.endsWith('free.ts'))
      .map((f) => f.p.slice(root.length));
    expect(callers.sort()).toEqual([
      'modules/finance/aiComputed.ts',
      'modules/finance/check.ts',
      'modules/finance/freeData.ts',
    ]);
  });
});

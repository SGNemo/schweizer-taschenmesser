import { describe, expect, it } from 'vitest';
import { de } from '@/strings';
import allowed from './strings-area-keys.json';

/**
 * Guard for the lazy page texts (#1292): an area with its own `strings.<area>.ts` (read through
 * `localizeArea`) keeps only what the start path reads in `de.<area>` of `strings.ts`. Page texts
 * go into `strings.<area>.ts`, otherwise the start bundle grows again.
 */
const files = import.meta.glob('./strings.*.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** Areas split off with `localizeArea(de<Area>, '<area>')`. */
const areas = Object.values(files)
  .flatMap((src) =>
    [...String(src).matchAll(/localizeArea\(\s*\w+,\s*'(\w+)'\s*,?\s*\)/g)].map((m) => m[1]!),
  )
  .sort();

const allowedKeys: Record<string, string[]> = allowed;

describe('strings area guard', () => {
  it('finds the split areas', () => {
    expect(areas.length).toBeGreaterThan(0);
  });

  it('has a key list for exactly the split areas', () => {
    expect(Object.keys(allowedKeys).sort()).toEqual(areas);
  });

  it.each(areas)('de.%s keeps only the allowed keys', (area) => {
    const keys = Object.keys((de as unknown as Record<string, object>)[area] ?? {});
    const extra = keys.filter((k) => !(allowedKeys[area] ?? []).includes(k));
    expect(
      extra,
      `New key(s) in de.${area} (strings.ts): ${extra.join(', ')}. Page texts belong in src/strings.${area}.ts; only texts the start path reads stay in strings.ts. See docs/howto/i18n.md ("Areas off the start path"). Only if the start really reads the key, add it to src/strings-area-keys.json.`,
    ).toEqual([]);
  });
});

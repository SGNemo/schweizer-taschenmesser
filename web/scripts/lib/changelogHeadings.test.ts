import { describe, expect, it } from 'vitest';
import { HEADING_KINDS, type SummaryKind } from '../../src/core/changelog/summary.ts';
import { HEADINGS } from './changelogRelease.ts';

describe('HEADING_KINDS', () => {
  it('knows every heading the release text is written with (both languages)', () => {
    const expected: Record<keyof (typeof HEADINGS)['de'], SummaryKind> = {
      highlights: 'highlight',
      breaking: 'breaking',
      added: 'added',
      changed: 'changed',
      fixed: 'fixed',
      removed: 'removed',
      security: 'security',
      performance: 'performance',
    };
    for (const lang of ['de', 'en'] as const)
      for (const [key, kind] of Object.entries(expected) as [keyof typeof expected, SummaryKind][])
        expect(HEADING_KINDS[HEADINGS[lang][key].toLowerCase()], `${lang}.${key}`).toBe(kind);
  });
});

import { describe, expect, it } from 'vitest';
import { defaultBlockHeight } from './blockDefaults';

describe('a first start’s block defaults (the smallest form that shows something)', () => {
  it('the day lines: two lines, in „Kurz“ only', () => {
    expect(defaultBlockHeight('lines', 'calm')).toBe('5.75rem');
    expect(defaultBlockHeight('linesZone', 'calm')).toBe('5.75rem');
    for (const view of ['all', 'cockpit', 'dense'] as const)
      expect(defaultBlockHeight('lines', view)).toBeUndefined();
  });

  it('the strip: its heading and one card, in every view', () => {
    for (const view of ['all', 'calm', 'cockpit', 'dense'] as const)
      expect(defaultBlockHeight('strip', view)).toBe('6.6rem');
  });

  it('the agenda: its heading and one row', () => {
    expect(defaultBlockHeight('agenda', 'all')).toBe('9.9rem');
  });

  it('lengths in rem (they follow the text size)', () => {
    for (const block of ['lines', 'strip', 'agenda'] as const)
      expect(defaultBlockHeight(block, 'calm')).toMatch(/^\d+(\.\d+)?rem$/);
  });
});

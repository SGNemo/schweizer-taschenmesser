import { describe, expect, it } from 'vitest';
import { defaultBlockHeight } from './blockDefaults';

describe('a first start’s block defaults (the smallest form that shows something)', () => {
  it('the day lines: two lines, in „Kurz“ only', () => {
    expect(defaultBlockHeight('lines', 'calm', false)).toBe('5.75rem');
    expect(defaultBlockHeight('lines', 'calm', true)).toBe('9.6rem');
    expect(defaultBlockHeight('linesZone', 'calm', false)).toBe('5.75rem');
    for (const view of ['all', 'cockpit', 'dense'] as const) {
      expect(defaultBlockHeight('lines', view, false)).toBeUndefined();
      expect(defaultBlockHeight('lines', view, true)).toBeUndefined();
    }
  });

  it('the strip: its heading and one card, at every width', () => {
    for (const view of ['all', 'calm', 'cockpit', 'dense'] as const)
      for (const narrow of [false, true])
        expect(defaultBlockHeight('strip', view, narrow)).toBe('6.6rem');
  });

  it('the agenda: its heading and one row', () => {
    expect(defaultBlockHeight('agenda', 'all', false)).toBe('9.9rem');
    expect(defaultBlockHeight('agenda', 'calm', true)).toBe('9.4rem');
  });

  it('lengths in rem (they follow the text size)', () => {
    for (const block of ['lines', 'strip', 'agenda'] as const)
      expect(defaultBlockHeight(block, 'calm', false)).toMatch(/^\d+(\.\d+)?rem$/);
  });
});

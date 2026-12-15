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
    for (const form of ['wide', 'phone'] as const)
      for (const block of ['lines', 'strip', 'agenda'] as const)
        expect(defaultBlockHeight(block, 'calm', form)).toMatch(/^\d+(\.\d+)?rem$/);
  });

  it('a wide window is the default form', () => {
    for (const block of ['lines', 'strip', 'agenda'] as const)
      expect(defaultBlockHeight(block, 'calm')).toBe(defaultBlockHeight(block, 'calm', 'wide'));
  });
});

describe('the phone form’s block defaults (the blocks’ full forms, P5 c)', () => {
  it('the day lines: 12.75 rem, in „Kurz“ only', () => {
    expect(defaultBlockHeight('lines', 'calm', 'phone')).toBe('12.75rem');
    expect(defaultBlockHeight('linesZone', 'calm', 'phone')).toBe('12.75rem');
    for (const view of ['all', 'cockpit', 'dense'] as const)
      expect(defaultBlockHeight('lines', view, 'phone')).toBeUndefined();
  });

  it('the strip and the agenda: one height in every view', () => {
    for (const view of ['all', 'calm', 'cockpit', 'dense'] as const) {
      expect(defaultBlockHeight('strip', view, 'phone')).toBe('15.25rem');
      expect(defaultBlockHeight('agenda', view, 'phone')).toBe('24rem');
    }
  });

  it('every phone default is taller than the wide one (the blocks stand over the full width)', () => {
    const rem = (x: string | undefined) => Number.parseFloat(x ?? 'NaN');
    for (const block of ['lines', 'strip', 'agenda'] as const)
      expect(rem(defaultBlockHeight(block, 'calm', 'phone'))).toBeGreaterThan(
        rem(defaultBlockHeight(block, 'calm', 'wide')),
      );
  });
});

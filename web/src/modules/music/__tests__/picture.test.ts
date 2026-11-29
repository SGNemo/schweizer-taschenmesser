import { describe, expect, it } from 'vitest';
import { AURORA_TONE } from '@/ui/scene/pictures';
import { auroraOf, auroraVars } from '../picture';

/** Living scenes, package 7: the aurora's tone (modules/extras.md "Musik"). */
describe('auroraOf – one row of the module page each', () => {
  const tone = { r: 176, g: 79, b: 214 };
  it.each([
    ['not connected / nothing playing', undefined, tone, undefined],
    ['paused', { playing: false }, tone, undefined],
    ['playing, a cover without a tone: no curtains', { playing: true }, undefined, undefined],
    ['playing: the cover tone as a colour', { playing: true }, tone, '#b04fd6'],
    [
      'playing, a tone out of range is clamped',
      { playing: true },
      { r: 300, g: -4, b: 15.6 },
      '#ff0010',
    ],
  ] as const)('%s', (_, current, t, out) => {
    expect(auroraOf(current, t)).toBe(out);
  });
  it('is a tone the kit accepts (never the cover, never text)', () => {
    expect(AURORA_TONE.test(auroraOf({ playing: true }, tone)!)).toBe(true);
  });
});

describe('auroraVars – the panorama gets the same tone as numbers (package 7b)', () => {
  const tone = { r: 176, g: 79, b: 214 };
  it.each([
    ['not connected / nothing playing', undefined, tone, null],
    ['paused', { playing: false }, tone, null],
    ['playing without a tone', { playing: true }, undefined, null],
    ['playing', { playing: true }, tone, { aurora: [176, 79, 214] }],
    ['clamped and whole', { playing: true }, { r: 300, g: -1, b: 15.6 }, { aurora: [255, 0, 16] }],
  ] as const)('%s', (_, current, t, out) => {
    expect(auroraVars(current, t)).toEqual(out);
  });
  it('holds no text', () => {
    expect(JSON.stringify(auroraVars({ playing: true }, tone))).not.toMatch(/"#|[a-f]{6}/);
  });
});

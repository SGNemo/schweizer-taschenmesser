import { describe, expect, it } from 'vitest';
import { defaultScene } from '@/core/weather/scene';
import { AURORA_TONE, tileScene } from '@/ui/scene/pictures';
import { auroraOf, auroraVars, MUSIC_SKY } from '../picture';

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

/** The music card's sky (maintainer 2026-11-29): never the moon, the stars of a dark sky, the aurora as before. */
describe('MUSIC_SKY – the rule of the music card', () => {
  const base = defaultScene('light', 6);
  const night = {
    ...base,
    phase: 'night' as const,
    mode: 'clear' as const,
    body: { kind: 'moon' as const, t: 0.5, alt: 40 },
    moon: { illum: 0.8, tilt: -90, size: 1 },
  };
  const opts = { noMoon: !MUSIC_SKY.moon, stars: MUSIC_SKY.stars };
  const box = [363, 120] as const;
  it('draws no moon at night, but the stars; the plain tile of other modules keeps its moon and no stars', () => {
    const music = tileScene(night, box, opts).inner;
    expect(music).not.toContain('data-part="moon"');
    expect(music).not.toContain('data-layer="body"');
    expect(music).toContain('data-layer="stars"');
    const plain = tileScene(night, box).inner;
    expect(plain).toContain('data-layer="body"');
    expect(plain).not.toContain('data-layer="stars"');
  });
  it('shows no day moon either, and keeps the aurora while music plays', () => {
    const day = { ...base, phase: 'day' as const, mode: 'clear' as const, dayMoon: true };
    expect(tileScene(day, box, opts).inner).not.toContain('data-part="moon"');
    expect(tileScene(night, box, { ...opts, aurora: '#a98be0' }).inner).toContain(
      'data-part="aurora"',
    );
  });
  it('is the rule the widget passes to its sky tile', () => {
    expect(MUSIC_SKY).toEqual({ moon: false, stars: true });
  });
});

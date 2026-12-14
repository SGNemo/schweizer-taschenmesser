import { describe, expect, it } from 'vitest';
import { moonPhase } from '@/core/sky/core';
import { skyKey } from '@/core/weather/scene';
import { TILE_CEILING, pictureCost, tileScene, withinCeiling } from '@/ui/scene';
import { bandOf, placeTime } from '../logic';
import { bodyTOf, placeHour, placeScene, skyOfPlace } from '../picture';
import { placeLine } from '../view';

/** Living scenes, package 5 (docs/design/living-scenes/modules/clock.md): the sky of a place's hour. */

const at = (iso: string) => Date.parse(iso);
const parts = (svg: string, name: string) =>
  (svg.match(new RegExp(`data-part="${name}"`, 'g')) ?? []).length;

/** Every hour of the day: band, word, sky and where the body stands (mockup `cards.js` `hourSky`). */
const HOURS: readonly [hour: number, band: string, word: string, phase: string, body: string][] = [
  [0, 'night', 'Nacht', 'night', 'moon'],
  [1, 'night', 'Nacht', 'night', 'moon'],
  [2, 'night', 'Nacht', 'night', 'moon'],
  [3, 'night', 'Nacht', 'night', 'moon'],
  [4, 'night', 'Nacht', 'night', 'moon'],
  [5, 'night', 'Nacht', 'night', 'moon'],
  [6, 'morning', 'Früh', 'day', 'sun'],
  [7, 'morning', 'Früh', 'day', 'sun'],
  [8, 'day', 'Tag', 'day', 'sun'],
  [9, 'day', 'Tag', 'day', 'sun'],
  [10, 'day', 'Tag', 'day', 'sun'],
  [11, 'day', 'Tag', 'day', 'sun'],
  [12, 'day', 'Tag', 'day', 'sun'],
  [13, 'day', 'Tag', 'day', 'sun'],
  [14, 'day', 'Tag', 'day', 'sun'],
  [15, 'day', 'Tag', 'day', 'sun'],
  [16, 'day', 'Tag', 'day', 'sun'],
  [17, 'day', 'Tag', 'day', 'sun'],
  [18, 'evening', 'Abend', 'golden', 'sun'],
  [19, 'evening', 'Abend', 'golden', 'sun'],
  [20, 'evening', 'Abend', 'golden', 'sun'],
  [21, 'night', 'Nacht', 'night', 'moon'],
  [22, 'night', 'Nacht', 'night', 'moon'],
  [23, 'night', 'Nacht', 'night', 'moon'],
];

// 2026-11-24: the moon about 0.97 lit (a night with a moon at every hour)
const DAY = '2026-11-24';

describe('skyOfPlace: the hour table (every hour 0–23)', () => {
  it.each(HOURS)('%i:00 → %s, "%s", %s sky with the %s', (hour, band, word, phase, body) => {
    const instant = at(`${DAY}T${String(hour).padStart(2, '0')}:00:00Z`);
    const sky = skyOfPlace(instant, 'UTC');
    expect(sky.band).toBe(band);
    // the word and the sky can never disagree: both come from the place's hour
    expect(placeLine(instant, 'UTC', 'UTC').dayPart).toBe(word);
    const state = placeScene(sky, 'light', false, 11);
    expect(state.phase).toBe(phase);
    expect(state.body.kind).toBe(body);
    expect(sky.bodyT).toBeGreaterThanOrEqual(0);
    expect(sky.bodyT).toBeLessThanOrEqual(1);
    // the drawn tile: two-tone horizon always, the body inside the right 40 % and under the ceiling
    for (const w of [162, 220, 363]) {
      const t = tileScene(state, [w, 80], { bodyZone: [0.6, 1] });
      expect(parts(t.inner, 'horizon-far')).toBe(1);
      expect(parts(t.inner, 'horizon-near')).toBe(1);
      expect(t.bodyPx!.x).toBeGreaterThanOrEqual(w * 0.6);
      expect(t.bodyPx!.x).toBeLessThanOrEqual(w);
      expect(withinCeiling(pictureCost(t), TILE_CEILING)).toBe(true);
    }
  });

  it('places the body by the mockup: low left in the morning, low right in the evening, across at night', () => {
    expect(bodyTOf(6)).toBeCloseTo(0.08);
    expect(bodyTOf(8)).toBeCloseTo(0.2);
    expect(bodyTOf(13)).toBeCloseTo(0.5);
    expect(bodyTOf(18)).toBeCloseTo(0.8);
    expect(bodyTOf(20.99)).toBeLessThan(0.93);
    expect(bodyTOf(21)).toBe(0);
    expect(bodyTOf(1.5)).toBeCloseTo(0.5);
    expect(bodyTOf(5.99)).toBeLessThanOrEqual(1);
    // within a band the body only moves on (time alone never takes a part away or jumps it back)
    for (let m = 0; m < 24 * 60 - 1; m++) {
      const a = m / 60;
      const b = (m + 1) / 60;
      if (bandOf(a) === bandOf(b)) expect(bodyTOf(b)).toBeGreaterThan(bodyTOf(a));
    }
  });

  it('turns the bands at 6, 8, 18 and 21 sharp', () => {
    expect([5.99, 6, 7.99, 8, 17.99, 18, 20.99, 21].map(bandOf)).toEqual([
      'night',
      'morning',
      'morning',
      'day',
      'day',
      'evening',
      'evening',
      'night',
    ]);
  });
});

describe('skyOfPlace: zones off the whole hour', () => {
  // 2026-01-15 00:00 UTC
  const instant = at('2026-01-15T00:20:00Z');
  it.each([
    ['Asia/Kolkata', 5.5 + 20 / 60, 'night'], // +5:30 → 05:50
    ['Asia/Kathmandu', 5.75 + 20 / 60, 'morning'], // +5:45 → 06:05
    ['America/St_Johns', 24 - 3.5 + 20 / 60, 'evening'], // −3:30 → 20:50 the day before
    ['Australia/Adelaide', 10.5 + 20 / 60, 'day'], // +10:30 (summer) → 10:50
    ['Asia/Tehran', 3.5 + 20 / 60, 'night'], // +3:30 → 03:50
  ] as const)('%s: the hour with its minutes', (zone, hour, band) => {
    const sky = skyOfPlace(instant, zone);
    expect(placeHour(instant, zone)).toBeCloseTo(hour % 24);
    expect(sky.band).toBe(band);
    expect(placeTime(instant, zone, 'UTC').band).toBe(band);
  });
  it('St. John’s 20:50 is still evening, 21:00 the night (the half hour decides)', () => {
    expect(skyOfPlace(at('2026-01-15T00:20:00Z'), 'America/St_Johns').band).toBe('evening');
    expect(skyOfPlace(at('2026-01-15T00:30:00Z'), 'America/St_Johns').band).toBe('night');
  });
});

describe('the moon of a night tile', () => {
  it('takes the phase of now, the same for every place', () => {
    const night = at('2026-11-24T23:00:00Z');
    const a = skyOfPlace(night, 'UTC');
    const b = skyOfPlace(night, 'Europe/Lisbon');
    expect(a.moon).toEqual(b.moon);
    expect(a.moon!.illum).toBeCloseTo(moonPhase(night).k, 5);
    const state = placeScene(a, 'dark', false, 11);
    expect(state.moon!.illum).toBeCloseTo(a.moon!.illum, 5);
    expect(skyKey(state)).toMatch(/^night/);
  });
  it('is gone with the weather’s "Mond und Himmelsereignisse" off, at new moon and by day', () => {
    const night = at('2026-11-24T23:00:00Z');
    expect(skyOfPlace(night, 'UTC', false).moon).toBeNull();
    expect(placeScene(skyOfPlace(night, 'UTC', false), 'light', false, 11).body.kind).toBe('none');
    // 2026-12-09: new moon
    let newMoon = at('2026-12-09T00:00:00Z');
    for (let h = -48; h <= 48; h++) {
      const ms = at('2026-12-09T00:00:00Z') + h * 3_600_000;
      if (moonPhase(ms).k < moonPhase(newMoon).k) newMoon = ms;
    }
    expect(skyOfPlace(newMoon, 'UTC').moon).toBeNull();
    expect(skyOfPlace(at('2026-11-24T12:00:00Z'), 'UTC').moon).toBeNull();
  });
  it('without a moon the night tile keeps its sky and horizon (only the body is left out)', () => {
    const t = tileScene(
      placeScene(skyOfPlace(at('2026-11-24T23:00:00Z'), 'UTC', false), 'light', false, 11),
      [220, 80],
      { bodyZone: [0.6, 1] },
    );
    expect(t.inner).not.toContain('data-layer="body"');
    expect(parts(t.inner, 'horizon-far') + parts(t.inner, 'horizon-near')).toBe(2);
  });
});

describe('the picture holds no word', () => {
  it('PlaceSky is numbers and flags only', () => {
    const sky = skyOfPlace(at('2026-11-24T23:00:00Z'), 'Asia/Tokyo');
    const strings = JSON.stringify(sky).match(/"[^"]*":"/g) ?? [];
    // the band is an id, never a text shown in the picture
    expect(strings).toEqual(['"band":"']);
  });
});

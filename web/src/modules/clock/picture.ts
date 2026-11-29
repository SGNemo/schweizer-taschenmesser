/**
 * The clock's picture (living scenes, package 5, docs/design/living-scenes/modules/clock.md): each place's tile is the
 * sky of its own hour over a low horizon. Pure: the instant comes from the caller (`useMinuteNow()`), the moon's phase
 * from `moonPhase` (one value for all places – the clock stores a zone, no position). The drawing is the kit's
 * (`SkyTile`); the module only says which sky.
 */
import { moonPhase } from '@/core/sky/core';
import { wallTime } from '@/core/time/zones';
import { defaultScene, type SceneState, type SceneTheme } from '@/core/weather/scene';
import { bandOf, type ClockBand } from './logic';

export interface PlaceSky {
  /** The band by the place's hour: the line's word and the sky (COPY §3). */
  band: ClockBand;
  /** Where the body stands on its way across the tile's right 40 % (0 left … 1 right). */
  bodyT: number;
  /** The moon of a night tile: lit share and side; null by day, at new moon or with the moon switched off. */
  moon: { illum: number; waxing: boolean } | null;
}

/**
 * The body's place by the hour (mockup `cards.js` `hourSky`, continuous in the minute): night 21–6 the moon from left
 * to right; morning 6–8 the sun low at the left (0.08–0.2); day 8–18 on its arc (0.2–0.8); evening 18–21 low at the
 * right (0.8–0.92).
 */
export function bodyTOf(hour: number): number {
  const band = bandOf(hour);
  if (band === 'night') return ((((hour - 21) % 24) + 24) % 24) / 9;
  if (band === 'morning') return 0.08 + (0.12 * (hour - 6)) / 2;
  if (band === 'day') return 0.2 + (0.6 * (hour - 8)) / 10;
  return 0.8 + (0.12 * (hour - 18)) / 3;
}

/** The hour (with its minutes) on the place's wall clock. */
export function placeHour(at: number, zone: string): number {
  const w = wallTime(at, zone);
  return w.h + w.mi / 60;
}

/** The sky of a place at an instant: band, body and moon. `moon` false = the weather's "Mond und Himmelsereignisse" off. */
export function skyOfPlace(at: number, zone: string, moon = true): PlaceSky {
  const hour = placeHour(at, zone);
  const band = bandOf(hour);
  const p = band === 'night' && moon ? moonPhase(at) : undefined;
  return {
    band,
    bodyT: bodyTOf(hour),
    moon: p && p.k >= 0.02 ? { illum: p.k, waxing: p.waxing } : null,
  };
}

/**
 * The kit's scene state for a place's sky: the weather's clear sky without the weather (as `clockSky` in
 * `core/scene/sharedSky.ts`), the morning in the day's sky with the sun low, the evening in the golden sky.
 */
export function placeScene(
  sky: PlaceSky,
  theme: SceneTheme,
  calm: boolean,
  month: number,
): SceneState {
  const base = defaultScene(theme, month, calm);
  const motionless = { level: 'full' as const, motion: false, event: undefined, eventAmount: 0 };
  if (sky.band !== 'night') {
    const phase = sky.band === 'evening' ? 'golden' : 'day';
    return {
      ...base,
      ...motionless,
      phase,
      body: { kind: 'sun', t: sky.bodyT },
      mode: 'clear',
    };
  }
  if (!sky.moon)
    return { ...base, ...motionless, phase: 'night', body: { kind: 'none', t: 0.5 }, mode: '' };
  return {
    ...base,
    ...motionless,
    phase: 'night',
    body: { kind: 'moon', t: sky.bodyT, alt: 40 },
    mode: 'clear',
    // lit side right while waxing, left while waning (as the shared sky draws it)
    moon: { illum: sky.moon.illum, tilt: sky.moon.waxing ? -90 : 90, size: 1 },
  };
}

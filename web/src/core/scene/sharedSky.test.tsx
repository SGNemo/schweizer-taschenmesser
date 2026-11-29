// @vitest-environment jsdom
import { cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { now, setNow } from '@/core/time/now';
import { cacheKey, writeCache } from '@/core/weather/cache';
import { SKY_KEYS, skyKey, type SceneState } from '@/core/weather/scene';
import { chooseWeatherPlace, getWeatherSettings, setWeatherSky } from '@/core/weather/settings';
import { clockPhase, clockSky, SKY_TONE, skyToneOf, useSharedSky } from './sharedSky';

beforeEach(async () => {
  await db.table('_settings').clear();
  localStorage.clear();
  vi.stubGlobal('fetch', vi.fn());
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  setNow();
});

describe('skyToneOf (CONCEPT-KIT §3)', () => {
  it('is total over every sky the weather draws, the phase winning over the weather', () => {
    expect(Object.keys(SKY_TONE).sort()).toEqual([...SKY_KEYS].sort());
    expect(SKY_TONE['night-rain']).toBe('night');
    expect(SKY_TONE.dawn).toBe('dusk');
    expect(SKY_TONE.storm).toBe('rain');
    expect(SKY_TONE.fog).toBe('overcast');
    expect(SKY_TONE.heat).toBe('day');
  });
});

describe('the clock sky (no place, weather off, no cache)', () => {
  it("follows the clock's four bands", () => {
    expect([0, 5.9, 6, 7, 17.9, 18, 20.9, 21, 23].map(clockPhase)).toEqual([
      'night',
      'night',
      'day',
      'day',
      'day',
      'golden',
      'golden',
      'night',
      'night',
    ]);
  });
  it('is clear, with the sun low early and late, the moon at night (none with the switch off)', () => {
    const at = (h: number) => new Date(2026, 6, 10, h, 0).getTime();
    const morning = clockSky(at(7), 'light', false, true);
    expect(morning.phase).toBe('day');
    expect(morning.body.kind).toBe('sun');
    expect(morning.body.t).toBeLessThan(0.1);
    expect(skyToneOf(morning)).toBe('day');
    expect(skyToneOf(clockSky(at(19), 'light', false, true))).toBe('golden');
    const night = clockSky(at(23), 'dark', false, true);
    expect(skyToneOf(night)).toBe('night');
    expect(night.season).toBe('summer');
    expect(clockSky(at(23), 'dark', false, false).moon).toBeUndefined();
    expect(clockSky(at(23), 'dark', false, false).body.kind).toBe('none');
  });
});

describe('useSharedSky', () => {
  const full = (s: SceneState) => {
    expect(s.level).toBe('full');
    expect(s.motion).toBe(false);
    expect(s.event).toBeUndefined();
  };
  it('without a place is the clock sky for the hour and the season, and never asks the network', async () => {
    setNow(() => new Date(2026, 0, 12, 19, 30).getTime());
    const { result } = renderHook(() => useSharedSky());
    await waitFor(() => expect(result.current.phase).toBe('golden'));
    expect(result.current.season).toBe('winter');
    expect(result.current.cond).toBe('clear');
    full(result.current);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("with a place and a cached forecast is the weather's scene, full, still and without its sky event", async () => {
    setNow(() => new Date(2026, 10, 24, 13, 0).getTime());
    await chooseWeatherPlace('Lindenau', 50.1, 10.2);
    const s = await getWeatherSettings();
    writeCache({
      key: cacheKey(s.lat, s.lon),
      at: now(),
      forecast: {
        temp: 4,
        group: 'rain',
        code: 63,
        time: '2026-11-24T13:00',
        rainFrom: '15',
        now: { night: false, cloud: 95 },
        days: [
          {
            date: '2026-11-24',
            min: 1,
            max: 6,
            group: 'rain',
            rain: 8,
            sunrise: '07:40',
            sunset: '16:25',
          },
        ],
      },
    });
    const { result } = renderHook(() => useSharedSky());
    await waitFor(() => expect(result.current.cond).toBe('rain'));
    full(result.current);
    expect(skyToneOf(result.current)).toBe('rain');
    expect(SKY_KEYS).toContain(skyKey(result.current));
    expect(fetch).not.toHaveBeenCalled();
  });
  it('drops the moon while "Mond und Himmelsereignisse" is off', async () => {
    setNow(() => new Date(2026, 10, 24, 23, 30).getTime());
    await setWeatherSky(false);
    const { result } = renderHook(() => useSharedSky());
    await waitFor(() => expect(result.current.phase).toBe('night'));
    await waitFor(() => expect(result.current.moon).toBeUndefined());
    expect(result.current.body.kind).toBe('none');
  });
});

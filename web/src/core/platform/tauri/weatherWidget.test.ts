// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import type { Forecast } from '@/core/weather/api';
import { cacheKey, type Cached } from '@/core/weather/cache';
import { DEFAULT_WEATHER, type WeatherSettings } from '@/core/weather/settings';
import { widgetWeather } from './weatherWidget';

const AT = new Date(2026, 11, 21, 14, 30).getTime();
const settings: WeatherSettings = {
  ...DEFAULT_WEATHER,
  place: 'Bern, Schweiz',
  lat: 46.95,
  lon: 7.45,
};
const forecast = (over: Partial<Forecast> = {}): Forecast => ({
  temp: 7,
  group: 'cloudy',
  code: 3,
  time: '2026-12-21T14:30',
  rainFrom: '17',
  days: [{ date: '2026-12-21', min: 2, max: 9, group: 'cloudy', rain: 70 }],
  ...over,
});
const cached = (f: Forecast, at = AT): Cached => ({ key: cacheKey(46.95, 7.45), at, forecast: f });
const input = (over: Partial<Parameters<typeof widgetWeather>[0]> = {}) => ({
  moduleOn: true,
  settings,
  cached: cached(forecast()),
  nowMs: AT,
  ...over,
});

describe('widgetWeather', () => {
  it('words the cached forecast: place, temperature, sky, range, rain, time', () => {
    const w = widgetWeather(input());
    expect(w).toMatchObject({
      place: 'Bern',
      temp: '7°',
      range: '9° / 2°',
      hint: 'ab 17 Uhr Regen',
      stamp: 'Stand Mo. 14:30',
      empty: '',
    });
    expect(w.sky).not.toBe('');
  });

  it('never hands over the coordinates', () => {
    expect(JSON.stringify(widgetWeather(input()))).not.toMatch(/46[.,]95|7[.,]45/);
  });

  it('no rain hint while it rains; „Kein Regen in Sicht“ without a coming rain', () => {
    expect(
      widgetWeather(input({ cached: cached(forecast({ group: 'rain', code: 61 })) })).hint,
    ).toBe('');
    expect(widgetWeather(input({ cached: cached(forecast({ rainFrom: undefined })) })).hint).toBe(
      'Kein Regen in Sicht',
    );
  });

  it('a stale forecast keeps its time but promises no rain hour', () => {
    const w = widgetWeather(input({ nowMs: AT + 3 * 60 * 60_000 }));
    expect(w.stamp).toBe('Stand Mo. 14:30');
    expect(w.hint).toBe('Kein Regen in Sicht');
  });

  it('says why there is nothing: module or weather off, no place, no forecast of this place', () => {
    expect(widgetWeather(input({ moduleOn: false }))).toMatchObject({
      temp: '',
      empty: 'Wetter ist in Nemo ausgeschaltet',
    });
    expect(widgetWeather(input({ settings: { ...settings, enabled: false } })).empty).toBe(
      'Wetter ist in Nemo ausgeschaltet',
    );
    expect(widgetWeather(input({ settings: { ...settings, place: '' } })).empty).toBe(
      'Wähle in Nemo einen Ort fürs Wetter',
    );
    expect(widgetWeather(input({ cached: undefined })).empty).toMatch(/Noch keine Vorhersage/);
    expect(
      widgetWeather(input({ cached: { ...cached(forecast()), key: cacheKey(52.52, 13.4) } })).temp,
    ).toBe('');
  });
});

describe('startWeatherWidget', () => {
  it('sends once and again only when the text changed', async () => {
    const { startWeatherWidget } = await import('./weatherWidget');
    const setWeather = vi.fn(async () => undefined);
    const stop = startWeatherWidget({
      setToday: vi.fn(),
      setWeather,
      setCalendar: vi.fn(),
      setMail: vi.fn(),
    });
    await vi.waitFor(() => expect(setWeather).toHaveBeenCalled());
    const { weatherBeat } = await import('@/core/weather/clock');
    weatherBeat();
    await new Promise((r) => setTimeout(r, 30));
    expect(setWeather).toHaveBeenCalledTimes(1);
    stop();
  });
});

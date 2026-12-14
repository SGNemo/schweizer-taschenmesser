// @vitest-environment jsdom
/**
 * The weather stays fresh while the app is open (maintainer 2026-12-02: "jede Stunde aktualisieren"): one shared clock
 * for every place that shows weather. The forecast is asked again once an hour, the sky follows the clock in between
 * without a request, nothing is asked while the page is hidden or the device offline, and a failure keeps the old value.
 */
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { now, setNow } from '@/core/time/now';
import type * as ApiModule from './api';
import type { Forecast } from './api';
import type * as SettingsModule from './settings';
import type * as OfficialModule from './warningsOfficial';
import { cacheKey, writeCache } from './cache';
import { WEATHER_TICK_MS } from './clock';
import { sceneOf } from './scene';
import { useWeather } from './useWeather';

const LAT = 50.1;
const LON = 8.7;
const HOUR = 3600_000;
const MIN = 60_000;

const fetchForecast = vi.hoisted(() => vi.fn());
vi.mock('./api', async (orig) => ({ ...(await orig<typeof ApiModule>()), fetchForecast }));
vi.mock('./settings', async (orig) => {
  const real = await orig<typeof SettingsModule>();
  const settings = {
    ...real.DEFAULT_WEATHER,
    enabled: true,
    place: 'Frankfurt',
    lat: 50.1,
    lon: 8.7,
  };
  return { ...real, useWeatherSettings: () => [settings, vi.fn()] };
});
vi.mock('./warningsOfficial', async (orig) => ({
  ...(await orig<typeof OfficialModule>()),
  refreshOfficial: () => Promise.resolve(),
}));

/** A winter day at the place: sunrise 08:00, sunset 16:30, read at 15:00 place time. */
function forecast(temp: number): Forecast {
  const hours = Array.from({ length: 48 }, (_, i) => {
    const h = i % 24;
    const day = i < 24 ? '01' : '02';
    return {
      time: `2026-12-${day}T${String(h).padStart(2, '0')}:00`,
      temp,
      group: 'clear' as const,
      rain: 0,
      night: h < 8 || h >= 17,
    };
  });
  return {
    temp,
    group: 'clear',
    code: 0,
    time: '2026-12-01T15:00',
    hours,
    days: [
      {
        date: '2026-12-01',
        min: 0,
        max: 5,
        group: 'clear',
        rain: 0,
        sunrise: '08:00',
        sunset: '16:30',
      },
    ],
  };
}

/** What a weather view draws: the temperature and the sky's phase, read at render like the real ones. */
const seen: { temp: number | undefined; phase: string | undefined }[] = [];
function Probe() {
  const w = useWeather();
  const phase = w
    ? sceneOf({
        forecast: w.forecast,
        at: w.at,
        nowMs: now(),
        lat: LAT,
        theme: 'light',
        calm: false,
        level: 'full',
        motion: false,
      }).phase
    : undefined;
  seen.push({ temp: w?.forecast.temp, phase });
  return <i data-testid="probe" data-temp={w?.forecast.temp} data-phase={phase} />;
}

let visibility: DocumentVisibilityState = 'visible';
let online = true;
const T0 = Date.UTC(2026, 11, 1, 14, 0);

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}
function setVisible(v: DocumentVisibilityState) {
  visibility = v;
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
}
const probe = () => document.querySelector('[data-testid="probe"]')!;

beforeEach(() => {
  vi.useFakeTimers({ now: T0 });
  setNow(() => Date.now());
  localStorage.clear();
  seen.length = 0;
  visibility = 'visible';
  online = true;
  vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
  vi.spyOn(navigator, 'onLine', 'get').mockImplementation(() => online);
  fetchForecast.mockReset();
  fetchForecast.mockResolvedValue(forecast(12));
  // a fresh value of the place, stored a moment ago
  writeCache({ key: cacheKey(LAT, LON), at: T0, forecast: forecast(4) });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  setNow();
});

describe('weather refresh while the app is open', () => {
  it('asks again after an hour – once for every view on the page – and swaps without a gap', async () => {
    render(
      <>
        <Probe />
        <Probe />
        <Probe />
      </>,
    );
    expect(fetchForecast).not.toHaveBeenCalled();
    await advance(59 * MIN);
    expect(fetchForecast).not.toHaveBeenCalled();
    await advance(HOUR - 59 * MIN + WEATHER_TICK_MS);
    expect(fetchForecast).toHaveBeenCalledTimes(1);
    expect(probe().getAttribute('data-temp')).toBe('12');
    // never an empty moment while the data was swapped
    expect(seen.every((s) => s.temp !== undefined)).toBe(true);
    // the next hour: once more, never per view
    await advance(HOUR + WEATHER_TICK_MS);
    expect(fetchForecast).toHaveBeenCalledTimes(2);
  });

  it('lets the sky follow the clock without a request (offline: none is possible)', async () => {
    online = false;
    render(<Probe />);
    expect(probe().getAttribute('data-phase')).toBe('day');
    // 15:00 → 17:15 place time: past sunset and dusk
    await advance(2 * HOUR + 15 * MIN);
    expect(fetchForecast).not.toHaveBeenCalled();
    expect(probe().getAttribute('data-phase')).toBe('night');
  });

  it('asks nothing while the page is hidden and catches up at once when it comes back', async () => {
    render(<Probe />);
    setVisible('hidden');
    await advance(3 * HOUR);
    expect(fetchForecast).not.toHaveBeenCalled();
    setVisible('visible');
    await advance(0);
    expect(fetchForecast).toHaveBeenCalledTimes(1);
    expect(probe().getAttribute('data-temp')).toBe('12');
  });

  it('catches up when the device comes back online', async () => {
    online = false;
    render(<Probe />);
    await advance(2 * HOUR);
    expect(fetchForecast).not.toHaveBeenCalled();
    online = true;
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    await advance(0);
    expect(fetchForecast).toHaveBeenCalledTimes(1);
  });

  it('keeps the old value on a failure and tries again at the next beat', async () => {
    // the service answers a few seconds after the beat that asked, with an error
    fetchForecast.mockImplementationOnce(
      () => new Promise((_, fail) => setTimeout(() => fail(new Error('down')), 3000)),
    );
    render(<Probe />);
    await advance(HOUR + 3000);
    expect(fetchForecast).toHaveBeenCalledTimes(1);
    expect(probe().getAttribute('data-temp')).toBe('4');
    // the very next beat, although the failure came 3 s after the beat that asked
    await advance(WEATHER_TICK_MS - 3000);
    expect(fetchForecast).toHaveBeenCalledTimes(2);
    expect(probe().getAttribute('data-temp')).toBe('12');
    expect(seen.every((s) => s.temp !== undefined)).toBe(true);
  });
});

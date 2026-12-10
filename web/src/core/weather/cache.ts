/**
 * Device-local cache of the last forecast (localStorage `tm-weather`, never synced): at most one request
 * per place and hour (asked again on the hour while the app is open, `clock.ts`), nothing requested while offline or
 * hidden, an older value is still shown with its time.
 */
import { z } from 'zod';
import { tWeather } from '@/strings.weather';
import { POLLEN_TYPES } from './air';
import { clearOfficial } from './warningsOfficial';
import type { Forecast } from './api';
import type { CodeGroup } from './logic';
import { weatherBeat } from './clock';

export const CACHE_KEY = 'tm-weather';
/** The last failed request (localStorage, device-local): no retry storm while the service is down. */
export const TRIED_KEY = 'tm-weather-tried';
/** A forecast stays fresh for this long; then the next beat of the weather clock asks again (maintainer 2026-12-02). */
export const WEATHER_TTL_MS = 60 * 60 * 1000;
/**
 * A value older than this says "Stand hh:mm": the hourly request was missed (offline, failing service), not merely due
 * – between the hour and the next beat the value is still the current one, so no hint flickers in each hour.
 */
export const WEATHER_STALE_MS = 90 * 60 * 1000;
/**
 * After a failed request the line waits this long before it asks again: a little less than the weather clock's beat
 * (5 minutes), so the next beat retries even when the failure came some seconds after the beat that asked.
 */
export const WEATHER_RETRY_MS = 4 * 60 * 1000;

export interface Cached {
  key: string;
  at: number;
  forecast: Forecast;
  /** Shape of the stored value; absent before round 2 (such a value stays valid and is asked again once). */
  v?: number;
}

/** Round 2: all 168 hours, the added hourly fields, the 15-minute rain and the hourly air index. */
export const CACHE_VERSION = 2;

/** Cache key of a position (already rounded by the settings). */
export const cacheKey = (lat: number, lon: number): string => `${lat},${lon}`;

export const groupSchema = z.custom<CodeGroup>(
  (v) => typeof v === 'string' && Object.hasOwn(tWeather.de.codes, v),
);
const num = z.number().finite().optional();
const hourSchema = z.object({
  time: z.string(),
  temp: z.number().finite(),
  group: groupSchema,
  code: num,
  rain: z.number().finite(),
  feels: num,
  mm: num,
  wind: num,
  gust: num,
  hum: num,
  uv: num,
  cloud: num,
  hpa: num,
  dir: num,
  night: z.boolean().optional(),
  snow: num,
  snowDepth: num,
  vis: num,
  cloudLow: num,
  cloudMid: num,
  cloudHigh: num,
  sunMin: num,
  dew: num,
  cape: num,
  freeze: num,
});
const soonSchema = z.object({ at: z.string(), mm: z.array(z.number().finite()).max(8) });
const daySchema = z.object({
  date: z.string(),
  min: z.number().finite(),
  max: z.number().finite(),
  group: groupSchema,
  code: num,
  rain: z.number().finite(),
  feelsMin: num,
  feelsMax: num,
  mm: num,
  wind: num,
  gust: num,
  uv: num,
  sunrise: z.string().optional(),
  sunset: z.string().optional(),
  sunMin: num,
  rainHours: num,
  dir: num,
});
const nowSchema = z.object({
  feels: num,
  hum: num,
  wind: num,
  gust: num,
  cloud: num,
  hpa: num,
  dir: num,
  night: z.boolean().optional(),
  snowDepth: num,
});
// Only known pollen types: a foreign key would reach `pollenLevel()` without limits and crash the
// open preview from a tampered value (a foreign value reads as absent, like everything else here).
const pollenSchema = z.partialRecord(z.enum(POLLEN_TYPES), z.number().finite());
const airSchema = z.object({
  now: z.object({ aqi: num, pm25: num, pm10: num, o3: num, no2: num, so2: num, dust: num }),
  pollen: pollenSchema,
  days: z.array(z.object({ date: z.string(), pollen: pollenSchema, aqi: num })),
  hours: z.array(z.object({ t: z.string(), aqi: z.number().finite() })).optional(),
});
/** `time`, `hours` and `days` are optional: a value cached before the preview stays valid for the line. */
const forecastSchema = z.object({
  temp: z.number().finite(),
  group: groupSchema,
  code: num,
  tz: z.string().optional(),
  rainFrom: z.string().optional(),
  time: z.string().optional(),
  hours: z.array(hourSchema).max(200).optional(),
  days: z.array(daySchema).optional(),
  now: nowSchema.optional(),
  air: airSchema.optional(),
  soon: soonSchema.optional(),
});
const cachedSchema = z.object({
  key: z.string(),
  at: z.number().finite(),
  forecast: forecastSchema,
  v: z.number().finite().optional(),
});
const triedSchema = z.object({ key: z.string(), at: z.number().finite() });

/** Parses a stored value; a damaged or foreign one is removed and reads as absent. */
function readStored<T>(storageKey: string, schema: z.ZodType<T>): T | undefined {
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return undefined;
    try {
      const parsed = schema.safeParse(JSON.parse(raw));
      if (parsed.success) return parsed.data;
    } catch {
      // Not JSON: treated like any other damaged value.
    }
    localStorage.removeItem(storageKey);
    return undefined;
  } catch {
    return undefined;
  }
}

export function readCache(): Cached | undefined {
  return readStored(CACHE_KEY, cachedSchema);
}

export function writeCache(value: Cached): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ ...value, v: CACHE_VERSION }));
  } catch {
    // Storage blocked: the line just asks again next time.
  }
  // every view of the weather shows the new value, also one that did not ask itself
  weatherBeat();
}

export function clearCache(): void {
  try {
    localStorage.removeItem(CACHE_KEY);
    localStorage.removeItem(TRIED_KEY);
  } catch {
    // Nothing to clear.
  }
  // The official warnings belong to the place; the Kp forecast is global and stays (handoff/03b "cache").
  clearOfficial();
}

export interface Tried {
  key: string;
  at: number;
}

export function readTried(): Tried | undefined {
  return readStored(TRIED_KEY, triedSchema);
}

/** Remembers a failed request so the next one waits `WEATHER_RETRY_MS`. */
export function noteTried(value: Tried): void {
  try {
    localStorage.setItem(TRIED_KEY, JSON.stringify(value));
  } catch {
    // Storage blocked: the line may ask again sooner, nothing else.
  }
}

/** Forgets a failed request: "Erneut versuchen" asks at once instead of waiting `WEATHER_RETRY_MS`. */
export function clearTried(): void {
  try {
    localStorage.removeItem(TRIED_KEY);
  } catch {
    // Nothing to clear.
  }
}

/** True while the cached value of this place is younger than an hour. */
export const isFresh = (cached: Cached | undefined, key: string, at: number): boolean =>
  !!cached && cached.key === key && at - cached.at < WEATHER_TTL_MS;

/** True when a value is so old that the hourly request was missed: the views say "Stand hh:mm". */
export const isStale = (at: number, nowMs: number): boolean => nowMs - at >= WEATHER_STALE_MS;

/**
 * A request is due when the value is not fresh (or, when the preview is open, has no preview data yet or was
 * stored before round 2),
 * the device is online and the last request for this place did not fail within the retry window.
 */
export const shouldFetch = (
  cached: Cached | undefined,
  key: string,
  at: number,
  online: boolean,
  tried?: Tried,
  needsPreview = false,
): boolean =>
  online &&
  (!isFresh(cached, key, at) ||
    (needsPreview &&
      cached !== undefined &&
      (!(cached.forecast.hours && cached.forecast.days) || cached.v !== CACHE_VERSION))) &&
  !(tried && tried.key === key && at - tried.at < WEATHER_RETRY_MS);

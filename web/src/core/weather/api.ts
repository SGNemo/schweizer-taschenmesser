/**
 * Open-Meteo (free, no key, CORS enabled): place search and a short forecast. Nothing but a place name
 * (search) or a rounded position (forecast) is sent. Failures throw `WeatherError`; the caller stays calm.
 */
import { getPlatform } from '@/core/platform';
import { z } from 'zod';
import { getLang } from '@/core/i18n/lang';
import type { Air } from './air';
import { parseAir } from './air';
import { codeGroup, rainFrom, type CodeGroup } from './logic';

export const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
export const FORECAST_URL = 'https://api.open-meteo.com/v1/forecast';
export const AIR_URL = 'https://air-quality-api.open-meteo.com/v1/air-quality';
export const TIMEOUT_MS = 8000;

export class WeatherError extends Error {
  constructor(message = 'weather') {
    super(message);
    this.name = 'WeatherError';
  }
}

export interface Place {
  label: string;
  lat: number;
  lon: number;
}

/**
 * One hour of the preview; `time` is the place's local `YYYY-MM-DDTHH:mm`, `rain` the chance in percent.
 * The detail fields are optional: values cached before the detail view have none of them.
 */
export interface HourRow {
  time: string;
  temp: number;
  group: CodeGroup;
  /** Raw WMO code beside the group (the word follows it); absent in older cached values. */
  code?: number;
  rain: number;
  /** Felt temperature, °C. */
  feels?: number;
  /** Precipitation of the hour, mm (one decimal). */
  mm?: number;
  /** Wind and gusts, km/h. */
  wind?: number;
  gust?: number;
  /** Relative humidity, percent. */
  hum?: number;
  uv?: number;
  /** Cloud cover, percent; pressure at sea level, hPa; wind direction, degrees (where it blows from). */
  cloud?: number;
  hpa?: number;
  dir?: number;
  /** True when the sun is down. */
  night?: boolean;
  /** Snowfall of the hour, cm (one decimal); snow on the ground, m (whole centimetres). */
  snow?: number;
  snowDepth?: number;
  /** Visibility, m. */
  vis?: number;
  /** Cloud cover in three heights, percent. */
  cloudLow?: number;
  cloudMid?: number;
  cloudHigh?: number;
  /** Minutes of sunshine in the hour, 0–60. */
  sunMin?: number;
  /** Dew point, °C. */
  dew?: number;
  /** Convective available potential energy, J/kg. */
  cape?: number;
  /** Height of the 0 °C level above sea level, m. */
  freeze?: number;
}

/** The next two hours in 15-minute steps: eight amounts (mm) from `at` (the place's local `YYYY-MM-DDTHH:mm`). */
export interface Soon {
  at: string;
  mm: number[];
}

/** One day of the preview; `date` is the place's local `YYYY-MM-DD`. */
export interface DayRow {
  date: string;
  min: number;
  max: number;
  group: CodeGroup;
  /** Raw WMO code; absent in older cached values. */
  code?: number;
  rain: number;
  feelsMin?: number;
  feelsMax?: number;
  mm?: number;
  wind?: number;
  gust?: number;
  uv?: number;
  /** Local `HH:mm`. */
  sunrise?: string;
  sunset?: string;
  /** Minutes of sunshine. */
  sunMin?: number;
  /** Hours with precipitation; dominant wind direction, degrees. */
  rainHours?: number;
  dir?: number;
}

/** The current values beyond temperature and word. */
export interface NowDetail {
  feels?: number;
  hum?: number;
  wind?: number;
  gust?: number;
  cloud?: number;
  hpa?: number;
  dir?: number;
  night?: boolean;
  /** Snow on the ground, metres, rounded down to whole centimetres. */
  snowDepth?: number;
}

export interface Forecast {
  temp: number;
  group: CodeGroup;
  /** Raw WMO code of now; absent in older cached values. */
  code?: number;
  /** The place's IANA time zone (the response's `timezone`); absent in older cached values. */
  tz?: string;
  /** "HH" of the first coming hour with rain, when there is one. */
  rainFrom?: string;
  /** The place's local time of the values (`YYYY-MM-DDTHH:mm`); absent in older cached values. */
  time?: string;
  /** Preview data; absent in values cached before the preview existed. */
  hours?: HourRow[];
  days?: DayRow[];
  /** Current detail (felt temperature, wind, humidity); absent in older cached values. */
  now?: NowDetail;
  /** Air quality and pollen; absent in older cached values and when that request failed. */
  air?: Air;
  /** Precipitation of the next two hours in 15-minute steps; absent in older cached values. */
  soon?: Soon;
}

/** Hours kept: the whole answer (seven days from today's midnight), today's past hours included. */
export const HOURS_KEPT = 168;
/** 15-minute steps asked for: the next two hours. */
export const SOON_STEPS = 8;

/** Round 2 (CONCEPT-INFO §4): more hourly variables in the same request; no new host. */
export const HOURLY_ADDED =
  'snowfall,snow_depth,visibility,cloud_cover_low,cloud_cover_mid,cloud_cover_high,sunshine_duration,dew_point_2m,cape,freezing_level_height';

const AIR_VARIABLES =
  'european_aqi,pm10,pm2_5,ozone,nitrogen_dioxide,sulphur_dioxide,alder_pollen,birch_pollen,grass_pollen,mugwort_pollen,olive_pollen,ragweed_pollen,dust';

type Fetch = typeof fetch;
/** Through the platform, so the connection log sees it and "Netzwerk sperren" applies. */
const platformFetch: Fetch = (input, init) => getPlatform().fetch(input, init);

const placesSchema = z.object({
  results: z
    .array(
      z.object({
        name: z.string(),
        admin1: z.string().optional(),
        country: z.string().optional(),
        latitude: z.number(),
        longitude: z.number(),
      }),
    )
    .optional(),
});

const series = z.array(z.number().nullable()).optional();
const stringSeries = z.array(z.string().nullable()).optional();

const forecastSchema = z.object({
  timezone: z.string().optional(),
  current: z.object({
    time: z.string(),
    temperature_2m: z.number(),
    weather_code: z.number(),
    apparent_temperature: z.number().nullable().optional(),
    relative_humidity_2m: z.number().nullable().optional(),
    wind_speed_10m: z.number().nullable().optional(),
    wind_gusts_10m: z.number().nullable().optional(),
    is_day: z.number().nullable().optional(),
    cloud_cover: z.number().nullable().optional(),
    pressure_msl: z.number().nullable().optional(),
    wind_direction_10m: z.number().nullable().optional(),
    snow_depth: z.number().nullable().optional(),
  }),
  hourly: z
    .object({
      time: z.array(z.string()),
      precipitation_probability: z.array(z.number().nullable()),
      temperature_2m: series,
      weather_code: series,
      apparent_temperature: series,
      precipitation: series,
      wind_speed_10m: series,
      wind_gusts_10m: series,
      relative_humidity_2m: series,
      uv_index: series,
      is_day: series,
      cloud_cover: series,
      pressure_msl: series,
      wind_direction_10m: series,
      snowfall: series,
      snow_depth: series,
      visibility: series,
      cloud_cover_low: series,
      cloud_cover_mid: series,
      cloud_cover_high: series,
      sunshine_duration: series,
      dew_point_2m: series,
      cape: series,
      freezing_level_height: series,
    })
    .optional(),
  minutely_15: z
    .object({
      time: z.array(z.string()),
      precipitation: series,
    })
    .optional(),
  daily: z
    .object({
      time: z.array(z.string()),
      weather_code: z.array(z.number().nullable()),
      temperature_2m_max: z.array(z.number().nullable()),
      temperature_2m_min: z.array(z.number().nullable()),
      precipitation_probability_max: z.array(z.number().nullable()),
      apparent_temperature_max: series,
      apparent_temperature_min: series,
      precipitation_sum: series,
      wind_speed_10m_max: series,
      wind_gusts_10m_max: series,
      uv_index_max: series,
      sunrise: stringSeries,
      sunset: stringSeries,
      sunshine_duration: series,
      precipitation_hours: series,
      wind_direction_10m_dominant: series,
    })
    .optional(),
});

type Hourly = NonNullable<z.infer<typeof forecastSchema>['hourly']>;
type Daily = NonNullable<z.infer<typeof forecastSchema>['daily']>;
type Current = z.infer<typeof forecastSchema>['current'];
type Minutely = NonNullable<z.infer<typeof forecastSchema>['minutely_15']>;

const round = (n: number | null | undefined): number | undefined =>
  n == null ? undefined : Math.round(n);
const round1 = (n: number | null | undefined): number | undefined =>
  n == null ? undefined : Math.round(n * 10) / 10;
/** "HH:mm" of an Open-Meteo local `YYYY-MM-DDTHH:mm`. */
const clock = (iso: string | null | undefined): string | undefined =>
  iso && iso.length >= 16 ? iso.slice(11, 16) : undefined;

/** Whole centimetres of a depth in metres, rounded down (a few millimetres are no snow cover). */
const depthM = (n: number | null | undefined): number | undefined =>
  n == null ? undefined : Math.floor(n * 100 + 1e-9) / 100;

/** Every hour from today's midnight on (today's past hours stay: a chosen day of package C needs them whole). */
function hourRowsOf(h: Hourly | undefined, nowIso: string): HourRow[] | undefined {
  if (!h?.temperature_2m || !h.weather_code) return undefined;
  const from = `${nowIso.slice(0, 10)}T00:00`;
  const rows: HourRow[] = [];
  h.time.forEach((time, i) => {
    const temp = h.temperature_2m![i];
    const code = h.weather_code![i];
    if (time < from || temp == null || code == null) return;
    const isDay = h.is_day?.[i];
    rows.push({
      time,
      temp: Math.round(temp),
      group: codeGroup(code),
      code,
      rain: Math.round(h.precipitation_probability[i] ?? 0),
      feels: round(h.apparent_temperature?.[i]),
      mm: round1(h.precipitation?.[i]),
      wind: round(h.wind_speed_10m?.[i]),
      gust: round(h.wind_gusts_10m?.[i]),
      hum: round(h.relative_humidity_2m?.[i]),
      uv: round1(h.uv_index?.[i]),
      cloud: round(h.cloud_cover?.[i]),
      hpa: round(h.pressure_msl?.[i]),
      dir: round(h.wind_direction_10m?.[i]),
      night: isDay == null ? undefined : isDay === 0,
      snow: round1(h.snowfall?.[i]),
      snowDepth: depthM(h.snow_depth?.[i]),
      vis: round(h.visibility?.[i]),
      cloudLow: round(h.cloud_cover_low?.[i]),
      cloudMid: round(h.cloud_cover_mid?.[i]),
      cloudHigh: round(h.cloud_cover_high?.[i]),
      sunMin: sunMinutes(h.sunshine_duration?.[i]),
      dew: round(h.dew_point_2m?.[i]),
      cape: round(h.cape?.[i]),
      freeze: round(h.freezing_level_height?.[i]),
    });
  });
  return rows.slice(0, HOURS_KEPT);
}

/** Seconds of sunshine in an hour as whole minutes, 0–60. */
const sunMinutes = (s: number | null | undefined): number | undefined =>
  s == null ? undefined : Math.min(60, Math.max(0, Math.round(s / 60)));

/**
 * Up to eight 15-minute amounts from the current quarter on; `undefined` when the answer has none from there on (a
 * gap is read as no rain, a missing series as nothing known).
 */
function soonOf(m: Minutely | undefined, nowIso: string): Soon | undefined {
  if (!m?.precipitation) return undefined;
  const minute = Number(nowIso.slice(14, 16));
  const quarter = `${nowIso.slice(0, 14)}${String(Math.floor(minute / 15) * 15).padStart(2, '0')}`;
  const start = m.time.findIndex((t) => t >= quarter);
  if (start < 0) return undefined;
  const mm = m.precipitation
    .slice(start, start + SOON_STEPS)
    .map((v) => Math.max(0, Math.round((v ?? 0) * 10) / 10));
  return { at: m.time[start]!, mm };
}

function dayRowsOf(d: Daily | undefined): DayRow[] | undefined {
  if (!d) return undefined;
  const rows: DayRow[] = [];
  d.time.forEach((date, i) => {
    const min = d.temperature_2m_min[i];
    const max = d.temperature_2m_max[i];
    const code = d.weather_code[i];
    if (min == null || max == null || code == null) return;
    const sun = d.sunshine_duration?.[i];
    rows.push({
      date,
      min: Math.round(min),
      max: Math.round(max),
      group: codeGroup(code),
      code,
      rain: Math.round(d.precipitation_probability_max[i] ?? 0),
      feelsMin: round(d.apparent_temperature_min?.[i]),
      feelsMax: round(d.apparent_temperature_max?.[i]),
      mm: round1(d.precipitation_sum?.[i]),
      wind: round(d.wind_speed_10m_max?.[i]),
      gust: round(d.wind_gusts_10m_max?.[i]),
      uv: round1(d.uv_index_max?.[i]),
      sunrise: clock(d.sunrise?.[i]),
      sunset: clock(d.sunset?.[i]),
      sunMin: sun == null ? undefined : Math.round(sun / 60),
      rainHours: round(d.precipitation_hours?.[i]),
      dir: round(d.wind_direction_10m_dominant?.[i]),
    });
  });
  return rows;
}

function nowOf(c: Current): NowDetail | undefined {
  const out = {
    feels: round(c.apparent_temperature),
    hum: round(c.relative_humidity_2m),
    wind: round(c.wind_speed_10m),
    gust: round(c.wind_gusts_10m),
    cloud: round(c.cloud_cover),
    hpa: round(c.pressure_msl),
    dir: round(c.wind_direction_10m),
    night: c.is_day == null ? undefined : c.is_day === 0,
    snowDepth: depthM(c.snow_depth),
  };
  return Object.values(out).some((v) => v !== undefined) ? out : undefined;
}

function parse<T>(schema: z.ZodType<T>, body: unknown): T {
  const out = schema.safeParse(body);
  if (!out.success) throw new WeatherError('shape');
  return out.data;
}

/**
 * One GET with a hard deadline over request and body: the signal aborts a standard fetch, the timer also ends a fetch
 * that ignores it (a native shell's, a stalled body), so a search never shows "Suche …" for ever (QA round 7, W2).
 */
async function getJson(url: string, f: Fetch): Promise<unknown> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new WeatherError('timeout')), TIMEOUT_MS);
  });
  try {
    return await Promise.race([
      (async () => {
        const res = await f(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
        if (!res.ok) throw new WeatherError(`http ${res.status}`);
        return (await res.json()) as unknown;
      })(),
      deadline,
    ]);
  } catch (e) {
    throw e instanceof WeatherError ? e : new WeatherError('network');
  } finally {
    clearTimeout(timer);
  }
}

/** Open-Meteo knows "pt", not "pt-BR". */
const apiLang = (): string => getLang().split('-')[0]!;

export async function searchPlaces(query: string, f: Fetch = platformFetch): Promise<Place[]> {
  const name = query.trim();
  if (name.length < 2) return [];
  const url = `${GEOCODING_URL}?${new URLSearchParams({ name, count: '5', language: apiLang(), format: 'json' })}`;
  const body = parse(placesSchema, await getJson(url, f));
  return (body.results ?? []).map((r) => ({
    label: [r.name, r.admin1 && r.admin1 !== r.name ? r.admin1 : undefined, r.country]
      .filter(Boolean)
      .join(', '),
    lat: r.latitude,
    lon: r.longitude,
  }));
}

export async function fetchForecast(
  lat: number,
  lon: number,
  f: Fetch = platformFetch,
): Promise<Forecast> {
  const url = `${FORECAST_URL}?${new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current:
      'temperature_2m,weather_code,apparent_temperature,relative_humidity_2m,wind_speed_10m,wind_gusts_10m,is_day,cloud_cover,pressure_msl,wind_direction_10m,snow_depth',
    hourly:
      'temperature_2m,weather_code,precipitation_probability,apparent_temperature,precipitation,wind_speed_10m,wind_gusts_10m,relative_humidity_2m,uv_index,is_day,cloud_cover,pressure_msl,wind_direction_10m,' +
      HOURLY_ADDED,
    minutely_15: 'precipitation',
    forecast_minutely_15: String(SOON_STEPS),
    daily:
      'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,apparent_temperature_max,apparent_temperature_min,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max,uv_index_max,sunrise,sunset,sunshine_duration,precipitation_hours,wind_direction_10m_dominant',
    timezone: 'auto',
    forecast_days: '7',
  })}`;
  // Air quality and pollen are a second, optional request to the same provider: if it fails or the
  // place has no data, the forecast stays complete without it.
  const airUrl = `${AIR_URL}?${new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current: AIR_VARIABLES,
    hourly: AIR_VARIABLES,
    timezone: 'auto',
    forecast_days: '5',
  })}`;
  const forecastBody = getJson(url, f);
  const airBody = getJson(airUrl, f).catch(() => undefined);
  const {
    timezone,
    current: c,
    hourly,
    daily,
    minutely_15,
  } = parse(forecastSchema, await forecastBody);
  const group = codeGroup(c.weather_code);
  return {
    temp: Math.round(c.temperature_2m),
    group,
    code: c.weather_code,
    tz: timezone,
    rainFrom: rainFrom(hourly?.time ?? [], hourly?.precipitation_probability ?? [], c.time, group),
    time: c.time,
    hours: hourRowsOf(hourly, c.time),
    days: dayRowsOf(daily),
    now: nowOf(c),
    air: parseAir(await airBody),
    soon: soonOf(minutely_15, c.time),
  };
}

/** The weather at a place right now: what a clock row shows (clock package 4). `night` from the provider's `is_day`. */
export interface NowShort {
  /** °C, rounded. */
  temp: number;
  group: CodeGroup;
  night: boolean;
}

/** The `current` list of `fetchNow`: the connection log tells the clock's request from the weather's by it. */
export const NOW_SHORT_FIELDS = 'temperature_2m,weather_code,is_day';

const nowShortSchema = z.object({
  current: z.object({
    temperature_2m: z.number().finite(),
    weather_code: z.number().int(),
    is_day: z.number().optional(),
  }),
});

/**
 * The lean request of "Wetter bei Orten" in the clock: only temperature, weather code and day/night now, nothing
 * hourly or daily (the connection log names it by that: `describeRequest`). Sends the rounded position only.
 */
export async function fetchNow(
  lat: number,
  lon: number,
  f: Fetch = platformFetch,
): Promise<NowShort> {
  const url = `${FORECAST_URL}?${new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current: NOW_SHORT_FIELDS,
    timezone: 'auto',
    forecast_days: '1',
  })}`;
  const { current: c } = parse(nowShortSchema, await getJson(url, f));
  return {
    temp: Math.round(c.temperature_2m),
    group: codeGroup(c.weather_code),
    night: c.is_day === 0,
  };
}

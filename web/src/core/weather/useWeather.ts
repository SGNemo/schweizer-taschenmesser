import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { now } from '@/core/time/now';
import { fetchForecast, type Forecast } from './api';
import {
  cacheKey,
  CACHE_VERSION,
  clearTried,
  isFresh,
  isStale,
  noteTried,
  readCache,
  readTried,
  shouldFetch,
  writeCache,
} from './cache';
import { pageVisible, useWeatherBeat } from './clock';
import { isWeatherActive, officialOn, useWeatherSettings } from './settings';
import { refreshOfficial } from './warningsOfficial';

export interface WeatherView {
  place: string;
  forecast: Forecast;
  /** Epoch ms of the values; the line shows "Stand hh:mm" when the hourly request was missed (`WEATHER_STALE_MS`). */
  at: number;
  stale: boolean;
}

/**
 * One request per place at a time: a second mount while it runs shares it instead of asking again. The answer is
 * stored once (one write, one beat of the weather clock), whatever number of views asked.
 */
let inflight: { key: string; promise: Promise<{ forecast: Forecast; at: number }> } | undefined;

function request(
  key: string,
  lat: number,
  lon: number,
): Promise<{ forecast: Forecast; at: number }> {
  if (inflight?.key === key) return inflight.promise;
  const promise = fetchForecast(lat, lon)
    .then((forecast) => {
      const at = now();
      writeCache({ key, at, forecast });
      return { forecast, at };
    })
    .finally(() => {
      if (inflight?.promise === promise) inflight = undefined;
    });
  inflight = { key, promise };
  return promise;
}

/**
 * Forecast of the chosen place, or `undefined` while there is none (no place, switched off, still
 * loading, nothing cached and not reachable). Never an error state: the line then simply is not there.
 * An older cached forecast of the same place is kept (marked stale) when offline or a request fails.
 * `needsPreview`: the preview is open, so a cached value without preview data is asked for once more.
 * While the app is open it looks again at every beat of the weather clock (`clock.ts`): the caller re-renders (its sky
 * follows the clock), and the forecast is asked again once it is an hour old – one request for all views.
 */
export function useWeather(needsPreview = false): WeatherView | undefined {
  return useWeatherRequest(needsPreview).view;
}

/**
 * `useWeather` plus whether a forecast is still on its way (`coming`): weather is on, nothing is shown yet, the
 * device is online, a request runs or is about to, and none has failed for this place in this mount. False once the
 * request failed, offline or switched off, so a page does not wait for a forecast that will not come (0b-8). It
 * assumes this mount joined the running request (it does whenever it would fetch): a request another mount started
 * alone does not re-render this one.
 */
export function useWeatherRequest(needsPreview = false): {
  view: WeatherView | undefined;
  coming: boolean;
  /**
   * No new forecast can come now: the device is offline or the last request of this place failed (QA round 8, O2).
   * The weather page shows its error card then, over the last stored value if there is one. False while `retry` runs.
   */
  failed: boolean;
  /** "Erneut versuchen": asks at once, also when the browser thinks it is offline and a failure was just noted. */
  retry: () => void;
} {
  const [settings] = useWeatherSettings();
  const [fetched, setFetched] = useState<{
    key: string;
    forecast: Forecast;
    at: number;
    v: number;
  }>();
  const active = !!settings && isWeatherActive(settings);
  const place = settings?.place ?? '';
  const lat = settings?.lat ?? 0;
  const lon = settings?.lon ?? 0;
  const key = cacheKey(lat, lon);
  // the weather clock's beat: re-read the stored value (another view may have stored a newer one) and look again
  const beat = useWeatherBeat();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `beat` is the reason to read the storage again
  const cached = useMemo(() => (active ? readCache() : undefined), [active, key, beat]);

  // the newer of what this mount fetched and what is stored: the old value stays until the new one is there
  const own = fetched?.key === key ? fetched : undefined;
  const stored = cached?.key === key ? cached : undefined;
  const hit = own && (!stored || own.at >= stored.at) ? own : stored;
  const [failedKey, setFailedKey] = useState<string>();

  // One request per place, preview need and stored value per mount: a re-render that only swaps the cached object must
  // not ask again; a new value (the next hour) may.
  // The answer is kept even if the effect re-ran meanwhile; only an unmounted hook stops listening.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const asked = useRef<string | undefined>(undefined);
  // "Erneut versuchen": the next run of the effect asks once whatever the browser says about the network.
  const force = useRef(false);
  const [round, setRound] = useState(0);
  const [retrying, setRetrying] = useState(false);
  const retry = useCallback(() => {
    clearTried();
    asked.current = undefined;
    force.current = true;
    setFailedKey(undefined);
    setRetrying(true);
    setRound((r) => r + 1);
  }, []);
  useEffect(() => {
    const forced = force.current;
    force.current = false;
    const online = forced || typeof navigator === 'undefined' || navigator.onLine !== false;
    // a hidden page asks nothing; the clock's beat on its return looks again at once
    if (!active || !pageVisible()) return;
    if (!shouldFetch(hit, key, now(), online, readTried(), needsPreview)) return;
    // never ask again for an answer this mount has just received (no loop on an answer without preview data)
    if (hit && hit === fetched && isFresh(hit, key, now())) return;
    const token = `${key}|${needsPreview}|${hit?.at ?? ''}`;
    if (asked.current === token) return;
    asked.current = token;
    request(key, lat, lon)
      .then(({ forecast: f, at }) => {
        if (mounted.current) {
          setFetched({ key, forecast: f, at, v: CACHE_VERSION });
          setFailedKey(undefined);
        }
      })
      .catch(() => {
        asked.current = undefined;
        noteTried({ key, at: now() });
        if (mounted.current) setFailedKey(key);
      })
      .finally(() => {
        if (mounted.current) setRetrying(false);
      });
  }, [active, key, lat, lon, hit, fetched, needsPreview, beat, round]);

  // Official warnings of the main place (package 3b): asked with the forecast, on their own key and schedule; nothing
  // leaves the device outside Germany, with the switch off or offline (`refreshOfficial` checks all of it).
  const official = active && officialOn(settings);
  useEffect(() => {
    if (official && place) void refreshOfficial(lat, lon, true);
  }, [official, place, lat, lon, fetched]);

  const online = typeof navigator === 'undefined' || navigator.onLine !== false;
  const failed = active && !!place && !retrying && (failedKey === key || !online);
  if (!active || !hit)
    return {
      view: undefined,
      failed,
      retry,
      coming:
        retrying ||
        (active &&
          !!place &&
          pageVisible() &&
          failedKey !== key &&
          (inflight?.key === key ||
            shouldFetch(hit, key, now(), online, readTried(), needsPreview))),
    };
  return {
    view: { place, forecast: hit.forecast, at: hit.at, stale: isStale(hit.at, now()) },
    coming: false,
    failed,
    retry,
  };
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { now } from '@/core/time/now';
import { fetchForecast, type Forecast } from '@/core/weather/api';
import { isStale, WEATHER_TTL_MS } from '@/core/weather/cache';
import { pageVisible, useWeatherBeat } from '@/core/weather/clock';
import { useWeatherRequest, type WeatherView } from '@/core/weather/useWeather';
import { isWeatherActive, useWeatherSettings, type ExtraPlace } from '@/core/weather/settings';

/** Forecasts of the extra places, per session only (the main place keeps its persistent cache). */
const memory = new Map<string, { at: number; forecast: Forecast }>();
const keyOf = (p: ExtraPlace) => `${p.lat},${p.lon}`;
/** Places asked right now: a beat during a request does not ask a second time. */
const pending = new Set<string>();

export interface ViewedForecast {
  /** Index in [main, ...extra]. */
  index: number;
  places: string[];
  weather: WeatherView | undefined;
  /** A forecast is still on its way: false once its request failed, offline or switched off (nothing will come). */
  loading: boolean;
  /** No new forecast can come now: offline or the last request failed (the page's error card, QA round 8 O2). */
  failed: boolean;
  /** "Erneut versuchen": asks the shown place at once. */
  retry: () => void;
}

/**
 * The forecast of the place shown on the weather page: index 0 is the main place (cached on the device, shared with the overview widget),
 * 1 and 2 are the extra places (fetched on demand, kept for the session). No data = `weather` undefined; `failed` says
 * that none can come now (offline or the request failed), `retry` asks again at once.
 */
export function useViewedForecast(requested: number): ViewedForecast {
  const [settings] = useWeatherSettings();
  const { view: main, coming, failed: mainFailed, retry: mainRetry } = useWeatherRequest(true);
  const extra = settings?.extra ?? [];
  const index = requested >= 1 && requested <= extra.length ? requested : 0;
  const target = index > 0 ? extra[index - 1] : undefined;
  const [fetched, setFetched] = useState<{ key: string; at: number; forecast: Forecast }>();
  const [failed, setFailed] = useState<string>();
  const targetKey = target ? keyOf(target) : undefined;
  // Like the main place: nothing is asked while weather is switched off or the device is offline.
  const online = typeof navigator === 'undefined' || navigator.onLine !== false;
  // "Erneut versuchen" on an extra place: one request whatever the browser says about the network.
  const [forced, setForced] = useState(0);
  const on = !!settings && isWeatherActive(settings);
  const active = on && (online || forced > 0);
  // Another place shown: a failure of an earlier visit no longer counts (coming back asks again).
  const [shownKey, setShownKey] = useState(targetKey);
  if (shownKey !== targetKey) {
    setShownKey(targetKey);
    setFailed(undefined);
  }

  // the weather clock (`core/weather/clock.ts`): an extra place shown is asked again on the hour like the main place
  const beat = useWeatherBeat();
  // the answer is kept even when a beat re-ran the effect meanwhile; only an unmounted hook stops listening
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (!target || !targetKey || !active || !pageVisible()) return;
    const hit = memory.get(targetKey);
    if ((hit && now() - hit.at < WEATHER_TTL_MS) || pending.has(targetKey)) return;
    const asked = forced;
    pending.add(targetKey);
    fetchForecast(target.lat, target.lon)
      .then((forecast) => {
        const entry = { at: now(), forecast };
        memory.set(targetKey, entry);
        if (mounted.current) setFetched({ key: targetKey, ...entry });
      })
      .catch(() => {
        if (mounted.current) setFailed(targetKey);
      })
      .finally(() => {
        pending.delete(targetKey);
        // the forced round is used up: the next beat follows the browser's online state again
        if (mounted.current && asked > 0) setForced(0);
      });
    // `forced` is a new round of "Erneut versuchen"
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target, targetKey, active, beat, forced]);
  const retryExtra = useCallback(() => {
    setFailed(undefined);
    setForced((n) => n + 1);
  }, []);

  const places = settings && settings.place ? [settings.place, ...extra.map((p) => p.label)] : [];
  if (!target)
    return { index, places, weather: main, loading: coming, failed: mainFailed, retry: mainRetry };
  const remembered = targetKey ? memory.get(targetKey) : undefined;
  const hit = fetched?.key === targetKey ? fetched : remembered;
  return {
    index,
    places,
    weather: hit
      ? {
          place: target.label,
          forecast: hit.forecast,
          at: hit.at,
          stale: isStale(hit.at, now()),
        }
      : undefined,
    loading: !hit && active && failed !== targetKey,
    failed: on && (failed === targetKey || (!online && forced === 0)),
    retry: retryExtra,
  };
}

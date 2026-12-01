import { useEffect, useRef, useState } from 'react';
import { requireNotice } from '@/core/legal/notices';
import { useSettings } from '@/core/settings/settings';
import { isNetworkBlocked } from '@/core/net/netlog';
import { now } from '@/core/time/now';
import { fetchNow, type NowShort } from '@/core/weather/api';
import { cacheKey, WEATHER_RETRY_MS } from '@/core/weather/cache';
import { weatherIcon } from '@/core/weather/icon';
import {
  noteNowFailed,
  nowDue,
  readNowStore,
  storeNow,
  type NowStore,
} from '@/core/weather/nowCache';
import { useWeatherSettings } from '@/core/weather/settings';
import { tWeather } from '@/strings.weather';
import { t } from '@/strings';
import { Icon } from '@/ui';
import { placeCoords, type StoredPlace } from '../repo';
import { settings, type ClockPrefs } from '../settings';
import styles from '../clock.module.css';

/**
 * "Wetter bei Orten" (package 4): the weather now next to each place of the city table. Off by default; on, it asks
 * open-meteo.com for the rounded position of each place at most once an hour, only while the page is open (the
 * minute tick re-checks), after the one-time notice. Never more than one request per position at a time.
 */

/** What a row shows: the value, "no weather for this place" (`zone`: no position), "not available", or nothing (off or still loading). */
export type RowWeather =
  { kind: 'value'; value: NowShort } | { kind: 'zone' } | { kind: 'unavailable' } | undefined;

/**
 * A value is shown up to this age: the hour it is fresh plus a short grace for the refresh (or one failed try).
 * Older, the row says "not available" instead of passing an old value off as "now".
 */
export const SHOW_OLD_MS = 75 * 60 * 1000;

const inflight = new Set<string>();

/** Offline or "Netzwerk sperren" on: nothing is asked (and nothing piles up in the connection log). */
const online = (): boolean =>
  (typeof navigator === 'undefined' || navigator.onLine !== false) && !isNetworkBlocked();

/** Pure: the row state of a place from the stored values. */
export function rowWeather(
  p: Pick<StoredPlace, 'lat' | 'lon' | 'zone' | 'label'>,
  store: NowStore,
  at: number,
  isOnline: boolean,
): RowWeather {
  const c = placeCoords(p);
  if (!c) return { kind: 'zone' };
  const entry = store[cacheKey(c[0], c[1])];
  // A negative age (the device clock was set back) counts as old.
  const age = entry?.at === undefined ? -1 : at - entry.at;
  if (entry?.value && age >= 0 && age < SHOW_OLD_MS) return { kind: 'value', value: entry.value };
  // Only a recent failure (no new try due yet) or offline reads as "not available"; an old failure while the next
  // request runs shows nothing, like any loading row.
  const failedAgo = entry?.failed === undefined ? -1 : at - entry.failed;
  if ((failedAgo >= 0 && failedAgo < WEATHER_RETRY_MS) || !isOnline) return { kind: 'unavailable' };
  return undefined;
}

/** The row states of the page's places; `undefined` while the switch (or the weather's own switch) is off. */
export function usePlaceWeather(
  places: readonly StoredPlace[] | undefined,
  at: number,
): ((p: StoredPlace) => RowWeather) | undefined {
  const [prefs] = useSettings('module.clock', settings.schema, settings.defaults);
  const [weather] = useWeatherSettings();
  const on = !!(prefs as ClockPrefs | undefined)?.weather && (weather?.enabled ?? false);
  const [store, setStore] = useState<NowStore>(readNowStore);
  const positions = (places ?? [])
    .map(placeCoords)
    .filter((c) => c !== undefined)
    .map((c) => cacheKey(c[0], c[1]));
  const wanted = [...new Set(positions)].join(';');
  // The page is open and the switches are on: a request still waiting (notice, queue) is dropped once the page closes
  // or a switch goes off (here or synced from another device), not sent later.
  const open = useRef(true);
  const onNow = useRef(on);
  useEffect(() => {
    onNow.current = on;
  }, [on]);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  // `at` (the minute tick) only re-checks what is due; nothing is asked twice within the hour.
  useEffect(() => {
    if (!on || !wanted) return;
    const stored = readNowStore();
    const due = wanted
      .split(';')
      .filter((key) => !inflight.has(key) && nowDue(stored[key], now(), online()));
    if (due.length === 0) return;
    for (const key of due) inflight.add(key);
    void (async () => {
      try {
        await requireNotice('clock-weather');
        // One after the other: at most twelve small requests, never a burst.
        for (const key of due) {
          if (!open.current || !onNow.current) break;
          const [lat, lon] = key.split(',').map(Number) as [number, number];
          try {
            storeNow(lat, lon, await fetchNow(lat, lon), now());
          } catch {
            noteNowFailed(lat, lon, now());
          }
          if (open.current) setStore(readNowStore());
        }
      } finally {
        for (const key of due) inflight.delete(key);
      }
    })();
  }, [on, wanted, at]);

  if (!on) return undefined;
  return (p) => rowWeather(p, store, at, online());
}

/** The row's weather: icon with the word (never colour alone), or a calm line; nothing while loading. */
export function PlaceWeatherLine({ weather }: { weather: RowWeather }) {
  const tw = tWeather.use();
  if (!weather) return null;
  if (weather.kind !== 'value')
    return (
      <span className={styles.weather} data-testid="clock-weather">
        {weather.kind === 'zone' ? t.clock.weather.none : t.clock.weather.unavailable}
      </span>
    );
  const { temp, group, night } = weather.value;
  return (
    <span className={styles.weather} data-testid="clock-weather">
      <Icon name={weatherIcon(group, night)} size={16} />
      <span>{t.clock.weather.now(tw.temp(temp), tw.codes[group])}</span>
    </span>
  );
}

/** The weather part of the row's accessible name; empty without a value. */
export function weatherAria(weather: RowWeather): string {
  if (!weather) return '';
  const tw = tWeather.get();
  if (weather.kind === 'value')
    return t.clock.weather.aria(tw.temp(weather.value.temp), tw.codes[weather.value.group]);
  return weather.kind === 'zone' ? t.clock.weather.none : t.clock.weather.unavailable;
}

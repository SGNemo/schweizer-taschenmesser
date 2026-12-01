import { useEffect, useRef, useState } from 'react';
import { requireNotice } from '@/core/legal/notices';
import { useSettings } from '@/core/settings/settings';
import { now } from '@/core/time/now';
import { fetchNow, type NowShort } from '@/core/weather/api';
import { cacheKey } from '@/core/weather/cache';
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

/** What a row shows: the value, "no weather for zones", "not available", or nothing (off or still loading). */
export type RowWeather =
  { kind: 'value'; value: NowShort } | { kind: 'zone' } | { kind: 'unavailable' } | undefined;

/** An older value is still shown after a failed request, up to this age. */
export const SHOW_OLD_MS = 3 * 60 * 60 * 1000;

const inflight = new Set<string>();

const online = (): boolean => typeof navigator === 'undefined' || navigator.onLine !== false;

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
  if (entry?.value && entry.at !== undefined && at - entry.at < SHOW_OLD_MS)
    return { kind: 'value', value: entry.value };
  if (entry?.failed !== undefined || !isOnline) return { kind: 'unavailable' };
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
  // The page is open: a request still waiting (notice, queue) is dropped once it closes, not sent later.
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => {
      open.current = false;
    };
  }, []);

  // `at` (the minute tick) only re-checks what is due; nothing is asked twice within the hour.
  useEffect(() => {
    if (!on || !wanted) return;
    const due = wanted
      .split(';')
      .filter((key) => !inflight.has(key) && nowDue(readNowStore()[key], now(), online()));
    if (due.length === 0) return;
    for (const key of due) inflight.add(key);
    void (async () => {
      try {
        await requireNotice('clock-weather');
        // One after the other: at most twelve small requests, never a burst.
        for (const key of due) {
          if (!open.current) break;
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
        {weather.kind === 'zone' ? t.clock.weather.zoneOnly : t.clock.weather.unavailable}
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
  return weather.kind === 'zone' ? t.clock.weather.zoneOnly : t.clock.weather.unavailable;
}

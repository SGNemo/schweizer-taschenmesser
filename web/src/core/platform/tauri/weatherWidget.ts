/**
 * The Android home-screen widget „Wetter“: the main place's forecast as the overview's weather card shows it (place,
 * temperature, the sky's word, the rain hint) plus today's highest and lowest, worded here and handed to the
 * `home-widgets` plugin. Read from the forecast already cached on this device (`core/weather/cache.ts`); this never
 * asks the network – the app's weather views do, and every stored forecast beats the weather clock, which sends again.
 * The place's short name crosses, never its coordinates. Sent only when the text changed.
 */
import { liveQuery } from 'dexie';
import { dateTimeFormat } from '@/core/i18n/format';
import { onLangChange } from '@/core/i18n/lang';
import { loadModuleStates } from '@/core/modules/activation';
import { now } from '@/core/time/now';
import { cacheKey, isStale, readCache, type Cached } from '@/core/weather/cache';
import { onWeatherBeat } from '@/core/weather/clock';
import { placeNowIso, rainsNow } from '@/core/weather/logic';
import { conditionId, sceneHourOf } from '@/core/weather/scene';
import { getWeatherSettings, isWeatherActive, type WeatherSettings } from '@/core/weather/settings';
import { tHomeWidgets } from '@/strings.homeWidgets';
import { tWeather } from '@/strings.weather';
import { tWeatherPage } from '@/strings.weatherPage';
import type { HomeWidgetsService, WidgetWeather } from '../types';

const blank = (empty: string): WidgetWeather => ({
  place: '',
  temp: '',
  sky: '',
  range: '',
  hint: '',
  stamp: '',
  empty,
});

export interface WeatherWidgetInput {
  /** Whether the weather module is on (Modul-Bibliothek). */
  moduleOn: boolean;
  settings: WeatherSettings;
  cached: Cached | undefined;
  nowMs: number;
}

/** The snapshot for the given state (pure). */
export function widgetWeather({
  moduleOn,
  settings,
  cached,
  nowMs,
}: WeatherWidgetInput): WidgetWeather {
  const s = tHomeWidgets.get().weather;
  if (!moduleOn || !settings.enabled) return blank(s.off);
  if (!isWeatherActive(settings)) return blank(s.noPlace);
  if (!cached || cached.key !== cacheKey(settings.lat, settings.lon)) return blank(s.none);
  const tx = tWeather.get();
  const tp = tWeatherPage.get();
  const f = cached.forecast;
  const nowIso = placeNowIso(f, cached.at, nowMs);
  const stale = isStale(cached.at, nowMs);
  const day = f.days?.find((d) => d.date === nowIso.slice(0, 10));
  // While it rains the word already says so: no hint (as on the overview's card).
  const hint = rainsNow(f.code, f.group)
    ? ''
    : f.rainFrom && !stale
      ? tp.widgetRain(f.rainFrom)
      : tp.widgetDry;
  return {
    place: settings.place.split(',')[0]!.trim(),
    temp: tx.temp(f.temp),
    sky: tx.conditions[conditionId(f.code, f.group, sceneHourOf(f, nowIso))],
    range: day ? s.range(tx.temp(day.max), tx.temp(day.min)) : '',
    hint,
    stamp: tx.asOf(dateTimeFormat({ hour: '2-digit', minute: '2-digit' }).format(cached.at)),
    empty: '',
  };
}

/** Reads the current state (settings, module switch, cache) and words it. */
export async function composeWidgetWeather(): Promise<WidgetWeather> {
  const [states, settings] = await Promise.all([loadModuleStates(), getWeatherSettings()]);
  return widgetWeather({
    moduleOn: states.weather === true,
    settings,
    cached: readCache(),
    nowMs: now(),
  });
}

/**
 * Keeps the widget „Wetter“ current while the app runs: when the weather settings or the module switch change, at
 * every beat of the weather clock (a stored forecast, every
 * 5 minutes while visible, back online) and when the language changes. Returns a stop function. A failing send is
 * ignored: the widget keeps its last snapshot.
 */
export function startWeatherWidget(widgets: HomeWidgetsService): () => void {
  let last = '';
  let stopped = false;
  const push = (weather: WidgetWeather) => {
    if (stopped) return;
    const text = JSON.stringify(weather);
    if (text === last) return;
    last = text;
    void widgets.setWeather(weather).catch(() => undefined);
  };
  const send = () => void composeWidgetWeather().then(push, () => undefined);
  // The settings and the module switch live in the database: a new place or the switch sends at once.
  const sub = liveQuery(composeWidgetWeather).subscribe({ next: push, error: () => undefined });
  const stopBeat = onWeatherBeat(send);
  const stopLang = onLangChange(send);
  return () => {
    stopped = true;
    sub.unsubscribe();
    stopBeat();
    stopLang();
  };
}

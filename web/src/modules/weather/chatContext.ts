/**
 * `contributions.chatContext`: the forecast as context of a chat, read only when the person made the weather visible
 * in that chat (and, for an API provider, after the chat's preview). Read-only and offline: it reads the forecast the
 * module already cached on this device (`core/weather/cache.ts`) and never asks open-meteo itself, so a question
 * costs no request. What goes in: the place's name as the person typed it, the time of the values, now, the next
 * hours in three-hour steps and today plus six days. The rounded position never goes in. The lines are model-facing
 * data in German, like the rest of the chat's lookups (`core/ai/access`).
 */
import type { ChatContextSource } from '@/core/modules/types';
import { tWeather } from '@/strings.weather';
import { cacheKey, isStale, readCache, type Cached } from '@/core/weather/cache';
import { dayRows, hourRows, placeNowIso } from '@/core/weather/logic';
import type { CodeGroup } from '@/core/weather/logic';
import { getWeatherSettings, isWeatherActive, type WeatherSettings } from '@/core/weather/settings';
import { now } from '@/core/time/now';

/** Hours listed: the next twelve in three-hour steps. */
export const HOUR_STEP = 3;
export const HOURS_SHOWN = 4;

const WEEKDAY = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'] as const;
const weekday = (date: string) => WEEKDAY[new Date(`${date}T00:00:00Z`).getUTCDay()]!;
const word = (g: CodeGroup) => tWeather.de.codes[g];
const deg = (n: number) => `${Math.round(n)} °C`;
const mm = (n: number) => `${String(Math.round(n * 10) / 10).replace('.', ',')} mm`;
const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

export const NO_PLACE =
  'Wetter: kein Ort gewählt (Einstellungen → Verbindungen → Wetter). Keine Vorhersage auf dem Gerät.';
export const SWITCHED_OFF = 'Wetter: in Einstellungen → Verbindungen ausgeschaltet.';
export const NO_FORECAST =
  'Wetter: noch keine Vorhersage auf dem Gerät gespeichert. Das Wetter einmal öffnen, dann ist sie da.';

/** The text of a cached forecast: pure, so the budget rule is testable without storage. */
export function weatherText(
  settings: Pick<WeatherSettings, 'place'>,
  cached: Pick<Cached, 'at' | 'forecast'>,
  nowMs: number,
  budget: number,
): { text: string; dropped?: string } {
  const f = cached.forecast;
  const at = placeNowIso(f, cached.at, nowMs);
  const fetched = placeNowIso(f, cached.at, cached.at);
  const head = `Wetter für ${oneLine(settings.place)} (Werte von ${fetched.replace('T', ' ')})`;
  const nowParts = [
    deg(f.temp),
    word(f.group),
    f.now?.feels !== undefined ? `gefühlt ${deg(f.now.feels)}` : undefined,
    f.now?.wind !== undefined ? `Wind ${Math.round(f.now.wind)} km/h` : undefined,
    f.now?.hum !== undefined ? `Luftfeuchte ${Math.round(f.now.hum)} %` : undefined,
  ].filter(Boolean);
  const hours = hourRows(f, at)
    .filter((_, i) => i % HOUR_STEP === 0)
    .slice(0, HOURS_SHOWN)
    .map((h) => `${h.time.slice(11, 16)} ${deg(h.temp)} ${word(h.group)}, Regen ${h.rain} %`);
  const days = dayRows(f, at.slice(0, 10)).map(
    (d) =>
      `- ${weekday(d.date)} ${d.date}: ${deg(d.min)} bis ${deg(d.max)}, ${word(d.group)}, Regen ${d.rain} %${
        d.mm ? ` (${mm(d.mm)})` : ''
      }`,
  );
  const lines = [
    head,
    `${isStale(cached.at, nowMs) ? 'Zuletzt gemessen' : 'Jetzt'}: ${nowParts.join(', ')}`,
    ...(hours.length > 0 ? [`Nächste Stunden: ${hours.join(' · ')}`] : []),
    ...(days.length > 0 ? ['Tage:', ...days] : []),
  ];
  // Over the budget: the farthest days go first, then the hours.
  let dropped = 0;
  while (lines.join('\n').length > budget && lines.length > 2) {
    lines.pop();
    dropped++;
  }
  const text = lines.join('\n').slice(0, Math.max(0, budget));
  return dropped > 0 ? { text, dropped: `${dropped} Zeilen` } : { text };
}

const source: ChatContextSource = {
  async build({ budget }) {
    const settings = await getWeatherSettings();
    if (!settings.enabled) return { text: SWITCHED_OFF };
    if (!isWeatherActive(settings)) return { text: NO_PLACE };
    const cached = readCache();
    if (!cached || cached.key !== cacheKey(settings.lat, settings.lon))
      return { text: NO_FORECAST };
    return weatherText(settings, cached, now(), budget);
  },
};

export default source;

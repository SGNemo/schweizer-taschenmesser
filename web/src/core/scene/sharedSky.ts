import { useEffect, useMemo, useState } from 'react';
import { useModuleStates } from '@/core/modules/activation';
import { moonPhase } from '@/core/sky/core';
import { moonNow } from '@/core/sky/moonDay';
import { now } from '@/core/time/now';
import { cacheKey, readCache } from '@/core/weather/cache';
import {
  defaultScene,
  sceneOf,
  skyKey,
  type SceneState,
  type SceneTheme,
  type SkyKey,
} from '@/core/weather/scene';
import { isWeatherActive, skyOn, useWeatherSettings } from '@/core/weather/settings';
import { useSceneEnv } from '@/ui/scene/useSceneEnv';
import { moonInputOf } from '@/ui/weather-scene/useSmallScene';

/**
 * The shared sky (living scenes, CONCEPT-KIT §3): one sky for every picture of the app window – the weather's current
 * scene when the weather has a place and a cached forecast, otherwise the clock's sky. Always the full level, never
 * moving, never a sky event (rainbow, meteors, eclipses stay the weather's); the weather's switch "Mond und
 * Himmelsereignisse" applies (off: no moon). Never a request: it reads only what the weather already cached.
 */

/** The day's tone behind the overview's cards (CONCEPT-HOME §2). */
export type SkyTone = 'day' | 'golden' | 'dusk' | 'night' | 'overcast' | 'rain' | 'snow';

/** Total over the weather's skies: the phase wins over the weather (CONCEPT-KIT §3). */
export const SKY_TONE: { readonly [K in SkyKey]: SkyTone } = {
  night: 'night',
  'night-full': 'night',
  'night-overcast': 'night',
  'night-rain': 'night',
  'night-snow': 'night',
  'night-fog': 'night',
  dawn: 'dusk',
  dusk: 'dusk',
  'eclipse-sky': 'dusk',
  golden: 'golden',
  day: 'day',
  heat: 'day',
  overcast: 'overcast',
  drizzle: 'overcast',
  fog: 'overcast',
  dust: 'overcast',
  rain: 'rain',
  storm: 'rain',
  snow: 'snow',
};

export const skyToneOf = (state: SceneState): SkyTone => SKY_TONE[skyKey(state)];

/** The clock's four bands (night 21–6, day 6–18 with the sun low 6–8, golden 18–21) for a local hour. */
export function clockPhase(hour: number): 'night' | 'day' | 'golden' {
  if (hour < 6 || hour >= 21) return 'night';
  return hour < 18 ? 'day' : 'golden';
}

/**
 * The sky without the weather: `defaultScene` with the phase from the device clock, a clear sky, the sun on its way
 * from 6 to 21 (low from 6 to 8 and in the golden hours) and at night the moon of `moonPhase` (none with `moon` off
 * or at new moon).
 */
export function clockSky(ms: number, theme: SceneTheme, calm: boolean, moon: boolean): SceneState {
  const d = new Date(ms);
  const hour = d.getHours() + d.getMinutes() / 60;
  const base = defaultScene(theme, d.getMonth() + 1, calm);
  const phase = clockPhase(hour);
  if (phase !== 'night') {
    const t = Math.min(1, Math.max(0, (hour - 6) / 15));
    return { ...base, phase, body: { kind: 'sun', t }, mode: 'clear' };
  }
  const p = moon ? moonPhase(ms) : undefined;
  if (!p || p.k < 0.02) return { ...base, phase, body: { kind: 'none', t: 0.5 }, mode: '' };
  return {
    ...base,
    phase,
    body: { kind: 'moon', t: 0.5, alt: 40 },
    mode: 'clear',
    // lit side right while waxing (`tiltRotation(-90)` = 0), left while waning
    moon: { illum: p.k, tilt: p.waxing ? -90 : 90, size: 1 },
  };
}

/** The shared sky's rules on any state: the full level, no motion, no sky event. */
export const asShared = (s: SceneState): SceneState => ({
  ...s,
  level: 'full',
  motion: false,
  event: undefined,
  eventAmount: 0,
});

/** The current minute (epoch ms at its start), re-rendering when the next one begins. */
function useMinute(): number {
  const [minute, setMinute] = useState(() => Math.floor(now() / 60_000) * 60_000);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const m = Math.floor(now() / 60_000) * 60_000;
      setMinute(m);
      timer = setTimeout(tick, Math.max(1000, m + 60_000 - now()));
    };
    timer = setTimeout(tick, Math.max(1000, minute + 60_000 - now()));
    return () => clearTimeout(timer);
    // the first timer is set once; each tick sets the next
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return minute;
}

/** The shared sky for the whole app window, refreshed once a minute (CONCEPT-KIT §3). */
export function useSharedSky(): SceneState {
  const env = useSceneEnv();
  const [settings] = useWeatherSettings();
  const states = useModuleStates();
  const minute = useMinute();
  const moonOn = skyOn(settings);
  const weatherOn = states?.weather !== false && !!settings && isWeatherActive(settings);
  const lat = settings?.lat ?? 0;
  const lon = settings?.lon ?? 0;
  return useMemo(() => {
    const cached = weatherOn ? readCache() : undefined;
    if (cached && cached.key === cacheKey(lat, lon)) {
      const moon = moonOn ? moonNow(minute, lat, lon, cached.forecast.tz) : undefined;
      return asShared(
        sceneOf({
          forecast: cached.forecast,
          at: cached.at,
          nowMs: minute,
          lat,
          theme: env.theme,
          calm: env.calm,
          level: 'full',
          motion: false,
          moon: moon ? moonInputOf(moon) : undefined,
        }),
      );
    }
    return asShared(clockSky(minute, env.theme, env.calm, moonOn));
  }, [weatherOn, lat, lon, minute, moonOn, env.theme, env.calm]);
}

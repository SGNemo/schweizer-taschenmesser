import { useSyncExternalStore } from 'react';

/**
 * One clock for every place that shows the weather (weather page, overview, cockpit, cards; maintainer 2026-12-02:
 * "jede Stunde aktualisieren"). It only says "look again": every weather view re-renders, its sky follows the clock
 * (time of day, sun and moon, the hour of "Jetzt") without a request, and `useWeatherRequest` asks the forecast again
 * once its value is older than `WEATHER_TTL_MS` – the shared request in `useWeather` makes that one request for the
 * whole page, never one per card. A calm beat, no animation: once every `WEATHER_TICK_MS` while the page is visible,
 * at once when it becomes visible again or the device comes back online, and after every stored forecast (so a view
 * that did not ask itself shows the new value too). Hidden: no beat, nothing re-renders, nothing is asked.
 */
export const WEATHER_TICK_MS = 5 * 60_000;

let beat = 0;
const listeners = new Set<() => void>();
let stop: (() => void) | undefined;

const hidden = (): boolean =>
  typeof document !== 'undefined' && document.visibilityState === 'hidden';

/** Tells every weather view to look again (a new value stored, the page back, the network back). */
export function weatherBeat(): void {
  beat++;
  for (const l of [...listeners]) l();
}

function start(): () => void {
  const timer = setInterval(() => {
    if (!hidden()) weatherBeat();
  }, WEATHER_TICK_MS);
  const onVisible = () => {
    if (!hidden()) weatherBeat();
  };
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('online', weatherBeat);
  return () => {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('online', weatherBeat);
  };
}

function subscribe(l: () => void): () => void {
  listeners.add(l);
  if (!stop && typeof window !== 'undefined') stop = start();
  return () => {
    listeners.delete(l);
    if (listeners.size === 0) {
      stop?.();
      stop = undefined;
    }
  };
}

const read = (): number => beat;

/** Calls `listener` at every beat (outside React: the Android widget „Wetter“); returns the unsubscribe. */
export const onWeatherBeat = (listener: () => void): (() => void) => subscribe(listener);

/** The clock's beat: a number that changes whenever the weather views should look again. */
export function useWeatherBeat(): number {
  return useSyncExternalStore(subscribe, read, read);
}

/** True while the page can be seen: nothing is asked for a hidden page. */
export const pageVisible = (): boolean => !hidden();

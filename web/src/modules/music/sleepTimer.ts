import { useEffect, useRef, useSyncExternalStore } from 'react';
import { now } from '@/core/time/now';
import type { NowPlayingHandle } from './useNowPlaying';

/**
 * The sleep timer: pauses Spotify at a set time (15–60 min) or when the song that plays now ends. Device-local
 * (`tm-music-sleep`: the end time only, never a title), off by default, one tap ends it. It runs only while Nemo is
 * open: the module service arms the one timer (no page or widget needed); an end that passed while Nemo was closed is
 * dropped, never acted on later.
 */
export const SLEEP_KEY = 'tm-music-sleep';
export const SLEEP_MINUTES = [15, 30, 45, 60] as const;
/** An end older than this when Nemo opens again is forgotten instead of pausing late. */
const STALE_MS = 60_000;

export interface SleepTimer {
  /** Epoch ms when the music pauses. */
  at: number;
  /** `track`: set to the end of the song that played then. */
  mode: 'time' | 'track';
}

let state: SleepTimer | undefined = read();
const listeners = new Set<() => void>();

function read(): SleepTimer | undefined {
  try {
    const raw = JSON.parse(localStorage.getItem(SLEEP_KEY) ?? 'null') as Partial<SleepTimer> | null;
    if (!raw || typeof raw.at !== 'number' || !Number.isFinite(raw.at)) return undefined;
    // An end that passed while Nemo was closed is never acted on: it goes when Nemo starts.
    if (raw.at <= now()) {
      localStorage.removeItem(SLEEP_KEY);
      return undefined;
    }
    return { at: raw.at, mode: raw.mode === 'track' ? 'track' : 'time' };
  } catch {
    return undefined;
  }
}

function write(next: SleepTimer | undefined): void {
  state = next;
  try {
    if (next) localStorage.setItem(SLEEP_KEY, JSON.stringify(next));
    else localStorage.removeItem(SLEEP_KEY);
  } catch {
    // Storage blocked: the timer lasts while the page is open.
  }
  arm();
  listeners.forEach((l) => l());
}

/** The end time for "in n minutes" or "at the end of this song" (`undefined` when the song's end is not known). */
export function sleepEnd(
  choice: number | 'track',
  reading?: { progressMs?: number; durationMs?: number; readAt: number; playing?: boolean },
): SleepTimer | undefined {
  if (choice !== 'track') return { at: now() + choice * 60_000, mode: 'time' };
  // A paused song has no end in sight.
  if (!reading?.playing || !reading.durationMs || reading.progressMs === undefined)
    return undefined;
  const left = Math.max(0, reading.durationMs - reading.progressMs - (now() - reading.readAt));
  return { at: now() + left, mode: 'track' };
}

export function setSleep(next: SleepTimer | undefined): void {
  write(next);
}

/** The timer that is set, if any (pure: the store's snapshot; a timer long past reads as none). */
export function currentSleep(): SleepTimer | undefined {
  return state && state.at >= now() - STALE_MS ? state : undefined;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The timer for the view (re-renders when it is set, ends or is switched off). */
export function useSleep(): SleepTimer | undefined {
  return useSyncExternalStore(subscribe, currentSleep, () => undefined);
}

let armed: { at: number; timer: ReturnType<typeof setTimeout> } | undefined;
/** The pause of a player on screen (it also updates what the player shows). */
let pause: { run: () => void } | undefined;
/** The module service's pause: works with no player on screen (reads, then pauses only what plays). */
let headless: (() => Promise<void>) | undefined;
/** Who keeps the timer armed: the module service and every player on screen. */
let armers = 0;

/** Arms the one timeout for the timer that is set (or clears it); there is only ever one. */
function arm(): void {
  const timer = armers > 0 ? currentSleep() : undefined;
  if (!timer) {
    if (armed) clearTimeout(armed.timer);
    armed = undefined;
    return;
  }
  if (armed?.at === timer.at) return;
  if (armed) clearTimeout(armed.timer);
  const at = timer.at;
  armed = {
    at,
    timer: setTimeout(
      () => {
        armed = undefined;
        if (state?.at !== at) return;
        write(undefined);
        // Fired far too late (the computer slept): no pause out of the blue.
        if (now() - at > STALE_MS) return;
        if (pause) pause.run();
        else void headless?.().catch(() => undefined);
      },
      Math.max(0, at - now()),
    ),
  };
}

function hold(): () => void {
  armers++;
  arm();
  return () => {
    armers--;
    arm();
  };
}

/**
 * The module service (runs while the module is on, `manifest.services`): keeps the timer armed with no page or
 * widget open, and pauses through `pauseIfPlaying` when no player is on screen.
 */
export function startSleepService(pauseIfPlaying: () => Promise<void>): () => void {
  headless = pauseIfPlaying;
  const release = hold();
  return () => {
    release();
    if (headless === pauseIfPlaying) headless = undefined;
  };
}

/**
 * A player on screen (page or widget; both may call it): its pause is used at the end, so what it shows follows.
 * The music pauses only while it plays.
 */
export function useSleepWatcher(np: NowPlayingHandle | undefined): void {
  useSleep();
  const latest = useRef(np);
  useEffect(() => {
    latest.current = np;
  });
  const shown = !!np;
  useEffect(() => {
    if (!shown) return;
    const mine = {
      run: () => {
        const player = latest.current;
        // Nobody tapped: a failed pause stays quiet (the person may be asleep).
        if (player?.canControl && player.current?.playing)
          void player.control('pause', { quiet: true });
      },
    };
    pause = mine;
    const release = hold();
    return () => {
      if (pause === mine) pause = undefined;
      release();
    };
  }, [shown]);
}

/** For tests. */
export function forgetSleep(): void {
  if (armed) clearTimeout(armed.timer);
  armed = undefined;
  pause = undefined;
  headless = undefined;
  armers = 0;
  state = read();
}

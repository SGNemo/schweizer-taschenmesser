import { useEffect, useSyncExternalStore } from 'react';

/**
 * Pictures wait while the overview builds up (A11Y §4: "the head's text paints first, the picture follows"): the
 * overview's own content – "Jetzt wichtig", the agenda, the cards – gets the main thread first, so a slow device does
 * not run out of `SETTLE_CAP_MS` and show a strip that then grows and pushes the page (overview build-up spec). While
 * held, a picture keeps its reserved place but loads no vars and draws nothing. Outside the overview nothing holds.
 */
let held = false;
const listeners = new Set<() => void>();

function set(next: boolean): void {
  if (held === next) return;
  held = next;
  for (const l of listeners) l();
}

const subscribe = (l: () => void): (() => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** True while the overview builds up: pictures wait. */
export function usePicturesHeld(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => held,
    () => held,
  );
}

/** Pictures never wait longer than this, whatever the page does (an overview without cards never "builds up"). */
export const HOLD_CAP_MS = 3000;

/**
 * The overview holds the pictures while `building` is true – at most `HOLD_CAP_MS` – and always lets them go when it
 * leaves.
 */
export function useHoldPictures(building: boolean): void {
  useEffect(() => {
    set(building);
    const cap = building ? window.setTimeout(() => set(false), HOLD_CAP_MS) : 0;
    return () => {
      window.clearTimeout(cap);
      set(false);
    };
  }, [building]);
}

/** For tests. */
export const resetPictureHold = (): void => set(false);

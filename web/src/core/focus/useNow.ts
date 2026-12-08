import { useEffect, useState } from 'react';
import { now } from '@/core/time/now';

/**
 * The current time as a state, refreshed every `intervalMs` while `active` (the injectable clock).
 * Each (re)start — mount, `active` turning true, a new `intervalMs` — reads the clock at once,
 * so a resumed view never shows the value from before the pause until the first tick.
 */
export function useNow(intervalMs = 1000, active = true): number {
  const [value, setValue] = useState(() => now());
  useEffect(() => {
    if (!active) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one sync read per (re)start, else the value is stale until the first tick
    setValue(now());
    const id = setInterval(() => setValue(now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs, active]);
  return value;
}

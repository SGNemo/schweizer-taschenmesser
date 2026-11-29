import { useEffect, useMemo, useState } from 'react';
import { createContext } from '@/core/connectors/context';
import { NOW_EVENT, NOW_KEY, POLL_MS, readStoredNow } from '@/core/connectors/nowPlaying';
import { useMinuteNow } from '@/core/time/useMinuteNow';
import { useCoverTone } from '@/ui/identity';
import { auroraVars, type AuroraVars } from './picture';
import { COVER_PX, coverFor, useCover } from './useCover';
import { def, useNowPlayingAvailable } from './useNowPlaying';

/** A reading older than this no longer counts as "plays now" (the widget's poller reads every 30 s). */
export const AURORA_FRESH_MS = 3 * POLL_MS;

/**
 * The panorama's aurora (`picture.vars` of `music:player`, package 7b). It polls nothing itself: it reads the last
 * reading the music card's poller stored on this device – again each time the card stores one (`NOW_EVENT`) and at the
 * minute tick – and the cover the card already loaded (`coverLoader` shares it). So the curtains follow play and pause
 * as soon as the card sees them, and only while the music card keeps its reading fresh – no second request.
 */
/** Re-renders when the music card stores a new reading (this tab, or another one through `storage`). */
function useStoredNowChanges(): void {
  const [, bump] = useState(0);
  useEffect(() => {
    const changed = () => bump((n) => n + 1);
    const other = (e: StorageEvent) => {
      if (e.key === NOW_KEY) changed();
    };
    window.addEventListener(NOW_EVENT, changed);
    window.addEventListener('storage', other);
    return () => {
      window.removeEventListener(NOW_EVENT, changed);
      window.removeEventListener('storage', other);
    };
  }, []);
}

export default function useAuroraVars(): AuroraVars {
  // the reading follows the card's poller at once; the minute tick lets a reading that went stale end the aurora
  useStoredNowChanges();
  const at = useMinuteNow();
  const available = useNowPlayingAvailable();
  const stored = readStoredNow();
  const fresh = available && stored && at - stored.at < AURORA_FRESH_MS ? stored.value : undefined;
  const url = fresh?.playing ? coverFor(fresh, COVER_PX.widget) : undefined;
  const ctx = useMemo(() => (def ? createContext(def) : undefined), []);
  const tone = useCoverTone(useCover(ctx, url), url);
  return useMemo(() => auroraVars(fresh, tone), [fresh, tone]);
}

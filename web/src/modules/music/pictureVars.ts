import { useMemo } from 'react';
import { createContext } from '@/core/connectors/context';
import { POLL_MS, readStoredNow } from '@/core/connectors/nowPlaying';
import { useMinuteNow } from '@/core/time/useMinuteNow';
import { useCoverTone } from '@/ui/identity';
import { auroraVars, type AuroraVars } from './picture';
import { COVER_PX, coverFor, useCover } from './useCover';
import { def, useNowPlayingAvailable } from './useNowPlaying';

/** A reading older than this no longer counts as "plays now" (the widget's poller reads every 30 s). */
export const AURORA_FRESH_MS = 3 * POLL_MS;

/**
 * The panorama's aurora (`picture.vars` of `music:player`, package 7b). It polls nothing itself: it reads the last
 * reading the music card's poller stored on this device, re-read at the minute tick, and the cover the card already
 * loaded (`coverLoader` shares it). So the curtains follow play and pause within about a minute, and only while the
 * music card keeps its reading fresh – no second request to the service.
 */
export default function useAuroraVars(): AuroraVars {
  const at = useMinuteNow();
  const available = useNowPlayingAvailable();
  const stored = readStoredNow();
  const fresh = available && stored && at - stored.at < AURORA_FRESH_MS ? stored.value : undefined;
  const url = fresh?.playing ? coverFor(fresh, COVER_PX.widget) : undefined;
  const ctx = useMemo(() => (def ? createContext(def) : undefined), []);
  const tone = useCoverTone(useCover(ctx, url), url);
  return useMemo(() => auroraVars(fresh, tone), [fresh, tone]);
}

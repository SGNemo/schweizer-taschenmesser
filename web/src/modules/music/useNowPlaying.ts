import { useEffect, useMemo, useRef, useState } from 'react';
import { createContext } from '@/core/connectors/context';
import {
  NO_PREMIUM_MS,
  SHOW_STALE_MS,
  noPremiumSince,
  readStoredNow,
  setNoPremium,
  startPoller,
  writeStoredNow,
  type Poller,
} from '@/core/connectors/nowPlaying';
import { connectors } from '@/core/connectors/registry';
import { describeError } from '@/core/connectors/service';
import { saveStatus, useConnectorStatus } from '@/core/connectors/state';
import {
  ConnectorError,
  type ConnectorContext,
  type NowPlaying,
  type NowPlayingCommand,
  type NowPlayingSource,
} from '@/core/connectors/types';
import { now } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { tSpotify } from '@/strings.spotify';
import { clearCovers } from './coverLoader';

export const def = connectors.find((c) => c.nowPlaying);

function initial(): NowPlaying | undefined {
  const stored = readStoredNow();
  return stored && now() - stored.at < SHOW_STALE_MS ? stored.value : undefined;
}

/** True while a media connector is connected with "Anzeigen" (what the Overview needs to offer the switch). */
export function useNowPlayingAvailable(): boolean {
  const status = useConnectorStatus(def?.id ?? '');
  return (
    !!def?.nowPlaying &&
    !!status &&
    status.state !== 'disconnected' &&
    status.state !== 'expired' &&
    status.features.includes('show')
  );
}

export interface NowPlayingHandle {
  source: NowPlayingSource;
  ctx: ConnectorContext;
  features: string[];
  /** The last reading (`undefined` = nothing plays) and the moment it was made (epoch ms). */
  current: NowPlaying | undefined;
  readAt: number;
  /** The first reading since the page opened is back (or failed): what plays is no longer the remembered value. */
  firstRead: boolean;
  /** The last reading failed (Spotify not reachable, offline): the page says what is missing (QA round 8, O2). */
  failed: boolean;
  canControl: boolean;
  /** Runs a player action; handles "needs Premium" and "sign-in expired" like the line always did. */
  run(action: () => Promise<void>): Promise<boolean>;
  /** `quiet`: no toast when it fails (the sleep timer: nobody tapped). */
  control(command: NowPlayingCommand, opts?: { quiet?: boolean }): Promise<void>;
  refresh(delayMs?: number): void;
}

/**
 * Everything the "Läuft gerade" widget and its player dialog share: the poller (at most every 30 s while
 * visible, `core/connectors/nowPlaying.ts`), the last reading (device-local), Premium handling.
 * `undefined` while the connector is not connected with "Anzeigen"; `current` is `undefined` while nothing plays.
 */
export function useNowPlaying(): NowPlayingHandle | undefined {
  return useNowPlayingStatus().np;
}

/**
 * `useNowPlaying` plus whether the connection's status has been read (`known`): before that `np` is `undefined` too,
 * and the page cannot yet tell "not connected" from "not read yet" (0b-8: the page waits instead of showing the
 * "not connected" state for a moment).
 */
export function useNowPlayingStatus(): { np: NowPlayingHandle | undefined; known: boolean } {
  const status = useConnectorStatus(def?.id ?? '');
  const tx = tSpotify.use();
  const toast = useUiStore((st) => st.toast);
  const ctx = useMemo(() => (def ? createContext(def) : undefined), []);
  const [reading, setReading] = useState<{ value?: NowPlaying; at: number }>(() => ({
    value: initial(),
    at: now(),
  }));
  const [noPremium, setNoPremiumState] = useState(() => {
    const since = noPremiumSince();
    return since !== undefined && now() - since < NO_PREMIUM_MS;
  });
  const [firstRead, setFirstRead] = useState(false);
  const [failed, setFailed] = useState(false);
  const poller = useRef<Poller | undefined>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const active =
    !!def?.nowPlaying &&
    !!status &&
    status.state !== 'disconnected' &&
    status.state !== 'expired' &&
    status.features.includes('show');
  const canControl = active && !!status?.features.includes('control') && !noPremium;

  // Disconnected or expired: the covers of that session leave the memory.
  const wasActive = useRef(false);
  useEffect(() => {
    if (wasActive.current && !active) clearCovers();
    wasActive.current = active;
  }, [active]);

  useEffect(() => {
    if (!active || !def?.nowPlaying || !ctx) return;
    const source = def.nowPlaying;
    const p = startPoller(async () => {
      try {
        const value = await source.read(ctx);
        writeStoredNow(value, now());
        setReading({ value, at: now() });
        setFailed(false);
      } catch (e) {
        // The page says the reading failed; the last reading stays (it may be outdated). A rate limit is no failure:
        // the poller waits as asked, and "Erneut versuchen" would only ask again too early.
        if (!(e instanceof ConnectorError && e.code === 'rate-limited')) setFailed(true);
        if (e instanceof ConnectorError && e.code === 'expired')
          void saveStatus(def.id, { state: 'expired', message: describeError(e) });
        // Rate limit: wait as long as the service asks. Anything else: keep the last reading, no message.
        if (e instanceof ConnectorError && e.code === 'rate-limited') return e.retryAfter ?? 60;
      } finally {
        setFirstRead(true);
      }
      return undefined;
    });
    poller.current = p;
    return () => {
      p.stop();
      poller.current = undefined;
      setFailed(false);
      clearTimeout(timer.current);
    };
  }, [active, ctx]);

  const refresh = (delayMs = 1000) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => poller.current?.refresh(), delayMs);
  };

  async function run(action: () => Promise<void>): Promise<boolean> {
    if (!def) return false;
    try {
      await action();
      return true;
    } catch (e) {
      if (e instanceof ConnectorError && e.code === 'premium-required') {
        setNoPremium(now());
        setNoPremiumState(true);
        toast(tx.premiumHint);
      } else if (e instanceof ConnectorError && e.code === 'expired') {
        void saveStatus(def.id, { state: 'expired', message: describeError(e) });
      }
      // Anything else (no active device, offline): nothing changes; callers with their own note say so.
      return false;
    }
  }

  async function control(command: NowPlayingCommand, opts?: { quiet?: boolean }) {
    const source = def?.nowPlaying;
    if (!source || !ctx) return;
    let quietFail = false;
    const ok = await run(async () => {
      try {
        await source.control(ctx, command);
      } catch (e) {
        // Premium and an expired sign-in say so in `run`; anything else (no active device, offline) here:
        // a tap on pause / next is never silently lost.
        quietFail = !(
          e instanceof ConnectorError &&
          (e.code === 'premium-required' || e.code === 'expired')
        );
        throw e;
      }
    });
    if (!ok) {
      if (quietFail && !opts?.quiet) toast(tx.controlFailed);
      return;
    }
    if ((command === 'pause' || command === 'play') && reading.value) {
      const next = { ...reading.value, playing: command === 'play' };
      writeStoredNow(next, now());
      setReading({ value: next, at: now() });
    }
    // Spotify needs a moment before "next" shows up in the player state.
    refresh();
  }

  const known = status !== undefined;
  if (!active || !def?.nowPlaying || !ctx) return { np: undefined, known };
  return {
    known,
    np: {
      source: def.nowPlaying,
      ctx,
      features: status?.features ?? [],
      current: reading.value,
      readAt: reading.at,
      firstRead,
      failed,
      canControl,
      run,
      control,
      refresh,
    },
  };
}

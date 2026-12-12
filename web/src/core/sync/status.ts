import { create } from 'zustand';
import type { SyncErrorCode } from './types';

export type SyncPhase = 'off' | 'idle' | 'syncing' | 'error';

export interface SyncStatusState {
  phase: SyncPhase;
  /** Host of the configured server, for display (unset for the home-network hub). */
  server?: string;
  /** How this device syncs: an own server, as the home-network hub PC, or with a hub PC (phone). */
  via?: 'server' | 'lanHub' | 'lanClient';
  encrypted: boolean;
  /** Epoch ms of the last successful sync. */
  lastSyncAt?: number;
  error?: SyncErrorCode | 'unknown';
  /** Local records waiting to be pushed. */
  pending: number;
  /** Local records the store refuses for good (too large): set aside until they are edited again. */
  quarantined: number;
  /** What the last successful cycle did. */
  lastResult?: { pulled: number; applied: number; pushed: number; rejected: number };
  /** Received changes that could not be decrypted and were dropped (summed since start). */
  rejected: number;
  /** Failed cycles in a row; 0 after a success. */
  failures: number;
  /** Epoch ms of the last failure. */
  errorAt?: number;
  /** Epoch ms of the next automatic retry (only for errors that can heal by themselves). */
  retryAt?: number;
  /**
   * Phone with home-network sync: whether a Wi-Fi network is connected (platform `lanWatch`);
   * `undefined` where nobody watches it (browser, desktop) or before the first answer.
   */
  wifi?: boolean;
  /** Size of the data on the server, when it could be read. */
  serverStats?: { records: number; fields: number; bytes: number; devices: number };
  set(patch: Partial<Omit<SyncStatusState, 'set'>>): void;
}

/** UI-facing sync status (kept out of the database: it is transient). */
export const useSyncStatus = create<SyncStatusState>((set) => ({
  phase: 'off',
  encrypted: false,
  pending: 0,
  quarantined: 0,
  rejected: 0,
  failures: 0,
  set: (patch) => set(patch),
}));

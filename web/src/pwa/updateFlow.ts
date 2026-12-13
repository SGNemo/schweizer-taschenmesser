/**
 * Keeps an open PWA tab from going stale (used by pwa/UpdatePrompt):
 * - looks for a new service worker when the tab becomes visible again, at most every UPDATE_CHECK_MS,
 *   so a long-lived tab finds updates without a reload;
 * - offers a reload when another tab activated a new version under this one, because this tab's code no
 *   longer matches the files the new worker serves (vite-plugin-pwa's `onNeedReload`, which would otherwise
 *   reload this tab unasked);
 * - offers a reload when a lazy part of the app fails to load (`vite:preloadError`, usually a file of an
 *   older build that is gone after an update). Offline, no offer: reloading would not help there.
 */
export const UPDATE_CHECK_MS = 30 * 60 * 1000;

export interface UpdateCheckDeps {
  /** `registration.update()` of the app's service worker. */
  update: () => Promise<unknown>;
  now: () => number;
  isVisible: () => boolean;
  minIntervalMs?: number;
}

/** A throttled update check: call it on `visibilitychange`; it runs only when due and visible. */
export function createUpdateCheck(deps: UpdateCheckDeps): () => void {
  const { update, now, isVisible, minIntervalMs = UPDATE_CHECK_MS } = deps;
  // The registration itself just checked; the first visibility check waits a full interval.
  let last = now();
  let running = false;
  return () => {
    if (running || !isVisible() || now() - last < minIntervalMs) return;
    running = true;
    last = now();
    // Offline or server unreachable: try again at the next due visibility change.
    void update()
      .catch(() => undefined)
      .finally(() => {
        running = false;
      });
  };
}

export type ReloadReason = 'newVersion' | 'staleChunk';

export interface NeedReloadDeps {
  /** True once this tab accepted the update itself: it reloads at once, as before. */
  isSelfUpdating: () => boolean;
  reload: () => void;
  offer: (reason: ReloadReason) => void;
}

/** `onNeedReload` for useRegisterSW: reloads the tab that applied the update, offers it once elsewhere. */
export function createNeedReload(deps: NeedReloadDeps): () => void {
  let offered = false;
  return () => {
    if (deps.isSelfUpdating()) return deps.reload();
    if (offered) return;
    offered = true;
    deps.offer('newVersion');
  };
}

export interface ChunkReloadDeps {
  target: Pick<Window, 'addEventListener' | 'removeEventListener'>;
  isOnline: () => boolean;
  offer: (reason: ReloadReason) => void;
}

/** Offers a reload once per page when a lazy part fails to load online; returns the cleanup. */
export function installChunkReloadOffer(deps: ChunkReloadDeps): () => void {
  const { target, isOnline, offer } = deps;
  let offered = false;
  const onPreloadError = () => {
    if (offered || !isOnline()) return;
    offered = true;
    offer('staleChunk');
  };
  target.addEventListener('vite:preloadError', onPreloadError);
  return () => target.removeEventListener('vite:preloadError', onPreloadError);
}

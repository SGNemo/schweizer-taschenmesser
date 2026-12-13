/**
 * Keeps an open PWA tab from going stale (used by pwa/UpdatePrompt):
 * - looks for a new service worker when the tab becomes visible again, at most every UPDATE_CHECK_MS,
 *   so a long-lived tab finds updates without a reload;
 * - offers a reload when another tab activated a new version under this one (`controllerchange`), because
 *   this tab's code no longer matches the files the new worker serves;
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

export interface ReloadOfferDeps {
  /** `navigator.serviceWorker`, absent in native builds and old browsers. */
  serviceWorker?: Pick<
    ServiceWorkerContainer,
    'controller' | 'addEventListener' | 'removeEventListener'
  >;
  target: Pick<Window, 'addEventListener' | 'removeEventListener'>;
  isOnline: () => boolean;
  /** True while this tab is applying the update itself (it reloads on its own then). */
  isSelfUpdating: () => boolean;
  offer: (reason: ReloadReason) => void;
}

/** Wires the two reload offers; returns the cleanup. Each reason is offered at most once per page. */
export function installReloadOffers(deps: ReloadOfferDeps): () => void {
  const { serviceWorker, target, isOnline, isSelfUpdating, offer } = deps;
  const offered = new Set<ReloadReason>();
  const once = (reason: ReloadReason) => {
    if (offered.has(reason)) return;
    offered.add(reason);
    offer(reason);
  };
  // No controller at start = first install: the worker taking over changes nothing for this page.
  const hadController = Boolean(serviceWorker?.controller);
  const onControllerChange = () => {
    if (hadController && !isSelfUpdating()) once('newVersion');
  };
  const onPreloadError = () => {
    if (isOnline()) once('staleChunk');
  };
  serviceWorker?.addEventListener('controllerchange', onControllerChange);
  target.addEventListener('vite:preloadError', onPreloadError);
  return () => {
    serviceWorker?.removeEventListener('controllerchange', onControllerChange);
    target.removeEventListener('vite:preloadError', onPreloadError);
  };
}

import { useEffect, useRef } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { now } from '@/core/time/now';
import { t } from '@/strings';
import { useUiStore } from '@/stores/ui';
import { createUpdateCheck, installReloadOffers } from './updateFlow';

/**
 * Registers the service worker, looks for updates when the tab comes back (pwa/updateFlow.ts) and offers a
 * reload when a new version is waiting, was activated by another tab, or a lazy part failed to load.
 */
export function UpdatePrompt() {
  const toast = useUiStore((s) => s.toast);
  const selfUpdating = useRef(false);
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      const check = createUpdateCheck({
        update: () => registration.update(),
        now,
        isVisible: () => document.visibilityState === 'visible',
      });
      // Lives as long as the page: the registration callback runs once per load.
      document.addEventListener('visibilitychange', check);
    },
  });

  useEffect(() => {
    if (needRefresh) {
      toast(t.pwa.updateAvailable, {
        label: t.actions.update,
        run: () => {
          selfUpdating.current = true;
          void updateServiceWorker(true);
        },
      });
    }
  }, [needRefresh, toast, updateServiceWorker]);

  useEffect(
    () =>
      installReloadOffers({
        serviceWorker: 'serviceWorker' in navigator ? navigator.serviceWorker : undefined,
        target: window,
        isOnline: () => navigator.onLine,
        isSelfUpdating: () => selfUpdating.current,
        offer: (reason) =>
          toast(reason === 'newVersion' ? t.pwa.newVersionActive : t.pwa.staleChunk, {
            label: t.actions.reload,
            run: () => window.location.reload(),
          }),
      }),
    [toast],
  );

  return null;
}

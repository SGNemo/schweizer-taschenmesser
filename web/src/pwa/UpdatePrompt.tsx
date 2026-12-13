import { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { now } from '@/core/time/now';
import { t } from '@/strings';
import { useUiStore } from '@/stores/ui';
import {
  createNeedReload,
  createUpdateCheck,
  installChunkReloadOffer,
  type ReloadReason,
} from './updateFlow';

type Toast = ReturnType<typeof useUiStore.getState>['toast'];

function offerReload(toast: Toast, reason: ReloadReason): void {
  toast(reason === 'newVersion' ? t.pwa.newVersionActive : t.pwa.staleChunk, {
    label: t.actions.reload,
    run: () => window.location.reload(),
  });
}

/**
 * Registers the service worker, looks for updates when the tab comes back (pwa/updateFlow.ts) and offers a
 * reload when a new version is waiting, was activated by another tab, or a lazy part failed to load.
 */
export function UpdatePrompt() {
  const toast = useUiStore((s) => s.toast);
  // Created once: useRegisterSW reads its options on the first render only.
  const [flow] = useState(() => {
    const state = { selfUpdating: false };
    const onNeedReload = createNeedReload({
      isSelfUpdating: () => state.selfUpdating,
      reload: () => window.location.reload(),
      offer: (reason) => offerReload(toast, reason),
    });
    return { state, onNeedReload };
  });
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onNeedReload: flow.onNeedReload,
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
          flow.state.selfUpdating = true;
          void updateServiceWorker(true);
        },
      });
    }
  }, [needRefresh, toast, updateServiceWorker, flow]);

  useEffect(
    () =>
      installChunkReloadOffer({
        target: window,
        isOnline: () => navigator.onLine,
        offer: (reason) => offerReload(toast, reason),
      }),
    [toast],
  );

  return null;
}

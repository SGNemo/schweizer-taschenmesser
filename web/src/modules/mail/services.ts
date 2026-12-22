import { getMeta } from '@/core/db/metaKv';
import { useUiStore } from '@/stores/ui';
import { tMail } from '@/strings.mail';
import { PENDING_KEY } from './pendingKey';
import startNotify from './notifyService';
import { startMailWidget } from './homeWidget';

/** Mails the last start could not send any more: back in the send bar, and said once, wherever the person is. */
async function showUnsent(): Promise<void> {
  // The send code is only loaded when something was left behind.
  if (!(await getMeta<unknown[]>(PENDING_KEY))?.length) return;
  const { restorePendingSends } = await import('./pendingSend');
  const n = await restorePendingSends();
  if (n > 0) useUiStore.getState().toast(tMail.write.pending.leftover(n));
}

/**
 * The module's background work while it is on: the new-mail check (`notifyService.ts`), the Android widget count and
 * the mails a closed app left unsent.
 */
export default function start(): () => void {
  const stopNotify = startNotify();
  const stopWidget = startMailWidget();
  void showUnsent().catch(() => undefined);
  return () => {
    stopNotify();
    stopWidget();
  };
}

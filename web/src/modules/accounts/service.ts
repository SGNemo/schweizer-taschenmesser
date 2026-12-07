import { liveQuery } from 'dexie';
import { bus } from '@/core/events';
import { getPlatform } from '@/core/platform';
import { startAutoLock } from './autolock';
import { getBridge, resumeBridge, stopBridge } from './bridge/control';
import { getSession, isUnlocked, useSession } from './session';
import { lockVault, readHeader } from './vault';

let findRequests = 0;

/**
 * The vault search key (desktop): jump to the vault search, but only while the vault is unlocked –
 * a locked vault just gets the window brought forward and stays on its lock screen.
 */
export function openVaultSearch(): void {
  if (!isUnlocked()) return;
  history.pushState(null, '', `/accounts?find=${++findRequests}`);
  window.dispatchEvent(new PopStateEvent('popstate')); // lets the router pick the new URL up
}

/**
 * A reset on another device (synced) deletes the vault or brings a new one: an open session here holds the old key, so
 * it locks instead of showing the new entries as broken and sealing new ones with a key no device has.
 */
async function lockOnOtherVault(): Promise<void> {
  const before = getSession();
  if (before.status !== 'unlocked') return;
  const h = await readHeader();
  const s = getSession();
  if (s === before && (h.state !== 'ready' || h.header.vaultId !== s.vaultId)) lockVault();
}

/** Module service (see `contributions.services`): auto-lock runs while the module is enabled. */
export default function startAccountsService(): () => void {
  const stop = startAutoLock();
  const stopSearchKey = getPlatform().desktop.onVaultSearch(openVaultSearch);
  // A lock ends the extension bridge sessions (desktop, off unless the user switched it on) and
  // wipes a copied secret that is still on the clipboard.
  const stopLockWatch = useSession.subscribe((s) => {
    if (s.session.status !== 'locked') return;
    getBridge().endSessions();
    void getPlatform()
      .clipboard.clearSensitive()
      .catch(() => undefined);
  });
  // The app lock (Einstellungen → Sicherheit) closes the vault too: the app's PIN never opens it.
  const stopAppLock = bus.on('app.locked', () => lockVault());
  // A reset on another device (synced) deletes the vault or brings a new one: an open session here holds the old
  // key, so it locks instead of showing the new entries as broken and sealing new ones with a key nobody has.
  // The header is read again when a change arrives: a change seen halfway through this device's own setup is stale.
  const headerWatch = liveQuery(readHeader).subscribe(() => void lockOnOtherVault());
  void resumeBridge();
  return () => {
    stopAppLock();
    headerWatch.unsubscribe();
    stopLockWatch();
    void stopBridge();
    stopSearchKey();
    stop();
    lockVault(); // disabling the module must not leave an open vault behind
  };
}

import { getPlatform } from '@/core/platform';
import { getSettings } from '@/core/settings/settings';
import { useUiStore } from '@/stores/ui';
import { tSecurity } from '@/strings.security';
import { isUnlocked } from './session';
import { defaultSettings, settingsSchema } from './settings';

/** The default; the user picks 10 s to 2 min in Einstellungen → Sicherheit. */
export const CLIPBOARD_CLEAR_MS = 30_000;

/**
 * The set time, read when the vault page opens (`primeClipboardTime`). Copying must not wait for a
 * database read first: the browser only allows the write while the click is fresh.
 */
let clearMs = CLIPBOARD_CLEAR_MS;

/** Reads the setting `clipboardSeconds`; call when the vault page opens. */
export async function primeClipboardTime(): Promise<number> {
  const { clipboardSeconds } = await getSettings(
    'module.accounts',
    settingsSchema,
    defaultSettings,
  );
  clearMs = Number(clipboardSeconds) * 1000;
  return clearMs;
}

/**
 * Copies a secret and clears the clipboard after the set time (unless the user copied something else).
 * Never rejects: callers fire it from a click or a key (`void copySecret(…)`); a refused clipboard
 * (page not focused, permission denied) becomes a toast instead of an unhandled rejection.
 */
export async function copySecret(what: string, value: string): Promise<void> {
  if (!isUnlocked()) return; // a click that lands right after a lock never copies
  const ms = clearMs;
  const texts = tSecurity.get().clipboard;
  const { clipboard } = getPlatform();
  try {
    await clipboard.writeSensitive(value, ms);
  } catch {
    useUiStore.getState().toast(texts.failed(what));
    return;
  }
  // locked while the copy was on its way: the lock's wipe ran before it landed, so wipe now
  if (!isUnlocked()) {
    // …unless that lock happened in the background, which leaves the clipboard to its timer (`lockVault`)
    if (document.visibilityState !== 'hidden')
      await clipboard.clearSensitive().catch(() => undefined);
    return;
  }
  useUiStore.getState().toast(texts.copied(what, ms / 1000));
}

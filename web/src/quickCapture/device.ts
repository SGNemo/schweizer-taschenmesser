import { useSyncExternalStore } from 'react';

/**
 * Per-device switches for the desktop shell (hotkey, tray, autostart, clipboard) and the Android widgets. They stay in
 * `localStorage`, not in the synced settings: another computer may not want the same hotkey. The
 * capture window shares the origin, so both windows read the same values.
 */
export interface DevicePrefs {
  /** Accelerator string, e.g. `Ctrl+Shift+Space`; empty = no global hotkey. */
  hotkey: string;
  /** Accelerator that opens the vault search (only acts while the vault is unlocked); off by default. */
  vaultHotkey: string;
  closeToTray: boolean;
  autostart: boolean;
  /** Pre-fill the capture window from the clipboard. Off unless the user turns it on. */
  clipboard: boolean;
  /** The tray menu lists up to 5 things of today (titles and times only). On; one switch turns it off. */
  trayToday: boolean;
  /** Android widget „Heute“: titles of today's entries (on), or only how many (off). */
  widgetTitles: boolean;
}

export const DEFAULT_HOTKEY = 'Ctrl+Shift+Space';
export const DEFAULT_PREFS: DevicePrefs = {
  hotkey: DEFAULT_HOTKEY,
  vaultHotkey: '',
  closeToTray: false,
  autostart: false,
  clipboard: false,
  trayToday: true,
  widgetTitles: true,
};

const KEY = 'tm-quick-capture';

export function readPrefs(): DevicePrefs {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_PREFS;
    const v = JSON.parse(raw) as Partial<DevicePrefs>;
    return {
      hotkey: typeof v.hotkey === 'string' ? v.hotkey : DEFAULT_PREFS.hotkey,
      vaultHotkey: typeof v.vaultHotkey === 'string' ? v.vaultHotkey : DEFAULT_PREFS.vaultHotkey,
      closeToTray: v.closeToTray === true,
      autostart: v.autostart === true,
      clipboard: v.clipboard === true,
      trayToday: v.trayToday !== false,
      widgetTitles: v.widgetTitles !== false,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

let snapshot = readPrefs();
const listeners = new Set<() => void>();

const refresh = () => {
  snapshot = readPrefs();
  listeners.forEach((l) => l());
};

export function writePrefs(patch: Partial<DevicePrefs>): DevicePrefs {
  const next = { ...readPrefs(), ...patch };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage may be blocked; the value then only lives until reload.
  }
  snapshot = next;
  listeners.forEach((l) => l());
  return next;
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  window.addEventListener('storage', refresh);
  return () => {
    listeners.delete(l);
    window.removeEventListener('storage', refresh);
  };
};

export const useDevicePrefs = (): DevicePrefs => useSyncExternalStore(subscribe, () => snapshot);

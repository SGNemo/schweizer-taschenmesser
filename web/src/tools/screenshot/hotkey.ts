import { useEffect, useSyncExternalStore } from 'react';
import { useLang } from '@/core/i18n/lang';
import { reportStartKey } from '@/core/keyboard/hotkeyStart';
import { getPlatform, type HotkeyError } from '@/core/platform';
import type { SnipKeyTexts } from '@/core/platform/types';
import { useTools } from '@/core/tools/state';
import { t } from '@/strings';

/**
 * The system-wide snip key (Windows app): per device (`localStorage`, not synced: another PC may use
 * the key for something else), empty = off, which is the default. It is registered only while the
 * screenshot tool is on.
 */
const KEY = 'tm-snip-hotkey';

export function readSnipHotkey(): string {
  try {
    const raw = localStorage.getItem(KEY);
    return typeof raw === 'string' ? raw : '';
  } catch {
    return '';
  }
}

let snapshot = readSnipHotkey();
const listeners = new Set<() => void>();

export function writeSnipHotkey(accelerator: string): void {
  try {
    if (accelerator) localStorage.setItem(KEY, accelerator);
    else localStorage.removeItem(KEY);
  } catch {
    // Storage may be blocked; the key then only lives until reload.
  }
  snapshot = accelerator;
  listeners.forEach((l) => l());
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  const onStorage = () => {
    snapshot = readSnipHotkey();
    l();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener('storage', onStorage);
  };
};

export const useSnipHotkey = (): string => useSyncExternalStore(subscribe, () => snapshot);

/** Everything the shell shows for a key press, in the current language (read at call time). */
export function snipKeyTexts(): SnipKeyTexts {
  const s = t.tools.screenshot;
  return {
    overlay: {
      idle: s.overlayIdle,
      adjust: s.overlayAdjust,
      confirm: s.overlayConfirm,
      cancel: s.stop,
    },
    title: s.name,
    copied: s.keyCopied,
    notCopied: s.keyNotCopied,
    failed: s.failed,
  };
}

/** Registers (or, for an empty string, removes) the key in the shell; `failed` where there is no native snip. */
export async function applySnipHotkey(accelerator: string): Promise<HotkeyError | null> {
  const snip = getPlatform().snip;
  if (!snip) return accelerator ? 'failed' : null;
  return snip.setHotkey(accelerator || null, snipKeyTexts());
}

/** True when the screenshot tool is on (the key and its setting exist only then). */
export function useScreenshotOn(): boolean {
  return !!useTools()?.active.some((tool) => tool.id === 'screenshot');
}

/**
 * Mounted once in the shell: keeps the shell's key in step with the setting, the tool's switch and the
 * language (the texts go along with the key). A stored key another program already owns is reported
 * to the settings field instead of silently doing nothing.
 */
export function useSnipKey(): void {
  const key = useSnipHotkey();
  const on = useScreenshotOn();
  const lang = useLang();
  const wanted = on ? key : '';
  useEffect(() => {
    if (!getPlatform().snip) return;
    let current = true;
    void applySnipHotkey(wanted).then((code) => {
      if (current) reportStartKey('snip', wanted, code);
    });
    return () => {
      current = false;
    };
  }, [wanted, lang]);
}

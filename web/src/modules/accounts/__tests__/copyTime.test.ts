// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setPlatform } from '@/core/platform';
import { createWebPlatform } from '@/core/platform/web';
import { setSettings } from '@/core/settings/settings';
import type { KeychainHeader } from '@/core/crypto';
import { useUiStore } from '@/stores/ui';
import { CLIPBOARD_CLEAR_MS, copySecret, primeClipboardTime } from '../copy';
import { setSession } from '../session';

const writeSensitive = vi.fn<(text: string, ms: number) => Promise<void>>(async () => {});
const clearSensitive = vi.fn(async () => {});
const unlock = () =>
  setSession({
    status: 'unlocked',
    vaultId: 'v',
    header: {} as KeychainHeader,
    dek: {} as CryptoKey,
  });

beforeEach(() => {
  writeSensitive.mockClear();
  clearSensitive.mockClear();
  const base = createWebPlatform();
  setPlatform({ ...base, clipboard: { ...base.clipboard, writeSensitive, clearSensitive } });
  unlock();
});
afterEach(() => {
  setSession({ status: 'locked' });
  setPlatform(undefined);
});

describe('clipboard time of copied secrets', () => {
  it('clears after 30 s by default', async () => {
    expect(await primeClipboardTime()).toBe(CLIPBOARD_CLEAR_MS);
    await copySecret('Passwort', 'geheim');
    expect(writeSensitive).toHaveBeenCalledWith('geheim', 30_000);
  });

  it('follows the setting and says the same time in the toast', async () => {
    const toast = vi.spyOn(useUiStore.getState(), 'toast');
    await setSettings('module.accounts', { clipboardSeconds: '10' });
    await primeClipboardTime();
    await copySecret('Passwort', 'geheim');
    expect(writeSensitive).toHaveBeenCalledWith('geheim', 10_000);
    expect(String(toast.mock.calls.at(-1)?.[0])).toContain('10 s');
    await setSettings('module.accounts', { clipboardSeconds: '120' });
    await primeClipboardTime();
    await copySecret('Code', '123456');
    expect(writeSensitive).toHaveBeenLastCalledWith('123456', 120_000);
  });

  it('a refused clipboard becomes a toast, never an unhandled rejection', async () => {
    const toast = vi.spyOn(useUiStore.getState(), 'toast');
    writeSensitive.mockRejectedValueOnce(
      new DOMException('Document is not focused.', 'NotAllowedError'),
    );
    await expect(copySecret('Passwort', 'geheim')).resolves.toBeUndefined();
    const last = String(toast.mock.calls.at(-1)?.[0]);
    expect(last).toContain('Passwort');
    expect(last).not.toContain('kopiert –');
    expect(last).not.toContain('geheim');
  });

  it('never copies while locked (a click that lands right after the lock)', async () => {
    setSession({ status: 'locked' });
    await copySecret('Passwort', 'geheim');
    expect(writeSensitive).not.toHaveBeenCalled();
  });

  it('locked while the copy was on its way: wiped as soon as it lands, no "copied" toast', async () => {
    const toast = vi.spyOn(useUiStore.getState(), 'toast');
    toast.mockClear();
    writeSensitive.mockImplementationOnce(async () => setSession({ status: 'locked' }));
    await copySecret('Passwort', 'geheim');
    expect(clearSensitive).toHaveBeenCalledTimes(1);
    expect(toast).not.toHaveBeenCalled();
  });

  it('a lock in the background while the copy was on its way leaves it to the timer', async () => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    try {
      writeSensitive.mockImplementationOnce(async () => setSession({ status: 'locked' }));
      await copySecret('Passwort', 'geheim');
      expect(clearSensitive).not.toHaveBeenCalled();
    } finally {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => 'visible',
      });
    }
  });
});

// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { KeychainHeader } from '@/core/crypto';
import { setPlatform } from '@/core/platform';
import { createWebPlatform } from '@/core/platform/web';
import startAccountsService, { openVaultSearch } from '../service';
import { getSession, setSession } from '../session';
import { lockVault } from '../vault';

beforeEach(() => {
  setSession({ status: 'locked' });
  history.replaceState(null, '', '/');
});
afterEach(() => setPlatform(undefined));

describe('vault search key', () => {
  it('does nothing while the vault is locked', () => {
    const pop = vi.fn();
    window.addEventListener('popstate', pop);
    openVaultSearch();
    window.removeEventListener('popstate', pop);
    expect(location.pathname).toBe('/');
    expect(pop).not.toHaveBeenCalled();
  });

  it('opens the vault search when unlocked, every time', () => {
    setSession({
      status: 'unlocked',
      vaultId: 'v',
      header: {} as KeychainHeader,
      dek: {} as CryptoKey,
    });
    openVaultSearch();
    const first = location.search;
    expect(location.pathname).toBe('/accounts');
    expect(first).toMatch(/^\?find=\d+$/);
    openVaultSearch();
    expect(location.search).not.toBe(first); // a new value, so the page focuses again
  });

  it('listens to the shell event only while the service runs', () => {
    const base = createWebPlatform();
    let handler: (() => void) | undefined;
    const off = vi.fn(() => (handler = undefined));
    setPlatform({
      ...base,
      desktop: {
        ...base.desktop,
        onVaultSearch: (cb) => {
          handler = cb;
          return off;
        },
      },
    });
    const stop = startAccountsService();
    expect(handler).toBeDefined();
    stop();
    expect(off).toHaveBeenCalled();
    expect(handler).toBeUndefined();
  });
});

describe('lock', () => {
  it('disabling the module locks and wipes a copied secret from the clipboard', async () => {
    const base = createWebPlatform();
    const clearSensitive = vi.fn(async () => {});
    setPlatform({ ...base, clipboard: { ...base.clipboard, clearSensitive } });
    const stop = startAccountsService();
    setSession({
      status: 'unlocked',
      vaultId: 'v',
      header: {} as KeychainHeader,
      dek: {} as CryptoKey,
    });
    expect(clearSensitive).not.toHaveBeenCalled();
    stop();
    expect(getSession().status).toBe('locked');
    expect(clearSensitive).toHaveBeenCalledTimes(1);
  });
});

describe('locking in the background', () => {
  const setVisibility = (state: DocumentVisibilityState) =>
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  const unlock = () =>
    setSession({
      status: 'unlocked',
      vaultId: 'v',
      header: {} as KeychainHeader,
      dek: {} as CryptoKey,
    });
  let clearSensitive: ReturnType<typeof vi.fn<() => Promise<void>>>;

  beforeEach(() => {
    const base = createWebPlatform();
    clearSensitive = vi.fn(async () => {});
    setPlatform({ ...base, clipboard: { ...base.clipboard, clearSensitive } });
  });
  afterEach(() => {
    setVisibility('visible');
    setSession({ status: 'locked' });
  });

  it('keeps a copied password on the clipboard: it is being pasted in another app', () => {
    unlock();
    setVisibility('hidden');
    lockVault(); // the vault's background lock, or its idle lock firing while away
    expect(getSession().status).toBe('locked');
    expect(clearSensitive).not.toHaveBeenCalled();
  });

  it('the same for the app lock in the background; in front it still wipes', async () => {
    const { bus } = await import('@/core/events');
    const stop = startAccountsService();
    try {
      unlock();
      setVisibility('hidden');
      await bus.emit('app.locked', {});
      expect(getSession().status).toBe('locked');
      expect(clearSensitive).not.toHaveBeenCalled();

      unlock();
      setVisibility('visible');
      await bus.emit('app.locked', {});
      expect(clearSensitive).toHaveBeenCalledTimes(1);
    } finally {
      stop();
    }
  });
});

describe('app lock', () => {
  it('the app lock (event `app.locked`) locks an open vault while the service runs', async () => {
    const { bus } = await import('@/core/events');
    const stop = startAccountsService();
    setSession({
      status: 'unlocked',
      vaultId: 'v',
      header: {} as KeychainHeader,
      dek: {} as CryptoKey,
    });
    await bus.emit('app.locked', {});
    const { getSession } = await import('../session');
    expect(getSession().status).toBe('locked');
    stop();
  });
});

// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { KeychainHeader } from '@/core/crypto';
import { startAutoLock, type AutoLockDeps } from '../autolock';
import { setSession } from '../session';
import type { AccountsSettings } from '../settings';

const header = {} as KeychainHeader;
const unlock = () => setSession({ status: 'unlocked', vaultId: 'v', header, dek: {} as CryptoKey });
const lock = () => setSession({ status: 'locked' });

let background: (() => void) | undefined;
let deps: AutoLockDeps & { lock: Mock<() => void> };
let stop: (() => void) | undefined;

function setup(settings: AccountsSettings) {
  background = undefined;
  deps = {
    settings: async () => settings,
    onBackground: (cb) => {
      background = cb;
      return () => (background = undefined);
    },
    lock: vi.fn<() => void>(),
  };
  stop = startAutoLock(deps);
}

beforeEach(() => {
  vi.useFakeTimers();
  lock();
});
afterEach(() => {
  stop?.();
  lock();
  vi.useRealTimers();
});

const settle = () => vi.advanceTimersByTimeAsync(0);

describe('auto-lock', () => {
  it('locks after the configured inactivity, and activity restarts the timer', async () => {
    setup({ autoLockMinutes: '1', backgroundLock: 'now' });
    unlock();
    await settle();
    await vi.advanceTimersByTimeAsync(59_000);
    expect(deps.lock).not.toHaveBeenCalled();
    window.dispatchEvent(new Event('keydown'));
    await vi.advanceTimersByTimeAsync(59_000);
    expect(deps.lock).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(deps.lock).toHaveBeenCalledTimes(1);
  });

  it('honours other durations', async () => {
    setup({ autoLockMinutes: '15', backgroundLock: 'now' });
    unlock();
    await settle();
    await vi.advanceTimersByTimeAsync(14 * 60_000);
    expect(deps.lock).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(61_000);
    expect(deps.lock).toHaveBeenCalledTimes(1);
  });

  it('locks at once when the app goes to the background (setting "now")', async () => {
    setup({ autoLockMinutes: '30', backgroundLock: 'now' });
    unlock();
    await settle();
    background!();
    expect(deps.lock).toHaveBeenCalledTimes(1);
  });

  it('waits 30 s in the background (setting "30s") and is cancelled by coming back', async () => {
    setup({ autoLockMinutes: '30', backgroundLock: '30s' });
    unlock();
    await settle();
    background!();
    await vi.advanceTimersByTimeAsync(29_000);
    expect(deps.lock).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(deps.lock).toHaveBeenCalledTimes(1);

    deps.lock.mockClear();
    background!();
    await vi.advanceTimersByTimeAsync(10_000);
    document.dispatchEvent(new Event('visibilitychange')); // jsdom: visible again
    await vi.advanceTimersByTimeAsync(60_000);
    expect(deps.lock).not.toHaveBeenCalled();
  });

  it('does nothing while locked and disarms when the vault locks', async () => {
    setup({ autoLockMinutes: '1', backgroundLock: 'now' });
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(deps.lock).not.toHaveBeenCalled();
    unlock();
    await settle();
    expect(background).toBeDefined();
    lock();
    expect(background).toBeUndefined();
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(deps.lock).not.toHaveBeenCalled();
  });

  it('fails closed: unreadable settings arm the defaults (5 min, lock in the background at once)', async () => {
    setup({ autoLockMinutes: '1', backgroundLock: 'now' });
    stop?.();
    deps.settings = () => Promise.reject(new Error('db closed'));
    stop = startAutoLock(deps);
    unlock();
    await settle();
    expect(background).toBeDefined();
    background!();
    expect(deps.lock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(5 * 60_000 + 1);
    expect(deps.lock).toHaveBeenCalledTimes(2);
  });

  it('arms once when the session changes again while the settings are read', async () => {
    setup({ autoLockMinutes: '1', backgroundLock: 'now' });
    const onBackground = vi.spyOn(deps, 'onBackground');
    unlock();
    unlock(); // e.g. the master password change publishes the new header
    await settle();
    expect(onBackground).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(61_000);
    expect(deps.lock).toHaveBeenCalledTimes(1);
  });

  it('locked and unlocked again while arming: the new session is armed', async () => {
    let release: () => void = () => {};
    setup({ autoLockMinutes: '1', backgroundLock: 'now' });
    stop?.();
    deps.settings = () =>
      new Promise((resolve) => {
        release = () => resolve({ autoLockMinutes: '1', backgroundLock: 'now' });
      });
    stop = startAutoLock(deps);
    unlock();
    lock();
    unlock();
    release();
    await settle();
    expect(background).toBeDefined();
    await vi.advanceTimersByTimeAsync(61_000);
    expect(deps.lock).toHaveBeenCalledTimes(1);
  });

  it('locks when the idle deadline passed while timers were frozen (sleep, frozen tab)', async () => {
    setup({ autoLockMinutes: '1', backgroundLock: '30s' });
    unlock();
    await settle();
    vi.setSystemTime(Date.now() + 2 * 60_000); // the clock moved on, the timer did not fire
    expect(deps.lock).not.toHaveBeenCalled();
    document.dispatchEvent(new Event('visibilitychange'));
    expect(deps.lock).toHaveBeenCalledTimes(1);
  });

  it('the first key after a sleep with the window in front locks instead of extending the deadline', async () => {
    setup({ autoLockMinutes: '1', backgroundLock: '30s' });
    unlock();
    await settle();
    window.dispatchEvent(new Event('keydown')); // in time: just restarts
    expect(deps.lock).not.toHaveBeenCalled();
    vi.setSystemTime(Date.now() + 2 * 60_000); // no visibilitychange, no focus
    // e.g. the copy shortcuts of the entry still on screen: they run after the lock (and are refused)
    let locksSeenByUi = -1;
    const ui = () => (locksSeenByUi = deps.lock.mock.calls.length);
    document.addEventListener('keydown', ui);
    document.body.dispatchEvent(new Event('keydown', { bubbles: true }));
    document.removeEventListener('keydown', ui);
    expect(deps.lock).toHaveBeenCalledTimes(1);
    expect(locksSeenByUi).toBe(1);
  });

  it('checks the deadlines on focus too, and keeps the vault open while they are ahead', async () => {
    setup({ autoLockMinutes: '5', backgroundLock: '30s' });
    unlock();
    await settle();
    vi.setSystemTime(Date.now() + 60_000);
    window.dispatchEvent(new Event('focus'));
    expect(deps.lock).not.toHaveBeenCalled();
    vi.setSystemTime(Date.now() + 5 * 60_000);
    window.dispatchEvent(new Event('focus'));
    expect(deps.lock).toHaveBeenCalledTimes(1);
  });

  it('locks on return when the background grace period ran out while timers were frozen', async () => {
    setup({ autoLockMinutes: '30', backgroundLock: '30s' });
    unlock();
    await settle();
    background!();
    vi.setSystemTime(Date.now() + 60_000);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(deps.lock).toHaveBeenCalledTimes(1);
  });
});

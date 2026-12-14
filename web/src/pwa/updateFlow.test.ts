import { describe, expect, it, vi } from 'vitest';
import {
  createNeedReload,
  createUpdateCheck,
  installChunkReloadOffer,
  UPDATE_CHECK_MS,
} from './updateFlow';

describe('createUpdateCheck', () => {
  function setup(update: () => Promise<unknown> = vi.fn(async () => undefined)) {
    let time = 1_000_000;
    let visible = true;
    const check = createUpdateCheck({ update, now: () => time, isVisible: () => visible });
    return {
      check,
      update,
      advance: (ms: number) => (time += ms),
      setVisible: (v: boolean) => (visible = v),
    };
  }

  it('checks at most once per interval, the first time one interval after registration', async () => {
    const { check, update, advance } = setup();
    check();
    expect(update).not.toHaveBeenCalled();
    advance(UPDATE_CHECK_MS);
    check();
    expect(update).toHaveBeenCalledTimes(1);
    await Promise.resolve();
    advance(UPDATE_CHECK_MS - 1);
    check();
    expect(update).toHaveBeenCalledTimes(1);
    advance(1);
    await new Promise((r) => setTimeout(r));
    check();
    expect(update).toHaveBeenCalledTimes(2);
  });

  it('never checks while hidden', () => {
    const { check, update, advance, setVisible } = setup();
    advance(UPDATE_CHECK_MS * 2);
    setVisible(false);
    check();
    expect(update).not.toHaveBeenCalled();
    setVisible(true);
    check();
    expect(update).toHaveBeenCalledTimes(1);
  });

  it('a failing check (offline) is swallowed and does not block the next one', async () => {
    const update = vi.fn(async () => {
      throw new TypeError('Failed to fetch');
    });
    const { check, advance } = setup(update);
    advance(UPDATE_CHECK_MS);
    check();
    await new Promise((r) => setTimeout(r));
    advance(UPDATE_CHECK_MS);
    check();
    expect(update).toHaveBeenCalledTimes(2);
  });

  it('no second check while one is running', () => {
    const update = vi.fn(() => new Promise<void>(() => undefined));
    const { check, advance } = setup(update);
    advance(UPDATE_CHECK_MS);
    check();
    advance(UPDATE_CHECK_MS);
    check();
    expect(update).toHaveBeenCalledTimes(1);
  });
});

describe('createNeedReload', () => {
  it('another tab activated a new version: offers a reload once instead of reloading', () => {
    const reload = vi.fn();
    const offer = vi.fn();
    const onNeedReload = createNeedReload({ isSelfUpdating: () => false, reload, offer });
    onNeedReload();
    onNeedReload();
    expect(offer).toHaveBeenCalledTimes(1);
    expect(offer).toHaveBeenCalledWith('newVersion');
    expect(reload).not.toHaveBeenCalled();
  });

  it('this tab accepted the update: reloads at once, no offer', () => {
    const reload = vi.fn();
    const offer = vi.fn();
    createNeedReload({ isSelfUpdating: () => true, reload, offer })();
    expect(reload).toHaveBeenCalledTimes(1);
    expect(offer).not.toHaveBeenCalled();
  });
});

describe('installChunkReloadOffer', () => {
  function setup(online = true) {
    const target = new EventTarget();
    const offer = vi.fn();
    const cleanup = installChunkReloadOffer({
      target: target as unknown as Window,
      isOnline: () => online,
      offer,
    });
    return { target, offer, cleanup };
  }

  it('a lazy part failed to load: offers a reload once', () => {
    const { target, offer } = setup();
    target.dispatchEvent(new Event('vite:preloadError'));
    target.dispatchEvent(new Event('vite:preloadError'));
    expect(offer).toHaveBeenCalledTimes(1);
    expect(offer).toHaveBeenCalledWith('staleChunk');
  });

  it('offline: no offer (a reload would not help); cleanup removes the listener', () => {
    const offline = setup(false);
    offline.target.dispatchEvent(new Event('vite:preloadError'));
    expect(offline.offer).not.toHaveBeenCalled();
    const wired = setup();
    wired.cleanup();
    wired.target.dispatchEvent(new Event('vite:preloadError'));
    expect(wired.offer).not.toHaveBeenCalled();
  });
});

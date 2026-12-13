import { describe, expect, it, vi } from 'vitest';
import { createUpdateCheck, installReloadOffers, UPDATE_CHECK_MS } from './updateFlow';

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

describe('installReloadOffers', () => {
  function setup(opts: { controller?: boolean; online?: boolean; selfUpdating?: boolean } = {}) {
    const sw = Object.assign(new EventTarget(), {
      controller: opts.controller === false ? null : ({} as ServiceWorker),
    });
    const target = new EventTarget();
    const offer = vi.fn();
    const cleanup = installReloadOffers({
      serviceWorker: sw as unknown as ServiceWorkerContainer,
      target: target as unknown as Window,
      isOnline: () => opts.online ?? true,
      isSelfUpdating: () => opts.selfUpdating ?? false,
      offer,
    });
    return { sw, target, offer, cleanup };
  }

  it('another tab activated a new version: offers a reload once', () => {
    const { sw, offer } = setup();
    sw.dispatchEvent(new Event('controllerchange'));
    sw.dispatchEvent(new Event('controllerchange'));
    expect(offer).toHaveBeenCalledTimes(1);
    expect(offer).toHaveBeenCalledWith('newVersion');
  });

  it('first install (no controller before) or own update: no offer', () => {
    const first = setup({ controller: false });
    first.sw.dispatchEvent(new Event('controllerchange'));
    expect(first.offer).not.toHaveBeenCalled();
    const own = setup({ selfUpdating: true });
    own.sw.dispatchEvent(new Event('controllerchange'));
    expect(own.offer).not.toHaveBeenCalled();
  });

  it('a lazy part failed to load: offers a reload once, but not offline', () => {
    const { target, offer } = setup();
    target.dispatchEvent(new Event('vite:preloadError'));
    target.dispatchEvent(new Event('vite:preloadError'));
    expect(offer).toHaveBeenCalledTimes(1);
    expect(offer).toHaveBeenCalledWith('staleChunk');
    const offline = setup({ online: false });
    offline.target.dispatchEvent(new Event('vite:preloadError'));
    expect(offline.offer).not.toHaveBeenCalled();
  });

  it('without service worker support only the chunk offer is wired; cleanup removes both', () => {
    const target = new EventTarget();
    const offer = vi.fn();
    const cleanup = installReloadOffers({
      target: target as unknown as Window,
      isOnline: () => true,
      isSelfUpdating: () => false,
      offer,
    });
    cleanup();
    target.dispatchEvent(new Event('vite:preloadError'));
    expect(offer).not.toHaveBeenCalled();
    const wired = setup();
    wired.cleanup();
    wired.sw.dispatchEvent(new Event('controllerchange'));
    expect(wired.offer).not.toHaveBeenCalled();
  });
});

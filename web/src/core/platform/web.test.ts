// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getPlatform, initPlatform, setPlatform } from './index';
import {
  browserDownload,
  clipboardService,
  createWebPlatform,
  onPageHidden,
  sensitiveClipboard,
} from './web';

afterEach(() => {
  setPlatform(undefined);
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('platform selection', () => {
  it('is the browser implementation by default and in a plain browser', async () => {
    expect(getPlatform()).toMatchObject({ kind: 'web', isNative: false });
    expect(await initPlatform()).toMatchObject({ kind: 'web' });
  });

  it('can be replaced for tests and restored', () => {
    const fake = { ...createWebPlatform(), kind: 'desktop', isNative: true } as const;
    setPlatform(fake);
    expect(getPlatform().isNative).toBe(true);
    setPlatform(undefined);
    expect(getPlatform().isNative).toBe(false);
  });
});

describe('web platform', () => {
  it('fetch delegates to the current global fetch', async () => {
    const spy = vi.fn(async () => new Response('ok'));
    vi.stubGlobal('fetch', spy);
    try {
      await createWebPlatform().fetch('https://x.test/a', { method: 'POST' });
      expect(spy).toHaveBeenCalledWith('https://x.test/a', { method: 'POST' });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('saves files as a browser download and releases the blob later', async () => {
    vi.useFakeTimers();
    const created: Blob[] = [];
    URL.createObjectURL = vi.fn((b: Blob | MediaSource) => {
      created.push(b as Blob);
      return 'blob:x';
    });
    URL.revokeObjectURL = vi.fn();
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    expect(
      await createWebPlatform().saveFile({
        fileName: 'a.json',
        data: '{"a":1}',
        mime: 'application/json',
      }),
    ).toBe('saved');
    expect(click).toHaveBeenCalledTimes(1);
    expect(created[0]!.type).toBe('application/json');
    expect(await created[0]!.text()).toBe('{"a":1}');
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(10_001);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:x');
    expect(document.querySelector('a[download]')).toBeNull(); // the temporary link is removed
  });

  it('keeps Blobs and binary data intact', async () => {
    const blobs: Blob[] = [];
    URL.createObjectURL = vi.fn((b: Blob | MediaSource) => (blobs.push(b as Blob), 'blob:y'));
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    const original = new Blob(['x'], { type: 'text/plain' });
    browserDownload({ fileName: 'x.txt', data: original, mime: 'text/plain' });
    browserDownload({
      fileName: 'b.bin',
      data: new Uint8Array([1, 2, 3]),
      mime: 'application/octet-stream',
    });
    expect(blobs[0]).toBe(original);
    expect(blobs[1]!.size).toBe(3);
  });

  it('reports the app version injected at build time (0.0.0 without it)', async () => {
    expect(await createWebPlatform().app.version()).toMatch(/^\d+\.\d+\.\d+/);
  });

  it('opens links without giving the page an opener', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    await createWebPlatform().app.openUrl('https://example.com');
    expect(open).toHaveBeenCalledWith('https://example.com', '_blank', 'noopener,noreferrer');
  });

  it('opens only web, mail and phone addresses: a stored link with another scheme stays shut', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const p = createWebPlatform();
    for (const url of [
      'javascript:alert(1)',
      ' data:text/html,<script>x()</script>',
      'file:///etc/passwd',
      'spotify:',
      'ms-settings:network-status',
    ])
      await p.app.openUrl(url);
    expect(open).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(5);
    await p.app.openUrl('mailto:a@example.org');
    await p.app.openUrl('tel:+491701234567');
    expect(open).toHaveBeenCalledTimes(2);
  });
});

describe('background lifecycle', () => {
  const setVisibility = (state: DocumentVisibilityState) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
    document.dispatchEvent(new Event('visibilitychange'));
  };
  beforeEach(() => setVisibility('visible'));
  afterEach(() => setVisibility('visible'));

  it('calls back only when the page becomes hidden, until unsubscribed', () => {
    const cb = vi.fn();
    const off = onPageHidden(cb);
    setVisibility('hidden');
    expect(cb).toHaveBeenCalledTimes(1);
    setVisibility('visible');
    expect(cb).toHaveBeenCalledTimes(1);
    off();
    setVisibility('hidden');
    expect(cb).toHaveBeenCalledTimes(1);
  });
});

describe('sensitive clipboard', () => {
  function fakeClipboard(initial = '') {
    const state = { text: initial, cleared: 0 };
    return {
      state,
      io: {
        write: async (t: string) => void (state.text = t),
        read: async () => state.text,
        clear: async () => {
          state.text = '';
          state.cleared++;
        },
      },
    };
  }

  it('clears the clipboard after the delay', async () => {
    vi.useFakeTimers();
    const { state, io } = fakeClipboard();
    await sensitiveClipboard(io).writeSensitive('hunter2', 30_000);
    expect(state.text).toBe('hunter2');
    await vi.advanceTimersByTimeAsync(29_999);
    expect(state.text).toBe('hunter2');
    await vi.advanceTimersByTimeAsync(2);
    expect(state.text).toBe('');
  });

  it('leaves alone what the user copied in the meantime', async () => {
    vi.useFakeTimers();
    const { state, io } = fakeClipboard();
    await sensitiveClipboard(io).writeSensitive('secret', 30_000);
    state.text = 'something else';
    await vi.advanceTimersByTimeAsync(31_000);
    expect(state.text).toBe('something else');
    expect(state.cleared).toBe(0);
  });

  it('restarts the timer on a second copy and wipes when reading is impossible', async () => {
    vi.useFakeTimers();
    const { state, io } = fakeClipboard();
    const { writeSensitive: copy } = sensitiveClipboard({
      ...io,
      read: async () => Promise.reject(new Error('denied')),
    });
    await copy('one', 30_000);
    await vi.advanceTimersByTimeAsync(20_000);
    await copy('two', 30_000);
    await vi.advanceTimersByTimeAsync(20_000); // 40 s after the first copy, 20 s after the second
    expect(state.text).toBe('two');
    await vi.advanceTimersByTimeAsync(11_000);
    expect(state.text).toBe('');
  });

  it('clearSensitive wipes our value at once, cancels the timer and spares foreign content', async () => {
    vi.useFakeTimers();
    const { state, io } = fakeClipboard();
    const clip = sensitiveClipboard(io);
    await clip.clearSensitive(); // nothing copied yet: no-op
    expect(state.cleared).toBe(0);

    await clip.writeSensitive('secret', 30_000);
    await clip.clearSensitive();
    expect(state.text).toBe('');
    expect(state.cleared).toBe(1);
    await vi.advanceTimersByTimeAsync(31_000);
    expect(state.cleared).toBe(1); // the timer was cancelled, no second wipe

    await clip.writeSensitive('secret2', 30_000);
    state.text = 'user copied this';
    await clip.clearSensitive();
    expect(state.text).toBe('user copied this');
    expect(state.cleared).toBe(1);
  });

  it('wipes on pagehide (reload, closing the page) – the timer would never run', async () => {
    vi.useFakeTimers();
    const { state, io } = fakeClipboard();
    const clip = sensitiveClipboard(io);
    window.dispatchEvent(new Event('pagehide')); // nothing copied: nothing happens
    expect(state.cleared).toBe(0);

    await clip.writeSensitive('secret', 30_000);
    window.dispatchEvent(new Event('pagehide'));
    await vi.advanceTimersByTimeAsync(0);
    expect(state.text).toBe('');
    expect(state.cleared).toBe(1);

    window.dispatchEvent(new Event('pagehide')); // listener gone with the secret
    await vi.advanceTimersByTimeAsync(31_000);
    expect(state.cleared).toBe(1);
  });

  it('a refused write keeps the timer of the secret already on the clipboard', async () => {
    vi.useFakeTimers();
    const { state, io } = fakeClipboard();
    let refuse = false;
    const clip = sensitiveClipboard({
      ...io,
      write: async (t) => (refuse ? Promise.reject(new Error('not focused')) : io.write(t)),
    });
    await clip.writeSensitive('first', 30_000);
    refuse = true;
    await expect(clip.writeSensitive('second', 30_000)).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(31_000);
    expect(state.text).toBe('');
    expect(state.cleared).toBe(1);
  });

  it('a wipe refused in the background is tried again when the page gets the focus back', async () => {
    vi.useFakeTimers();
    const { state, io } = fakeClipboard();
    let refuse = true;
    const clip = sensitiveClipboard({
      ...io,
      clear: async () => (refuse ? Promise.reject(new Error('not focused')) : io.clear()),
    });
    await clip.writeSensitive('secret', 30_000);
    await clip.clearSensitive(); // e.g. the vault locked while the page was hidden
    expect(state.text).toBe('secret');
    expect(clip.isOwnSensitive('secret', false)).toBe(true);
    refuse = false;
    window.dispatchEvent(new Event('focus'));
    await vi.advanceTimersByTimeAsync(0);
    expect(state.text).toBe('');
    window.dispatchEvent(new Event('focus')); // done: no further wipes
    await vi.advanceTimersByTimeAsync(0);
    expect(state.cleared).toBe(1);
  });

  it("a retry after the secret's own time never wipes blind: what the user copied meanwhile stays", async () => {
    vi.useFakeTimers();
    const { state, io } = fakeClipboard();
    let refuse = true;
    const clip = sensitiveClipboard({
      ...io,
      read: async () => Promise.reject(new Error('needs a gesture')),
      clear: async () => (refuse ? Promise.reject(new Error('not focused')) : io.clear()),
    });
    await clip.writeSensitive('secret', 30_000);
    await clip.clearSensitive(); // refused in the background
    state.text = 'the user copied this elsewhere';
    refuse = false;
    vi.setSystemTime(Date.now() + 60_000); // back after the 30 s
    window.dispatchEvent(new Event('focus'));
    await vi.advanceTimersByTimeAsync(0);
    expect(state.text).toBe('the user copied this elsewhere');
    expect(state.cleared).toBe(0);
  });

  it("a late retry that reads the user's own text drops the time mark of the secret copy", async () => {
    vi.useFakeTimers();
    const { state, io } = fakeClipboard();
    let refuse = true;
    const clip = sensitiveClipboard(
      { ...io, clear: async () => (refuse ? Promise.reject(new Error('refused')) : io.clear()) },
      { mark: true },
    );
    await clip.writeSensitive('secret', 30_000);
    await clip.clearSensitive();
    state.text = 'the user copied this';
    refuse = false;
    vi.setSystemTime(Date.now() + 60_000);
    window.dispatchEvent(new Event('focus'));
    await vi.advanceTimersByTimeAsync(0);
    expect(state.text).toBe('the user copied this');
    expect(clip.isOwnSensitive('the user copied this', true)).toBe(false);
  });

  it('the same in the shell, whose read reports a refusal as an empty clipboard', async () => {
    vi.useFakeTimers();
    const { state, io } = fakeClipboard();
    let refuse = true;
    const clip = sensitiveClipboard({
      ...io,
      read: async () => undefined,
      clear: async () => (refuse ? Promise.reject(new Error('refused')) : io.clear()),
    });
    await clip.writeSensitive('secret', 30_000);
    await clip.clearSensitive();
    state.text = 'an image the user copied';
    refuse = false;
    vi.setSystemTime(Date.now() + 60_000);
    window.dispatchEvent(new Event('focus'));
    await vi.advanceTimersByTimeAsync(0);
    expect(state.cleared).toBe(0);
  });

  describe('native backstop (Android: the page timer freezes in the background)', () => {
    function withBackstop(initial = '', set = true) {
      const fake = fakeClipboard(initial);
      const calls: string[] = [];
      const backstop = {
        schedule: async (ms: number) => {
          calls.push(`schedule ${ms}`);
          return set;
        },
        cancel: async () => void calls.push('cancel'),
      };
      return { ...fake, calls, backstop };
    }

    it('schedules the clear with the copy and drops it once the page cleared by itself', async () => {
      vi.useFakeTimers();
      const { state, io, calls, backstop } = withBackstop();
      await sensitiveClipboard({ ...io, backstop }).writeSensitive('secret', 30_000);
      await vi.advanceTimersByTimeAsync(0);
      expect(calls).toEqual(['schedule 30000']);
      await vi.advanceTimersByTimeAsync(30_000);
      expect(state.text).toBe('');
      expect(calls).toEqual(['schedule 30000', 'cancel']);
    });

    it('drops it when the user copied something else meanwhile', async () => {
      vi.useFakeTimers();
      const { state, io, calls, backstop } = withBackstop();
      const clip = sensitiveClipboard({ ...io, backstop });
      await clip.writeSensitive('secret', 30_000);
      state.text = 'mine';
      await clip.clearSensitive();
      await vi.advanceTimersByTimeAsync(0);
      expect(state.text).toBe('mine');
      expect(calls).toEqual(['schedule 30000', 'cancel']);
    });

    it('keeps it when the page’s clear is refused, and schedules nothing for a refused copy', async () => {
      vi.useFakeTimers();
      const { io, calls, backstop } = withBackstop();
      const clip = sensitiveClipboard({
        ...io,
        backstop,
        clear: async () => Promise.reject(new Error('refused')),
      });
      await clip.writeSensitive('secret', 30_000);
      await clip.clearSensitive();
      await vi.advanceTimersByTimeAsync(0);
      expect(calls).toEqual(['schedule 30000']);

      const refusing = sensitiveClipboard({
        ...io,
        backstop,
        write: async () => Promise.reject(new Error('refused')),
      });
      await expect(refusing.writeSensitive('other', 30_000)).rejects.toThrow('refused');
      await vi.advanceTimersByTimeAsync(0);
      expect(calls).toEqual(['schedule 30000']);
    });

    it('drops it when Nemo itself copies plain text over the secret', async () => {
      vi.useFakeTimers();
      const { state, io, calls, backstop } = withBackstop();
      const clip = clipboardService(io.write, sensitiveClipboard({ ...io, backstop }));
      await clip.writeSensitive('secret', 30_000);
      await clip.writeText('IBAN');
      await vi.advanceTimersByTimeAsync(31_000);
      expect(state.text).toBe('IBAN');
      expect(state.cleared).toBe(0);
      expect(calls).toEqual(['schedule 30000', 'cancel']);
    });

    it('a newer copy during a slow read keeps its own alarm', async () => {
      vi.useFakeTimers();
      const { state, io, calls, backstop } = withBackstop();
      let release = (): void => undefined;
      const clip = sensitiveClipboard({
        ...io,
        backstop,
        read: () => new Promise<string>((resolve) => (release = () => resolve(state.text))),
      });
      await clip.writeSensitive('one', 30_000);
      const clearing = clip.clearSensitive();
      await clip.writeSensitive('two', 30_000);
      release();
      await clearing;
      await vi.advanceTimersByTimeAsync(0);
      expect(calls).toEqual(['schedule 30000', 'schedule 30000']);
    });

    it('a page timer that fires late (frozen in the background) never wipes blind', async () => {
      vi.useFakeTimers();
      const { state, io, backstop } = withBackstop();
      const clip = sensitiveClipboard({ ...io, backstop, read: async () => undefined });
      await clip.writeSensitive('secret', 30_000);
      state.text = 'copied in another app';
      vi.setSystemTime(Date.now() + 30_000 + 3 * 60_000); // the frozen timer runs on return, minutes late
      await vi.advanceTimersByTimeAsync(30_000);
      expect(state.text).toBe('copied in another app');
      expect(state.cleared).toBe(0);
    });

    it('where no alarm could be set, a late page timer still wipes blind (fail closed)', async () => {
      vi.useFakeTimers();
      for (const backstop of [
        withBackstop('', false).backstop,
        {
          schedule: async () => Promise.reject(new Error('no plugin')),
          cancel: async () => undefined,
        },
      ]) {
        const { state, io } = fakeClipboard();
        const clip = sensitiveClipboard({ ...io, backstop, read: async () => undefined });
        await clip.writeSensitive('secret', 30_000);
        vi.setSystemTime(Date.now() + 30_000 + 3 * 60_000);
        await vi.advanceTimersByTimeAsync(30_000);
        expect(state.cleared).toBe(1);
      }
    });

    it('a stale "set" from an earlier copy never narrows a newer copy whose alarm was not set', async () => {
      vi.useFakeTimers();
      const { state, io } = fakeClipboard();
      let first = true;
      const backstop = {
        schedule: (_ms: number) =>
          new Promise<boolean>((resolve) => {
            const set = first;
            first = false;
            setTimeout(() => resolve(set), 100); // the first (set) answers after the second copy
          }),
        cancel: async () => undefined,
      };
      const clip = sensitiveClipboard({ ...io, backstop, read: async () => undefined });
      await clip.writeSensitive('one', 30_000);
      await clip.writeSensitive('two', 30_000);
      await vi.advanceTimersByTimeAsync(300);
      vi.setSystemTime(Date.now() + 30_000 + 3 * 60_000);
      await vi.advanceTimersByTimeAsync(30_000);
      expect(state.cleared).toBe(1);
    });

    it('a plain copy while a clear is still reading leaves that copy alone', async () => {
      vi.useFakeTimers();
      const { state, io, calls, backstop } = withBackstop();
      let release = (): void => undefined;
      const clip = clipboardService(
        io.write,
        sensitiveClipboard({
          ...io,
          backstop,
          read: () => {
            const seen = state.text; // the secret, read before the plain copy lands
            return new Promise<string>((resolve) => (release = () => resolve(seen)));
          },
        }),
      );
      await clip.writeSensitive('secret', 30_000);
      const clearing = clip.clearSensitive();
      await clip.writeText('IBAN');
      release();
      await clearing;
      await vi.advanceTimersByTimeAsync(0);
      expect(state.text).toBe('IBAN');
      expect(state.cleared).toBe(0);
      expect(calls).toEqual(['schedule 30000', 'cancel']);
    });

    it('keeps it when a late retry cannot read the clipboard', async () => {
      vi.useFakeTimers();
      const { io, calls, backstop } = withBackstop();
      let refuse = true;
      const clip = sensitiveClipboard({
        ...io,
        backstop,
        read: async () => undefined,
        clear: async () => (refuse ? Promise.reject(new Error('refused')) : io.clear()),
      });
      await clip.writeSensitive('secret', 30_000);
      await clip.clearSensitive(); // refused: retried on focus
      refuse = false;
      vi.setSystemTime(Date.now() + 60_000);
      window.dispatchEvent(new Event('focus'));
      await vi.advanceTimersByTimeAsync(0);
      expect(calls).toEqual(['schedule 30000']);
    });

    it('a cancel never overtakes a slow schedule, and a failing call does not block the next', async () => {
      vi.useFakeTimers();
      const { io, calls } = withBackstop();
      let first = true;
      const backstop = {
        schedule: (ms: number) =>
          new Promise<boolean>((resolve, reject) =>
            setTimeout(() => {
              calls.push(`schedule ${ms}`);
              if (first) {
                first = false;
                reject(new Error('no plugin'));
              } else resolve(true);
            }, 100),
          ),
        cancel: async () => void calls.push('cancel'),
      };
      const clip = sensitiveClipboard({ ...io, backstop });
      await clip.writeSensitive('secret', 30_000);
      await clip.clearSensitive();
      await clip.writeSensitive('again', 30_000);
      await clip.clearSensitive();
      await vi.advanceTimersByTimeAsync(300);
      // the second schedule ran 100 ms later, behind the first: it asks for the time left then
      expect(calls).toEqual(['schedule 30000', 'cancel', 'schedule 29900', 'cancel']);
    });
  });
});

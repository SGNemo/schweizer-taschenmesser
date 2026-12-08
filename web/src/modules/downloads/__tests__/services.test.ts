import { afterEach, describe, expect, it, vi } from 'vitest';
import { getPlatform, setPlatform } from '@/core/platform';
import { bus } from '@/core/events';
import { setNow } from '@/core/time/now';
import { setSettings } from '@/core/settings/settings';
import manifest from '../manifest';
import { noteJobs, resetSeen, seenAt } from '../lib/arrivals';
import startDownloadsServices, { addFromBrowser, isHandOverUrl } from '../services';

afterEach(() => {
  setPlatform(undefined);
  setNow();
  resetSeen();
});

describe('downloads services (DL2)', () => {
  it('switching the module off stops the torrent engine', async () => {
    const stop = vi.fn(async () => {});
    const base = getPlatform();
    setPlatform({ ...base, torrent: { ...base.torrent, supported: true, stop } });
    const off = startDownloadsServices();
    expect(stop).not.toHaveBeenCalled();
    off();
    expect(stop).toHaveBeenCalledOnce();
  });

  it('is wired as the module service', async () => {
    const load = manifest.contributions?.services;
    expect(load).toBeDefined();
    expect((await load!()).default).toBe(startDownloadsServices);
  });
});

describe('browser hand-over (L1)', () => {
  const withDownloads = (
    add: ReturnType<typeof vi.fn>,
    setLimit: ReturnType<typeof vi.fn> = vi.fn(async () => undefined),
  ) => {
    const base = getPlatform();
    setPlatform({
      ...base,
      downloads: {
        ...base.downloads,
        supported: true,
        defaultDir: async () => 'C:\\Downloads',
        add,
        setLimit,
      } as typeof base.downloads,
    });
  };

  it('isHandOverUrl takes only plain web addresses', () => {
    expect(isHandOverUrl('http://example.org/a.zip')).toBe(true);
    expect(isHandOverUrl('https://example.org/a.zip')).toBe(true);
    for (const bad of [
      'magnet:?xt=urn:btih:abc',
      'file:///C:/a.zip',
      'javascript:alert(1)',
      'data:text/plain,hi',
      'not an address',
      '',
    ])
      expect(isHandOverUrl(bad), bad).toBe(false);
  });

  it('addFromBrowser fails on a non-web address without calling the platform', async () => {
    const add = vi.fn(async () => ({ id: 1 }));
    withDownloads(add);
    expect(await addFromBrowser('magnet:?xt=urn:btih:abc')).toBe('failed');
    expect(add).not.toHaveBeenCalled();
  });

  it('addFromBrowser adds a web address and says started', async () => {
    const add = vi.fn(async () => ({ id: 1 }));
    withDownloads(add);
    expect(await addFromBrowser('https://example.org/a.zip')).toBe('started');
    expect(add).toHaveBeenCalledWith('https://example.org/a.zip', expect.any(String));
  });

  it('addFromBrowser says failed when the platform refuses', async () => {
    withDownloads(
      vi.fn(async () => {
        throw new Error('no');
      }),
    );
    expect(await addFromBrowser('https://example.org/a.zip')).toBe('failed');
  });

  it('the default service answers the bus event until it is stopped', async () => {
    const add = vi.fn(async () => ({ id: 1 }));
    withDownloads(add);
    const off = startDownloadsServices();
    const reply = vi.fn();
    await bus.emit('downloads.addRequested', { url: 'https://example.org/a.zip', reply });
    expect(reply).toHaveBeenCalledWith('started');
    const refused = vi.fn();
    await bus.emit('downloads.addRequested', { url: 'javascript:alert(1)', reply: refused });
    expect(refused).toHaveBeenCalledWith('failed');
    off();
    const after = vi.fn();
    await bus.emit('downloads.addRequested', { url: 'https://example.org/b.zip', reply: after });
    expect(after).not.toHaveBeenCalled();
  });

  it('addFromBrowser applies the speed limit before it adds, even with the page never open', async () => {
    await setSettings('module.downloads', { limitKb: 100 });
    const order: string[] = [];
    const setLimit = vi.fn(async () => void order.push('limit'));
    const add = vi.fn(async () => {
      order.push('add');
      return { id: 1 };
    });
    withDownloads(add, setLimit);
    try {
      expect(await addFromBrowser('https://example.org/a.zip')).toBe('started');
      expect(setLimit).toHaveBeenCalledWith(100 * 1024);
      expect(order).toEqual(['limit', 'add']);
    } finally {
      await setSettings('module.downloads', { limitKb: 0 });
    }
  });

  it('addFromBrowser marks the returned job as new', async () => {
    resetSeen();
    noteJobs([]);
    setNow(() => 4242);
    withDownloads(vi.fn(async () => ({ id: 77 })));
    expect(await addFromBrowser('https://example.org/a.zip')).toBe('started');
    expect(seenAt(77)).toBe(4242);
  });
});

// Source scan: only the browser's click may raise `downloads.addRequested`; nothing else in the app emits it.
const sources = import.meta.glob(['/src/**/*.ts', '/src/**/*.tsx', '!/src/**/*.test.*'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

describe('downloads.addRequested has one emitter', () => {
  it('is emitted only by the browser page', () => {
    const emitters = Object.entries(sources)
      .filter(([, src]) => /emit\(\s*'downloads\.addRequested'/.test(String(src)))
      .map(([path]) => path);
    expect(emitters).toEqual(['/src/modules/browser/routes/DesktopBrowser.tsx']);
  });
});

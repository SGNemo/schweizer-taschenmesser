import { afterEach, describe, expect, it, vi } from 'vitest';
import { getPlatform, setPlatform } from '@/core/platform';
import { bus } from '@/core/events';
import manifest from '../manifest';
import startDownloadsServices, { addFromBrowser, isHandOverUrl } from '../services';

afterEach(() => setPlatform(undefined));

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
  const withDownloads = (add: ReturnType<typeof vi.fn>) => {
    const base = getPlatform();
    setPlatform({
      ...base,
      downloads: {
        ...base.downloads,
        supported: true,
        defaultDir: async () => 'C:\\Downloads',
        add,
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
});

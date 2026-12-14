// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import type { Table } from 'dexie';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setSettings } from '@/core/settings/settings';
import { setNow } from '@/core/time/now';

const fetchPublic = vi.fn();
vi.mock('@/core/net/fetchPublic', () => ({ fetchPublic: (...a: unknown[]) => fetchPublic(...a) }));

import {
  clearBrowserData,
  coverCrop,
  ensurePreviews,
  forgetPreviewsAfterHistoryClear,
  purgeAllPreviews,
  resetPreviewSession,
  storePreview,
  trimPreviews,
} from '../lib/previews';
import { bookmarkRepo, previewRepo } from '../repo';

const IMG = 'data:image/webp;base64,AAAA';
const clear = (t: unknown) => (t as Table).clear();

describe('browser previews', () => {
  beforeEach(async () => {
    await clear(previewRepo.table);
    await clear(bookmarkRepo.table);
    resetPreviewSession();
    fetchPublic.mockReset();
    await setSettings('module.browser', { tabPreview: true });
  });

  it('cuts a centred 16:10 area and never draws larger than 320×200', () => {
    expect(coverCrop(1600, 1000)).toMatchObject({ sx: 0, sy: 0, w: 320, h: 200 });
    // tall picture: full width, the middle band
    expect(coverCrop(800, 1000)).toMatchObject({ sx: 0, sy: 250, sw: 800, sh: 500, w: 320 });
    // small picture: not scaled up
    expect(coverCrop(160, 100)).toMatchObject({ w: 160, h: 100 });
  });

  it('keeps one row per address and at most the limit, dropping the oldest', async () => {
    for (let i = 0; i < 5; i++) {
      setNow(() => 1000 + i);
      await storePreview(`https://s${i}.example.org/`, IMG);
    }
    await storePreview('https://s4.example.org/', IMG);
    expect(await previewRepo.table.count()).toBe(5);
    expect(await trimPreviews(3)).toBe(2);
    const left = (await previewRepo.table.toArray()).map((r) => r.url).sort();
    expect(left).toEqual([
      'https://s2.example.org/',
      'https://s3.example.org/',
      'https://s4.example.org/',
    ]);
  });

  it('never fetches non-https addresses, and tries an address once per session', async () => {
    fetchPublic.mockResolvedValue(new Response('<html></html>', { status: 200 }));
    await ensurePreviews(['http://plain.example.org/', 'https://a.example.org/']);
    await ensurePreviews(['https://a.example.org/']);
    await vi.waitFor(() => expect(fetchPublic).toHaveBeenCalledTimes(1));
    expect(fetchPublic.mock.calls[0]![0]).toBe('https://a.example.org/');
  });

  it('does not fetch an address that already has a picture', async () => {
    await storePreview('https://a.example.org/', IMG);
    await ensurePreviews(['https://a.example.org/']);
    expect(fetchPublic).not.toHaveBeenCalled();
  });

  it('clearing the history drops the pictures of everything but bookmarks; switching off drops all', async () => {
    await bookmarkRepo.create({ title: 'Mark', url: 'https://mark.example.org/' });
    await storePreview('https://mark.example.org/', IMG);
    await storePreview('https://visit.example.org/', IMG);
    expect(await forgetPreviewsAfterHistoryClear()).toBe(1);
    expect((await previewRepo.table.toArray()).map((r) => r.url)).toEqual([
      'https://mark.example.org/',
    ]);
    expect(await purgeAllPreviews()).toBe(1);
    expect(await previewRepo.table.count()).toBe(0);
  });

  it("deleting the browser data also deletes every preview picture, the bookmarks' too", async () => {
    await bookmarkRepo.create({ title: 'Mark', url: 'https://mark.example.org/' });
    await storePreview('https://mark.example.org/', IMG);
    await storePreview('https://visit.example.org/', IMG);
    const clearPlatform = vi.fn(() => Promise.resolve());
    expect(await clearBrowserData(clearPlatform)).toBe(2);
    expect(clearPlatform).toHaveBeenCalledTimes(1);
    expect(await previewRepo.table.count()).toBe(0);
  });

  it('a failing platform part still deletes every preview picture and passes the failure on', async () => {
    await storePreview('https://visit.example.org/', IMG);
    const clearPlatform = vi.fn(() => Promise.reject(new Error('webview')));
    await expect(clearBrowserData(clearPlatform)).rejects.toThrow('webview');
    expect(await previewRepo.table.count()).toBe(0);
  });
});

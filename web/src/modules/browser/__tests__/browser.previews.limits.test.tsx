// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import type { Table } from 'dexie';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setPlatform } from '@/core/platform';
import { setSettings } from '@/core/settings/settings';

const fetchPublic = vi.fn();
vi.mock('@/core/net/fetchPublic', () => ({ fetchPublic: (...a: unknown[]) => fetchPublic(...a) }));

import { StartPage } from '../components/StartPage';
import { ensurePreviews, resetPreviewSession, usePreviews } from '../lib/previews';
import { bookmarkRepo, historyRepo, previewRepo } from '../repo';
import { useBrowserTabs } from '../tabsStore';
import { desktopPlatform, openTab, renderPage, resetTabs, settle, stubDom } from './harness';

const clear = (t: unknown) => (t as Table).clear();
const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)));
const notFound = () => Promise.resolve(new Response('', { status: 404 }));

function Probe({ urls, enabled }: { urls: string[]; enabled: boolean }) {
  usePreviews(urls, enabled);
  return null;
}

beforeEach(async () => {
  stubDom();
  resetTabs();
  resetPreviewSession();
  fetchPublic.mockReset();
  fetchPublic.mockImplementation(notFound);
  await clear(previewRepo.table);
  await clear(bookmarkRepo.table);
  await clear(historyRepo.table);
  await setSettings('module.browser', { tabPreview: false });
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  setPlatform(undefined);
});

describe('previews: setting off', () => {
  it('usePreviews with the setting off neither reads the table nor fetches', async () => {
    const where = vi.spyOn(previewRepo.table, 'where');
    render(<Probe urls={['https://a.example.org/', 'https://b.example.org/']} enabled={false} />);
    await wait(60);
    expect(where).not.toHaveBeenCalled();
    expect(fetchPublic).not.toHaveBeenCalled();
  });

  it('the start view with the setting off (bookmarks and recent tiles) reads and fetches nothing', async () => {
    const where = vi.spyOn(previewRepo.table, 'where');
    await bookmarkRepo.create({ title: 'Mark', url: 'https://mark.example.org/' });
    await historyRepo.create({ title: 'Visit', url: 'https://visit.example.org/' });
    const marks = await bookmarkRepo.active().toArray();
    render(
      <StartPage
        input=""
        onInput={() => undefined}
        onSubmit={() => undefined}
        historyOn
        marks={marks}
        onOpen={() => undefined}
        onShowAllBookmarks={() => undefined}
        previews={false}
      />,
    );
    await screen.findByRole('button', { name: /Visit/ });
    await wait(60);
    expect(where).not.toHaveBeenCalled();
    expect(fetchPublic).not.toHaveBeenCalled();
  });

  it('control: with the setting on the same tiles are fetched', async () => {
    await bookmarkRepo.create({ title: 'Mark', url: 'https://mark.example.org/' });
    desktopPlatform();
    await setSettings('module.browser', { tabPreview: true });
    await renderPage();
    await waitFor(() => expect(fetchPublic).toHaveBeenCalled());
    expect(fetchPublic.mock.calls[0]![0]).toBe('https://mark.example.org/');
  });
});

describe('previews: never for private tabs', () => {
  beforeEach(async () => {
    await setSettings('module.browser', { tabPreview: true });
  });

  it('a private tab on the start view does not fetch the tiles, whatever the setting says', async () => {
    await bookmarkRepo.create({ title: 'Mark', url: 'https://mark.example.org/' });
    desktopPlatform();
    await renderPage();
    // Wait for the control fetch of the normal start view, then go private.
    await waitFor(() => expect(fetchPublic).toHaveBeenCalledTimes(1));
    fetchPublic.mockClear();
    resetPreviewSession();
    await act(async () => void useBrowserTabs.getState().newTab(true));
    await settle(5);
    await wait(60);
    expect(fetchPublic).not.toHaveBeenCalled();
  });

  it('the tab overview fetches normal https tabs only, never a private one', async () => {
    desktopPlatform();
    const user = userEvent.setup();
    await renderPage();
    await openTab('https://normal.example.org/');
    await openTab('https://secret.example.org/', true);
    fetchPublic.mockClear();
    await user.click(screen.getByRole('button', { name: 'Weitere Aktionen' }));
    await user.click(screen.getByRole('button', { name: 'Alle Tabs anzeigen' }));
    await waitFor(() => expect(fetchPublic).toHaveBeenCalled());
    await wait(60);
    const urls = fetchPublic.mock.calls.map((c) => c[0]);
    expect(urls).toContain('https://normal.example.org/');
    expect(urls).not.toContain('https://secret.example.org/');
  });
});

describe('previews: stop when off or gone', () => {
  beforeEach(async () => {
    await setSettings('module.browser', { tabPreview: true });
  });

  /** Pages answer with a picture link only when released; the picture itself always loads. */
  function heldPages(): Array<() => void> {
    const release: Array<() => void> = [];
    fetchPublic.mockImplementation((url: string, _a, _b, kind: string) =>
      kind === 'image'
        ? Promise.resolve(new Response(new Uint8Array([1]), { status: 200 }))
        : new Promise<Response>((resolve) =>
            release.push(() =>
              resolve(
                new Response(`<meta property="og:image" content="${url}og.png">`, { status: 200 }),
              ),
            ),
          ),
    );
    vi.stubGlobal('createImageBitmap', () =>
      Promise.resolve({ width: 32, height: 20, close: () => undefined }),
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      fillRect: () => undefined,
      drawImage: () => undefined,
    } as unknown as CanvasRenderingContext2D);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue('data:image/webp;base64,AA');
    return release;
  }

  it('control: with the setting on and mounted, released pages are stored', async () => {
    const release = heldPages();
    render(<Probe urls={['https://c0.example.org/']} enabled />);
    await waitFor(() => expect(release).toHaveLength(1));
    await act(async () => release[0]!());
    await waitFor(async () => expect(await previewRepo.table.count()).toBe(1));
  });

  it('after unmount nothing queued is fetched and no running result is stored', async () => {
    const release = heldPages();
    const urls = Array.from({ length: 5 }, (_, i) => `https://u${i}.example.org/`);
    const view = render(<Probe urls={urls} enabled />);
    await waitFor(() => expect(fetchPublic).toHaveBeenCalledTimes(2));
    view.unmount();
    for (const r of release) await act(async () => r());
    await wait(60);
    expect(fetchPublic.mock.calls.filter((c) => c[3] === 'page')).toHaveLength(2);
    expect(await previewRepo.table.count()).toBe(0);
  });

  it('switched off in the store: queued fetches stop and running results are not stored', async () => {
    const release = heldPages();
    const urls = Array.from({ length: 5 }, (_, i) => `https://o${i}.example.org/`);
    await ensurePreviews(urls);
    await waitFor(() => expect(fetchPublic).toHaveBeenCalledTimes(2));
    await setSettings('module.browser', { tabPreview: false });
    for (let i = 0; i < 5; i++) {
      await waitFor(() => expect(release.length).toBeGreaterThan(Math.min(i, 1)));
      await act(async () => release[i]?.());
      await wait(10);
    }
    await wait(60);
    expect(fetchPublic.mock.calls.filter((c) => c[3] === 'page')).toHaveLength(2);
    expect(await previewRepo.table.count()).toBe(0);
  });
});

describe('previews: concurrency', () => {
  it('fetches at most 2 pages at a time and continues as they finish', async () => {
    await setSettings('module.browser', { tabPreview: true });
    let inFlight = 0;
    let peak = 0;
    const release: Array<() => void> = [];
    fetchPublic.mockImplementation(() => {
      inFlight++;
      peak = Math.max(peak, inFlight);
      return new Promise<Response>((resolve) => {
        release.push(() => {
          inFlight--;
          resolve(new Response('', { status: 404 }));
        });
      });
    });
    const urls = Array.from({ length: 6 }, (_, i) => `https://s${i}.example.org/`);
    await ensurePreviews(urls);
    await waitFor(() => expect(fetchPublic).toHaveBeenCalledTimes(2));
    await wait(30);
    expect(fetchPublic).toHaveBeenCalledTimes(2);
    for (let done = 0; done < 6; done++) {
      await waitFor(() => expect(release.length).toBeGreaterThan(done));
      await act(async () => release[done]!());
      await wait(5);
      expect(inFlight).toBeLessThanOrEqual(2);
    }
    await waitFor(() => expect(fetchPublic).toHaveBeenCalledTimes(6));
    expect(peak).toBe(2);
  });
});

// @vitest-environment jsdom
/**
 * The picked tile goes when its item disappears (engine stop empties the torrent list): a torrent that
 * comes back under the same id does not reopen its detail by itself.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getPlatform, setPlatform } from '@/core/platform';
import { createFakeTorrent } from '@/core/platform/fakeTorrent';
import type { TorrentInfo } from '@/core/platform/torrent';
import { resetDevicePrefsCache, setDevicePrefs } from '../devicePrefs';
import { resetTorrents, useTorrents } from '../torrentStore';
import DownloadsPage from '../routes/DownloadsPage';

vi.mock('@/core/settings/settings', () => ({
  useSettings: () => [undefined],
  settingsRepo: { get: async () => undefined },
}));

const torrent: TorrentInfo = {
  id: 7,
  infoHash: 'a'.repeat(40),
  name: 'Ubuntu Desktop',
  dir: '/tmp/x',
  state: 'downloading',
  progressBytes: 10,
  totalBytes: 100,
  uploadedBytes: 0,
  downBps: 1,
  upBps: 0,
  peers: 1,
  ratio: 0,
  error: null,
};

beforeEach(() => {
  localStorage.clear();
  resetDevicePrefsCache();
});
afterEach(() => setPlatform(undefined));

describe('downloads page pick', () => {
  it('drops the picked tile when its item disappears and does not reopen it when it returns', async () => {
    const base = getPlatform();
    setPlatform({
      ...base,
      downloads: {
        ...base.downloads,
        supported: true,
        watch: async (cb) => cb([]),
        setLimit: async () => undefined,
      },
      torrent: { ...createFakeTorrent(), supported: true },
    });
    setDevicePrefs({ torrent: true });
    render(
      <MemoryRouter>
        <DownloadsPage />
      </MemoryRouter>,
    );
    await vi.waitFor(() =>
      expect(screen.getByTestId('torrent-status').getAttribute('data-state')).toBe('ready'),
    );
    act(() => useTorrents.setState({ torrents: [torrent] }));
    fireEvent.click(await screen.findByRole('button', { name: 'Ubuntu Desktop' }));
    expect(screen.getByTestId('downloads-detail')).toBeTruthy();
    expect(document.querySelector('[aria-current="true"]')).not.toBeNull();

    act(() => resetTorrents());
    act(() => useTorrents.setState({ torrents: [torrent] }));
    expect(screen.queryByTestId('downloads-detail')).toBeNull();
    expect(document.querySelector('[aria-current="true"]')).toBeNull();
  });
});

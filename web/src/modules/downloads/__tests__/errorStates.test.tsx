// @vitest-environment jsdom
/**
 * Failures say so: a list that could not be watched is not „nothing there“, and a torrent start that
 * throws on the way to the engine ends in „failed“, never a lasting „startet“.
 */
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getPlatform, setPlatform } from '@/core/platform';
import type { DownloadJob } from '@/core/platform/downloads';
import { createFakeTorrent } from '@/core/platform/fakeTorrent';
import { t } from '@/strings';

const notice = vi.hoisted(() => ({ fail: false }));
vi.mock('@/core/legal/notices', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  requireNotice: async () => {
    if (notice.fail) throw new Error('notice store broke');
  },
}));

import { resetDevicePrefsCache, setDevicePrefs } from '../devicePrefs';
import { settings, type DownloadsPrefs } from '../settings';
import { ensureWatching, useJobs } from '../store';
import { clearStopped } from '../torrentStore';
import { TorrentSection } from '../routes/TorrentSection';

beforeEach(() => {
  localStorage.clear();
  resetDevicePrefsCache();
  clearStopped();
  notice.fail = false;
  useJobs.setState({ jobs: undefined, failed: false });
});
afterEach(() => setPlatform(undefined));

describe('downloads list', () => {
  it('marks a failed watch and clears the mark once a retry delivers the list', async () => {
    let fail = true;
    const base = getPlatform();
    setPlatform({
      ...base,
      downloads: {
        ...base.downloads,
        supported: true,
        watch: async (cb: (jobs: DownloadJob[]) => void) => {
          if (fail) throw new Error('watch failed');
          cb([]);
        },
      } as typeof base.downloads,
    });
    ensureWatching();
    await waitFor(() => expect(useJobs.getState().failed).toBe(true));
    expect(useJobs.getState().jobs).toBeUndefined();
    fail = false;
    ensureWatching();
    await waitFor(() => expect(useJobs.getState()).toMatchObject({ jobs: [], failed: false }));
  });
});

describe('torrent start', () => {
  it('shows „failed“ when the way to the engine throws', async () => {
    notice.fail = true;
    setPlatform({ ...getPlatform(), torrent: { ...createFakeTorrent(), supported: true } });
    setDevicePrefs({ torrent: true });
    render(
      <TorrentSection
        prefs={settings.defaults as DownloadsPrefs}
        incoming={null}
        onIncomingHandled={() => {}}
        currentId={null}
        onOpen={() => {}}
        onDeleteData={() => {}}
      />,
    );
    expect(await screen.findByText(t.downloads.torrent.startFailed)).toBeTruthy();
  });
});

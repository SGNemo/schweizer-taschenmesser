// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDisk } from '@/core/platform/fakeDisk';
import type { DiskService } from '@/core/platform/disk';
import { tDisk } from '@/strings.disk';
import ScanPage from '../routes/ScanPage';
import { useDiskStore } from '../store';

let disk: DiskService;
vi.mock('@/core/platform', () => ({
  getPlatform: () => ({ disk, app: { openUrl: () => Promise.resolve() } }),
}));

// The treemap needs layout (ResizeObserver, canvas); it has its own tests. The page is tested around it.
vi.mock('../components/ScanView', () => ({
  ScanView: () => <p data-testid="scan-view" />,
}));

const draw = () =>
  render(
    <MemoryRouter initialEntries={['/disk/scan']}>
      <Routes>
        <Route path="/disk" element={<p>drives page</p>} />
        <Route path="/disk/scan" element={<ScanPage />} />
      </Routes>
    </MemoryRouter>,
  );

// The real store actions, so a test that swaps them for spies cannot leak into the next one.
const realActions = {
  togglePause: useDiskStore.getState().togglePause,
  cancel: useDiskStore.getState().cancel,
};

beforeEach(() => {
  disk = createFakeDisk();
  Element.prototype.scrollIntoView = () => undefined;
  useDiskStore.setState({
    phase: 'idle',
    root: null,
    scanId: null,
    summary: null,
    progress: null,
    error: null,
    paused: false,
    live: [],
    basket: [],
    ...realActions,
  });
});
afterEach(cleanup);

describe('scan page', () => {
  it('leads back to the drives page when no scan was started', () => {
    draw();
    expect(screen.getByText('drives page')).toBeVisible();
  });

  it('a failed scan shows the reason as an alert and the way back to the drives', () => {
    useDiskStore.setState({ phase: 'failed', root: 'C:\\', error: 'not-found' });
    draw();
    expect(screen.getByRole('heading', { name: tDisk.scan.title('C:\\') })).toBeVisible();
    expect(screen.getByRole('alert')).toHaveTextContent(tDisk.scan.failed('not-found'));
    expect(screen.getByRole('link', { name: tDisk.scan.back })).toHaveAttribute('href', '/disk');
  });

  it('a finished scan shows the totals as figures with their names', async () => {
    await useDiskStore.getState().start('C:\\');
    await waitFor(() => expect(useDiskStore.getState().phase).toBe('done'), { timeout: 10_000 });
    draw();
    expect(screen.getByRole('heading', { name: tDisk.scan.title('C:\\') })).toBeVisible();
    expect(screen.getByTestId('scan-total')).toBeVisible();
    expect(screen.getByText(tDisk.scan.totalUsed)).toBeVisible();
    expect(screen.getByText(tDisk.scan.files)).toBeVisible();
    expect(screen.getByText(tDisk.scan.folders)).toBeVisible();
    expect(screen.getByTestId('scan-view')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('a running scan offers pause and cancel in one status line', async () => {
    const pause = vi.fn(async () => undefined);
    const cancel = vi.fn(async () => undefined);
    useDiskStore.setState({
      phase: 'scanning',
      root: 'C:\\',
      scanId: null,
      togglePause: pause,
      cancel,
    });
    draw();
    expect(screen.getByText(tDisk.scan.scanning)).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: tDisk.scan.pause }));
    expect(pause).toHaveBeenCalledTimes(1);
    await userEvent.click(screen.getByRole('button', { name: tDisk.scan.cancel }));
    expect(cancel).toHaveBeenCalledTimes(1);
  });
});

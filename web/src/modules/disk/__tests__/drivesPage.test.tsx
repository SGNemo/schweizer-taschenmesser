// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeDisk } from '@/core/platform/fakeDisk';
import { createFakeSystem } from '@/core/platform/fakeSystem';
import type { DiskService } from '@/core/platform/disk';
import { tDisk } from '@/strings.disk';
import DrivesPage from '../routes/DrivesPage';
import { useDiskStore } from '../store';

let disk: DiskService;
const system = createFakeSystem();
vi.mock('@/core/platform', () => ({
  getPlatform: () => ({ disk, system, app: { openUrl: () => Promise.resolve() } }),
}));

function Where() {
  const l = useLocation();
  return <p data-testid="where">{l.pathname + l.search}</p>;
}
const draw = (url = '/disk') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <DrivesPage />
      <Where />
    </MemoryRouter>,
  );

beforeEach(() => {
  disk = createFakeDisk();
  Element.prototype.scrollIntoView = () => undefined;
  useDiskStore.setState({ phase: 'idle', root: null, scanId: null, summary: null, progress: null });
});
afterEach(cleanup);

describe('Dieser PC page', () => {
  it('has the page title, a labelled tab list with the drives tab selected, and the privacy sentence', async () => {
    draw();
    expect(screen.getByRole('heading', { level: 1, name: tDisk.title })).toBeInTheDocument();
    const tabs = screen.getByRole('navigation', { name: tDisk.tabsLabel });
    expect(within(tabs).getAllByRole('button')).toHaveLength(5);
    expect(within(tabs).getByRole('button', { current: 'page' })).toHaveTextContent(
      tDisk.tabs.drives,
    );
    expect(screen.getByText(tDisk.help.privacy)).toBeVisible();
  });

  it('lists the drives as a labelled list once they are read', async () => {
    draw();
    const list = await screen.findByRole('list', { name: tDisk.tabs.drives });
    // Three invented drives in the fake disk.
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
    expect(within(list).getByText(/C:\\/)).toBeVisible();
  });

  it('says so when no drive is found', async () => {
    disk = { ...createFakeDisk(), listDrives: async () => [] };
    draw();
    expect(await screen.findByText(tDisk.empty)).toBeVisible();
  });

  it('says so when the drives cannot be read', async () => {
    disk = {
      ...createFakeDisk(),
      listDrives: () => Promise.reject(new Error('denied')),
    };
    draw();
    expect(await screen.findByRole('alert')).toHaveTextContent(tDisk.failedDrives);
  });

  it('switches to the system tab and keeps the choice in the URL', async () => {
    draw();
    await userEvent.click(screen.getByRole('button', { name: tDisk.tabs.system }));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/disk?tab=system'));
    expect(screen.getByRole('button', { name: tDisk.tabs.system })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('opens the tab named in the URL and falls back to the drives for an unknown one', async () => {
    draw('/disk?tab=history');
    expect(screen.getByRole('button', { name: tDisk.tabs.history })).toHaveAttribute(
      'aria-current',
      'page',
    );
    cleanup();
    draw('/disk?tab=nonsense');
    expect(screen.getByRole('button', { name: tDisk.tabs.drives })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('sends an old ?tab=startup link to "Optimieren"', async () => {
    draw('/disk?tab=startup');
    await waitFor(() => expect(screen.getByTestId('where').textContent).toContain('tab=optimize'));
    expect(screen.getByRole('button', { name: tDisk.tabs.optimize })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });
});

// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useLiveAttention } from '@/core/modules/liveAttention';
import type { DriveInfo } from '@/core/platform/disk';
import { t } from '@/strings';
import DrivesWidget from '../widgets/DrivesWidget';

const listDrives = vi.fn<() => Promise<DriveInfo[]>>();
vi.mock('@/core/platform', () => ({
  getPlatform: () => ({ disk: { listDrives } }),
}));

const GB = 1000 ** 3;
const drive = (root: string, totalGb: number, freeGb: number, isSystem = false): DriveInfo => ({
  root,
  label: '',
  fileSystem: 'NTFS',
  kind: 'fixed',
  media: 'ssd',
  totalBytes: totalGb * GB,
  freeBytes: freeGb * GB,
  bus: 'nvme',
  model: '',
  isSystem,
  health: { status: 'ok', temperatureC: null, gap: null },
});

beforeEach(() => {
  listDrives.mockReset();
});
afterEach(() => {
  cleanup();
  useLiveAttention.getState().clear('disk:drives');
});

describe('drives widget', () => {
  it('says there are no drives (from the string table) when the list is empty', async () => {
    listDrives.mockResolvedValue([]);
    render(<DrivesWidget />);
    expect(await screen.findByText(t.diskWidget.empty)).toBeVisible();
  });

  it('says the drives are unavailable when the platform fails', async () => {
    listDrives.mockRejectedValue(new Error('no disk'));
    render(<DrivesWidget />);
    expect(await screen.findByText(t.diskWidget.unavailable)).toBeVisible();
  });

  it('shows one ring per drive with the drive root and the free space, sizes only', async () => {
    listDrives.mockResolvedValue([drive('D:\\', 2000, 1300), drive('C:\\', 500, 250, true)]);
    render(<DrivesWidget />);
    expect(await screen.findByText('C:\\')).toBeVisible();
    expect(screen.getByText('D:\\')).toBeVisible();
    expect(screen.getAllByText(/frei/).length).toBe(2);
    expect(listDrives).toHaveBeenCalledTimes(1);
  });

  it('puts the system drive first, whatever the order of the list', async () => {
    listDrives.mockResolvedValue([drive('D:\\', 2000, 1300), drive('C:\\', 500, 250, true)]);
    render(<DrivesWidget />);
    const c = await screen.findByText('C:\\');
    const d = screen.getByText('D:\\');
    expect(c.compareDocumentPosition(d) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('says a nearly full drive in words and publishes the attention, then clears it on unmount', async () => {
    listDrives.mockResolvedValue([drive('C:\\', 500, 5, true)]);
    const { unmount } = render(<DrivesWidget />);
    expect(await screen.findByText(/fast voll|wird knapp/)).toBeVisible();
    await waitFor(() =>
      expect(useLiveAttention.getState().bySource['disk:drives']?.length).toBeGreaterThan(0),
    );
    unmount();
    expect(useLiveAttention.getState().bySource['disk:drives']).toBeUndefined();
  });
});

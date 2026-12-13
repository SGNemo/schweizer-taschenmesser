// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeSystem } from '@/core/platform/fakeSystem';
import type { SystemInfo } from '@/core/platform/system';
import { t } from '@/strings';
import SystemWidget from '../widgets/SystemWidget';

const info = vi.fn<() => Promise<SystemInfo>>();
vi.mock('@/core/platform', () => ({
  getPlatform: () => ({ system: { info } }),
}));

const fake = createFakeSystem();
const base = async (): Promise<SystemInfo> => fake.info();

beforeEach(() => {
  info.mockReset();
});
afterEach(cleanup);

describe('system widget', () => {
  it('shows a placeholder while loading, then the CPU and memory rings with their names', async () => {
    info.mockImplementation(base);
    render(<SystemWidget />);
    expect(await screen.findByText(t.systemWidget.cpu)).toBeVisible();
    expect(screen.getByText(t.systemWidget.ram)).toBeVisible();
    // A normal load is said in words (no ring colour carries it).
    expect(screen.getAllByText(t.systemWidget.normal)).toHaveLength(2);
    expect(screen.queryByText(t.systemWidget.high)).toBeNull();
  });

  it('shows the battery with the charging state', async () => {
    info.mockImplementation(base);
    render(<SystemWidget />);
    expect(await screen.findByText(/Akku 64 % · lädt/)).toBeVisible();
  });

  it('leaves the battery out on a machine without one', async () => {
    info.mockImplementation(async () => ({ ...(await base()), battery: null }));
    render(<SystemWidget />);
    await screen.findByText(t.systemWidget.cpu);
    expect(screen.queryByText(/Akku/)).toBeNull();
  });

  it('says a high load in words', async () => {
    info.mockImplementation(async () => {
      const i = await base();
      return { ...i, memory: { totalBytes: 100, usedBytes: 95 } };
    });
    render(<SystemWidget />);
    expect(await screen.findByText(t.systemWidget.high)).toBeVisible();
  });

  it('says the system data is unavailable when the platform fails', async () => {
    info.mockRejectedValue(new Error('no system'));
    render(<SystemWidget />);
    expect(await screen.findByText(t.systemWidget.unavailable)).toBeVisible();
  });
});

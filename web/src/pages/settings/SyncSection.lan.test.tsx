// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Button } from '@/ui';
import { useSyncStatus } from '@/core/sync/status';

// Desktop with the LAN hub: home is preselected; the own server opens on its tile or, once connected, in a folded group.
vi.mock('@/core/platform', () => ({
  getPlatform: () => ({ kind: 'desktop', isNative: true, lanHub: { supported: true } }),
}));
vi.mock('@/core/sync/service', () => ({
  connect: vi.fn(),
  disconnect: vi.fn(),
  refreshServerStatus: vi.fn(),
  resetServer: vi.fn(),
  signOutThisDevice: vi.fn(async () => 'ok'),
  syncNow: vi.fn(),
}));
vi.mock('./SyncConflicts', () => ({ SyncConflicts: () => null }));
vi.mock('./SyncDevices', () => ({ SyncDevices: () => null }));
vi.mock('./SyncRenewEncryption', () => ({ SyncRenewEncryption: () => null }));
// The home-network block's own main action (its real section needs the native hub).
vi.mock('./LanHubSection', () => ({
  LanHubSection: () => <Button variant="primary">Gerät koppeln</Button>,
}));

import { SyncSection } from './SyncSection';

const primaries = (container: ParentNode) =>
  Array.from(container.querySelectorAll<HTMLElement>('[data-variant="primary"]')).map(
    (el) => el.textContent,
  );

afterEach(() => {
  useSyncStatus.setState({ phase: 'off', via: undefined });
});

describe('SyncSection on a desktop with the LAN hub', () => {
  it('preselects home: the hub action is the one primary, no server group or form yet', async () => {
    const { container } = render(<SyncSection />);
    await screen.findByText('Gerät koppeln');
    expect(
      (screen.getByRole('radio', { name: 'Im Heimnetz mit meinen Geräten' }) as HTMLInputElement)
        .checked,
    ).toBe(true);
    expect(screen.queryByTestId('sync-group-server')).toBeNull();
    expect(screen.queryByLabelText('Server-Adresse')).toBeNull();
    expect(primaries(container)).toEqual(['Gerät koppeln']);
  });

  it('choosing the own server swaps the hub for the form, whose connect button is the only primary', () => {
    const { container } = render(<SyncSection />);
    fireEvent.click(screen.getByRole('radio', { name: 'Eigener Server' }));
    expect(screen.queryByText('Gerät koppeln')).toBeNull();
    expect(screen.getByLabelText('Server-Adresse')).toBeTruthy();
    expect(primaries(container)).toEqual(['Verbinden']);
    expect(container.querySelector('button[type="submit"]')).toHaveAttribute(
      'data-variant',
      'primary',
    );
  });

  it('once an own server is connected, the tiles are gone and the fold holds the connected state', async () => {
    useSyncStatus.setState({ phase: 'idle', via: 'server' });
    const { container } = render(<SyncSection />);
    await screen.findByText('Gerät koppeln');
    expect(screen.queryByTestId('sync-path')).toBeNull();
    const group = screen.getByTestId('sync-group-server') as HTMLDetailsElement;
    group.open = true;
    // the fold holds the connected state (no connect form), so the hub action stays the connect-type primary
    expect(group.querySelector('button[type="submit"]')).toBeNull();
    expect(primaries(container)).toContain('Gerät koppeln');
  });

  it('after a connected server is disconnected, home is offered again, not the server form', async () => {
    render(<SyncSection />);
    fireEvent.click(screen.getByRole('radio', { name: 'Eigener Server' }));
    expect(screen.getByLabelText('Server-Adresse')).toBeTruthy();
    act(() => useSyncStatus.setState({ phase: 'idle', via: 'server' }));
    expect(screen.queryByTestId('sync-path')).toBeNull();
    act(() => useSyncStatus.setState({ phase: 'off', via: undefined }));
    await screen.findByText('Gerät koppeln');
    expect(
      (screen.getByRole('radio', { name: 'Im Heimnetz mit meinen Geräten' }) as HTMLInputElement)
        .checked,
    ).toBe(true);
    expect(screen.queryByLabelText('Server-Adresse')).toBeNull();
  });
});

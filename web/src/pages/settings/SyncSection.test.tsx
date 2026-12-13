// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const platformKind = vi.hoisted(() => ({ value: 'web' }));
vi.mock('@/core/platform', () => ({
  getPlatform: () => ({
    kind: platformKind.value,
    isNative: false,
    lanHub: { supported: false },
    lanClient: undefined,
    fetch: async () => {
      throw new Error('no sync server here');
    },
  }),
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

import { useSyncStatus } from '@/core/sync/status';
import { ENCRYPT_BY_DEFAULT, SyncSection, firstPath } from './SyncSection';

const choose = (name: string) => fireEvent.click(screen.getByRole('radio', { name }));

afterEach(() => {
  platformKind.value = 'web';
  vi.unstubAllGlobals();
});

describe('firstPath', () => {
  it('opens home where the app has LAN, the server where it serves the app, else nothing', () => {
    expect(firstPath(true)).toBe('home');
    expect(firstPath(false)).toBeUndefined();
    expect(firstPath(false, true)).toBe('server');
    expect(firstPath(true, true)).toBe('server');
  });
});

describe('SyncSection before the first connect', () => {
  it('starts with three tiles, none checked, and no server form', () => {
    render(<SyncSection />);
    const radios = screen.getAllByRole('radio');
    expect(radios).toHaveLength(3);
    expect(radios.every((r) => !(r as HTMLInputElement).checked)).toBe(true);
    expect(screen.getByRole('group', { name: 'Wie sollen deine Geräte abgleichen?' })).toBeTruthy();
    expect(screen.queryByLabelText('Server-Adresse')).toBeNull();
  });

  it('proposes end-to-end encryption under the own server and shows no plaintext warning', () => {
    expect(ENCRYPT_BY_DEFAULT).toBe(true);
    render(<SyncSection />);
    choose('Eigener Server');
    expect(screen.getByLabelText('Server-Adresse')).toBeTruthy();
    expect(screen.getByRole('switch').getAttribute('aria-checked')).toBe('true');
    expect(screen.queryByTestId('sync-plain-warning')).toBeNull();
  });

  it('"Später" shows one sentence and no form', () => {
    render(<SyncSection />);
    choose('Später');
    expect(screen.getByTestId('sync-later')).toBeTruthy();
    expect(screen.queryByLabelText('Server-Adresse')).toBeNull();
  });

  it('the home tile in the browser offers the own server, which opens its form', () => {
    render(<SyncSection />);
    choose('Im Heimnetz mit meinem PC');
    expect(screen.getByTestId('sync-home-web')).toBeTruthy();
    expect(screen.queryByLabelText('Server-Adresse')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Eigenen Server einrichten' }));
    expect(screen.getByLabelText('Server-Adresse')).toBeTruthy();
    expect(screen.queryByTestId('sync-home-web')).toBeNull();
  });

  it('the paste button fills the address from the clipboard, trimmed', async () => {
    const readText = vi.fn(async () => '  https://sync.example.org \n');
    vi.stubGlobal('navigator', { ...navigator, clipboard: { readText } });
    render(<SyncSection />);
    choose('Eigener Server');
    fireEvent.click(screen.getByTestId('sync-paste-url'));
    await waitFor(() =>
      expect((screen.getByLabelText('Server-Adresse') as HTMLInputElement).value).toBe(
        'https://sync.example.org',
      ),
    );
    expect(readText).toHaveBeenCalledTimes(1);
  });

  it('the home tile button moves focus to the address field', async () => {
    render(<SyncSection />);
    choose('Im Heimnetz mit meinem PC');
    fireEvent.click(screen.getByRole('button', { name: 'Eigenen Server einrichten' }));
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByLabelText('Server-Adresse')),
    );
  });

  it('on Android there are no paste buttons (the WebView refuses the clipboard read)', () => {
    platformKind.value = 'android';
    render(<SyncSection />);
    choose('Eigener Server');
    expect(screen.getByLabelText('Server-Adresse')).toBeTruthy();
    expect(screen.queryByTestId('sync-paste-url')).toBeNull();
    expect(screen.queryByTestId('sync-paste-token')).toBeNull();
  });
});

describe('SyncSection with an own server connected', () => {
  afterEach(() => useSyncStatus.setState({ phase: 'off', via: undefined, quarantined: 0 }));

  it('entries set aside are one calm line, none without them', () => {
    useSyncStatus.setState({ phase: 'idle', via: 'server', quarantined: 0 });
    const { unmount } = render(<SyncSection />);
    expect(screen.queryByTestId('sync-quarantined')).toBeNull();
    unmount();
    useSyncStatus.setState({ quarantined: 1 });
    render(<SyncSection />);
    const line = screen.getByTestId('sync-quarantined');
    expect(line.textContent).toMatch(/^1 Eintrag bleibt vorerst nur auf diesem Gerät/);
    expect(line.getAttribute('role')).toBeNull(); // no alert: nothing is broken
  });
});

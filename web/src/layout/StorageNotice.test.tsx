// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { dismissStorageNotice, showStorageNotice } from '@/core/db/storageAlerts';
import { StorageNotice } from './StorageNotice';

afterEach(() => {
  act(() => dismissStorageNotice());
  vi.unstubAllGlobals();
});

describe('StorageNotice', () => {
  it('asks to reload after another window upgraded, and stays (no lesser notice replaces it)', () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { ...window.location, reload });
    render(<StorageNotice />);
    act(() => showStorageNotice('versionchange'));
    act(() => showStorageNotice('quota'));
    expect(screen.getByTestId('storage-notice')).toHaveTextContent('anderen Fenster oder Tab');
    fireEvent.click(screen.getByRole('button', { name: 'Neu laden' }));
    expect(reload).toHaveBeenCalled();
  });

  it('shows the full-storage notice with where to free space until it is closed', () => {
    render(<StorageNotice />);
    act(() => showStorageNotice('quota'));
    expect(screen.getByRole('alert')).toHaveTextContent('Sync & Backup → Speicher');
    fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('the "close other windows" notice goes once the database opened', () => {
    render(<StorageNotice />);
    act(() => showStorageNotice('blocked'));
    expect(screen.getByRole('status')).toHaveTextContent('andere Nemo-Fenster');
    act(() => dismissStorageNotice('quota'));
    expect(screen.getByRole('status')).toBeTruthy();
    act(() => dismissStorageNotice('blocked'));
    expect(screen.queryByTestId('storage-notice')).toBeNull();
  });
});

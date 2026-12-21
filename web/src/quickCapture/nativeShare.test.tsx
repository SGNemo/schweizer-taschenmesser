// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setPlatform } from '@/core/platform';
import { createWebPlatform } from '@/core/platform/web';
import { useUiStore } from '@/stores/ui';
import { resetSharedBankFiles, takeSharedBankFiles } from '@/core/handoff/bankFile';
import { takeSharedFiles, useNativeShare, widgetRoute } from './nativeShare';

function Probe() {
  useNativeShare();
  const l = useLocation();
  return <p data-testid="where">{l.pathname + l.search}</p>;
}

afterEach(() => {
  setPlatform(undefined);
  resetSharedBankFiles();
});

describe('useNativeShare', () => {
  it('opens /share with the shared text when the Android plugin has one', async () => {
    const takePending = vi.fn(async () => ({ title: 'Weg', text: 'https://wandern.example/weg' }));
    setPlatform({ ...createWebPlatform(), share: { supported: true, takePending } });
    render(
      <MemoryRouter>
        <Probe />
      </MemoryRouter>,
    );
    await waitFor(() =>
      expect(screen.getByTestId('where')).toHaveTextContent('/share?title=Weg&text='),
    );
  });

  it('opens /share with the count of shared files (device exchange, package 3)', async () => {
    const takePending = vi.fn(async () => ({ title: '', text: '', files: 3, left: 1 }));
    setPlatform({ ...createWebPlatform(), share: { supported: true, takePending } });
    render(
      <MemoryRouter>
        <Probe />
      </MemoryRouter>,
    );
    await waitFor(() =>
      expect(screen.getByTestId('where')).toHaveTextContent('/share?files=3&left=1'),
    );
  });

  it('stays put when nothing was shared or the platform has no share service', async () => {
    const takePending = vi.fn(async () => undefined);
    setPlatform({ ...createWebPlatform(), share: { supported: true, takePending } });
    render(
      <MemoryRouter>
        <Probe />
      </MemoryRouter>,
    );
    await waitFor(() => expect(takePending).toHaveBeenCalled());
    expect(screen.getByTestId('where')).toHaveTextContent('/');
    expect(screen.getByTestId('where').textContent).toBe('/');
  });

  it('opens capture, search or Heute for a launcher shortcut or the quick-settings tile', async () => {
    useUiStore.setState({ quickAddOpen: false, paletteOpen: false });
    const capture = vi.fn(async () => ({ title: '', text: '', open: 'capture' as const }));
    setPlatform({ ...createWebPlatform(), share: { supported: true, takePending: capture } });
    const first = render(
      <MemoryRouter initialEntries={['/todos']}>
        <Probe />
      </MemoryRouter>,
    );
    await waitFor(() => expect(useUiStore.getState().quickAddOpen).toBe(true));
    expect(screen.getByTestId('where').textContent).toBe('/todos');
    first.unmount();

    const search = vi.fn(async () => ({ title: '', text: '', open: 'search' as const }));
    setPlatform({ ...createWebPlatform(), share: { supported: true, takePending: search } });
    const second = render(
      <MemoryRouter>
        <Probe />
      </MemoryRouter>,
    );
    await waitFor(() => expect(useUiStore.getState().paletteOpen).toBe(true));
    second.unmount();

    const today = vi.fn(async () => ({ title: '', text: '', open: 'today' as const }));
    setPlatform({ ...createWebPlatform(), share: { supported: true, takePending: today } });
    render(
      <MemoryRouter initialEntries={['/notes']}>
        <Probe />
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/'));
    useUiStore.setState({ quickAddOpen: false, paletteOpen: false });
  });

  it('keeps a waiting share ahead of a shortcut', async () => {
    const both = vi.fn(async () => ({ title: '', text: 'Milch', open: 'today' as const }));
    setPlatform({ ...createWebPlatform(), share: { supported: true, takePending: both } });
    render(
      <MemoryRouter>
        <Probe />
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/share?'));
  });

  it('a shared bank file opens Buchungen, is handed to finance and is read only on demand', async () => {
    const files = [{ name: 'umsaetze.csv', size: 4, path: '/files/intake/a' }, undefined] as const;
    let i = 0;
    const readFile = vi.fn(async () => new TextEncoder().encode('Datum'));
    const releaseFile = vi.fn(async () => undefined);
    setPlatform({
      ...createWebPlatform(),
      share: {
        supported: true,
        takePending: async () => undefined,
        takePendingFile: async () => files[i++],
        readFile,
        releaseFile,
      },
    });
    render(
      <MemoryRouter initialEntries={['/todos']}>
        <Probe />
      </MemoryRouter>,
    );
    await waitFor(() =>
      expect(screen.getByTestId('where').textContent).toBe('/finance?tab=transactions'),
    );
    const [held] = takeSharedBankFiles();
    expect(held?.name).toBe('umsaetze.csv');
    expect(readFile).not.toHaveBeenCalled();
    expect(new TextDecoder().decode(await held!.read())).toBe('Datum');
    held!.release();
    expect(releaseFile).toHaveBeenCalledWith('/files/intake/a');
  });

  it('waits for a copy that is still running, and a refused file has nothing to read', async () => {
    const answers = ['waiting', { name: 'auszug.pdf', size: 3 }, undefined] as const;
    let i = 0;
    const wait = vi.fn(async () => undefined);
    const share = {
      supported: true,
      takePending: async () => undefined,
      takePendingFile: async () => answers[i++],
      readFile: vi.fn(async () => new Uint8Array()),
    };
    expect(await takeSharedFiles(share, wait)).toBe(true);
    expect(wait).toHaveBeenCalledTimes(1);
    const [refused] = takeSharedBankFiles();
    await expect(refused!.read()).rejects.toThrow();
    expect(share.readFile).not.toHaveBeenCalled();
  });
});

describe('widgetRoute', () => {
  it('opens the planner’s day and the weather page while the module is on', () => {
    const on = { planner: true, weather: true };
    expect(widgetRoute('planner', on, '2026-12-21')).toBe('/planner?day=2026-12-21');
    expect(widgetRoute('weather', on, '2026-12-21')).toBe('/weather');
    const more = { calendar: true, mail: true, chat: true };
    expect(widgetRoute('calendar', more, '2026-12-21')).toBe('/calendar');
    expect(widgetRoute('mail', more, '2026-12-21')).toBe('/mail');
    expect(widgetRoute('chat', more, '2026-12-21')).toBe('/chat?new=1');
  });

  it('opens the start page while the module is off or the states are unknown', () => {
    expect(widgetRoute('planner', { planner: false }, '2026-12-21')).toBe('/');
    expect(widgetRoute('weather', undefined, '2026-12-21')).toBe('/');
  });
});

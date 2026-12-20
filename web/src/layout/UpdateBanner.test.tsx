// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { setPlatform, type PlatformService } from '@/core/platform';
import { createWebPlatform } from '@/core/platform/web';
import { useUpdateStore } from '@/core/update/controller';
import type { UpdateInfo } from '@/core/update/types';
import { t } from '@/strings';
import { UpdateBanner } from './UpdateBanner';

const info: UpdateInfo = {
  version: '1.2.0-beta.1',
  prerelease: true,
  notes:
    '## 1.2.0-beta.1 (2026-10-01)\n\n### Features\n\n- **ai:** add Groq\n- <img src=x onerror=alert(1)>',
};

afterEach(() => {
  useUpdateStore.getState().set({ phase: 'idle' });
  setPlatform(undefined);
});

function fakeNative(install = vi.fn(async () => 'restarting' as const)): PlatformService {
  const platform: PlatformService = {
    ...createWebPlatform(),
    app: { version: async () => '1.0.0', openUrl: async () => undefined },
    files: { write: async () => undefined, list: async () => [], remove: async () => undefined },
    updater: { supported: true, check: async () => undefined, install },
  };
  setPlatform(platform);
  return platform;
}

function LocationProbe() {
  const l = useLocation();
  return <p data-testid="probe">{l.pathname + l.hash}</p>;
}

describe('UpdateBanner', () => {
  it('shows nothing without an update', () => {
    const { container } = render(<UpdateBanner />);
    expect(container).toBeEmptyDOMElement();
  });

  it('offers the update with a plain-text changelog preview (no HTML is rendered)', async () => {
    useUpdateStore.getState().set({ phase: 'available', info });
    const { container } = render(<UpdateBanner />);
    expect(screen.getByText(/Update verfügbar \(v1\.2\.0-beta\.1\)/)).toBeInTheDocument();
    expect(screen.getByText(t.update.beta)).toBeInTheDocument();
    expect(screen.getByText('add Groq', { exact: false })).toBeInTheDocument();
    expect(screen.getByText('ai:')).toBeInTheDocument();
    expect(screen.getByText('<img src=x onerror=alert(1)>')).toBeInTheDocument(); // as text
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByRole('button', { name: t.update.updateNow })).toBeEnabled();
  });

  it('shows only what came after the installed build, by calendar week, in the app language', async () => {
    const platform = fakeNative();
    platform.app.version = async () => '1.0.0-dev.685+abc1234';
    const notes = [
      '## Build 686',
      '### Neu',
      '- **Kalender:** Feiertage in der Jahresansicht.',
      '',
      '## Build 685',
      '### Neu',
      '- **Todos:** Tags werden gespeichert.',
      '',
      '## Build 684',
      '### Neu',
      '- **App:** Neuer Import.',
      '',
      '---',
      '',
      '## Build 686',
      '### Added',
      '- **Calendar:** Holidays.',
    ].join('\n');
    useUpdateStore.getState().set({
      phase: 'available',
      info: { ...info, version: '1.0.0-dev.686', notes, publishedAt: '2026-12-15T10:00:00Z' },
    });
    render(<UpdateBanner />);
    // The installed build is read asynchronously; once known, it and older builds disappear.
    await vi.waitFor(() => expect(screen.queryByText(/Tags werden/)).toBeNull());
    expect(screen.queryByText(/Neuer Import/)).toBeNull();
    expect(
      screen.getByText('Feiertage in der Jahresansicht.', { exact: false }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Holidays/)).toBeNull(); // the German block in a German app
    // Build notes carry no date: they count for the day the update was published.
    expect(screen.getByTestId('week-2026-W51')).toHaveTextContent(/^KW 51 · /);
  });

  describe('week view', () => {
    const notes = [
      '## Build 690',
      '### Behoben',
      '- **App:** Kleiner Fehler A.',
      '- **App:** Kleiner Fehler B.',
      '- **App:** Kleiner Fehler C.',
      '',
      '## Build 689',
      '### Neu',
      '- **Kalender:** Feiertage.',
      '- **Notizen:** Vorlagen.',
      '- **App:** Teilen.',
      '',
      '## Build 688',
      '### Highlights',
      '- **App:** Neuer Import.',
      '',
      '## Build 687',
      '',
      '## Build 686',
      '### Neu',
      '- **App:** Installierter Stand.',
    ].join('\n');
    const offer = () => {
      const platform = fakeNative();
      platform.app.version = async () => '1.0.0-dev.686+abc1234';
      useUpdateStore.getState().set({
        phase: 'available',
        info: { ...info, version: '1.0.0-dev.690', notes, publishedAt: '2026-12-15' },
      });
    };

    it('shows at most 3 relevant changes per week, the rest on request, minor ones as one closed line', async () => {
      offer();
      render(<UpdateBanner />);
      // The installed build is read asynchronously; once known, its note leaves the count.
      const more = await screen.findByRole('button', { name: t.about.changes.more(1) });
      const rows = within(screen.getByTestId('summary-top')).getAllByRole('listitem');
      expect(rows).toHaveLength(3);
      expect(rows[0]).toHaveTextContent('Neuer Import.'); // the highlight first
      const minor = screen.getByTestId('week-minor');
      expect(minor).toHaveTextContent(t.about.changes.minor(3));
      expect(minor).not.toHaveAttribute('open');
      await userEvent.setup().click(more);
      expect(screen.queryByText(/Installierter Stand/)).toBeNull();
      expect(within(screen.getByTestId('summary-top')).getAllByRole('listitem')).toHaveLength(4);
    });

    it('"See all changes" is a framed button outside the scroll area, so it is always in sight and looks clickable', () => {
      offer();
      render(
        <MemoryRouter>
          <UpdateBanner />
        </MemoryRouter>,
      );
      const button = screen.getByTestId('update-see-all');
      expect(button).toHaveAttribute('data-variant', 'secondary');
      expect(button.closest('[class*="scroll"]')).toBeNull();
    });

    it('leads to all changes in Settings → Updates', async () => {
      offer();
      render(
        <MemoryRouter>
          <Routes>
            <Route path="/" element={<UpdateBanner />} />
            <Route path="/settings/updates" element={<LocationProbe />} />
          </Routes>
        </MemoryRouter>,
      );
      await userEvent.setup().click(screen.getByTestId('update-see-all'));
      // The hash makes the page open the patch notes; without it the person lands on a closed toggle.
      expect(screen.getByTestId('probe')).toHaveTextContent('/settings/updates#changelog-history');
    });
  });

  it('"Später" hides the offer without installing anything', async () => {
    const install = vi.fn(async () => 'restarting' as const);
    fakeNative(install);
    useUpdateStore.getState().set({ phase: 'available', info });
    render(<UpdateBanner />);
    await userEvent.setup().click(screen.getByRole('button', { name: t.update.later }));
    await vi.waitFor(() => expect(useUpdateStore.getState().state.phase).toBe('idle'));
    expect(install).not.toHaveBeenCalled();
  });

  it('shows the progress while installing and disables the buttons', () => {
    useUpdateStore.getState().set({
      phase: 'installing',
      info,
      step: 'download',
      progress: { downloaded: 50, total: 200 },
    });
    render(<UpdateBanner />);
    expect(screen.getByRole('status')).toHaveTextContent('25 %');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '25');
    expect(screen.getByRole('button', { name: t.update.updateNow })).toBeDisabled();
    expect(screen.getByRole('button', { name: t.update.later })).toBeDisabled();
  });

  it('explains the Android install permission and errors, and allows a retry', () => {
    useUpdateStore.getState().set({ phase: 'needs-permission', info });
    const { unmount } = render(<UpdateBanner />);
    expect(screen.getByRole('alert')).toHaveTextContent('Erlaubnis');
    unmount();

    useUpdateStore.getState().set({ phase: 'error', code: 'backup-failed', info });
    render(<UpdateBanner />);
    expect(screen.getByRole('alert')).toHaveTextContent('Sicherungskopie');
    expect(screen.getByRole('button', { name: t.update.retry })).toBeEnabled();
  });
});

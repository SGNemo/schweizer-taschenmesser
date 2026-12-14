// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AboutInfo } from '@/core/about/info';
import { tAbout } from '@/strings.about';
import { AboutSection } from './AboutSections';

const mocks = vi.hoisted(() => ({
  known: undefined as unknown,
  resolve: undefined as undefined | ((info: unknown) => void),
}));
vi.mock('@/core/about/info', async (orig) => {
  const real = (await orig()) as Record<string, unknown>;
  return {
    ...real,
    aboutInfoNow: () => ({
      version: '9.8.7',
      commit: '',
      buildDate: '',
      channel: 'stable' as const,
      platform: 'web' as const,
    }),
    knownAboutInfo: () => mocks.known,
    warmAboutInfo: () =>
      new Promise((resolve) => {
        mocks.resolve = resolve;
      }),
  };
});

const full: AboutInfo = {
  version: '9.8.7',
  commit: '',
  buildDate: '',
  channel: 'stable',
  platform: 'web',
  installKind: 'pwa',
};
// No Suspense boundary and no <Route>: the section must never suspend, or React would throw here.
const draw = () =>
  render(
    <MemoryRouter>
      <AboutSection />
    </MemoryRouter>,
  );

beforeEach(() => {
  mocks.known = undefined;
  mocks.resolve = undefined;
});
afterEach(() => vi.clearAllMocks());

describe('AboutSection', () => {
  it('shows the version at once, without waiting for the platform', () => {
    draw();
    expect(screen.getByTestId('about-version')).toHaveTextContent('9.8.7');
    expect(screen.getByText(tAbout.platforms.web)).toBeInTheDocument();
    expect(screen.getByText(tAbout.channelStable)).toBeInTheDocument();
  });

  it('the install row shows "…" until the info is known, then the kind', async () => {
    draw();
    expect(screen.getByTestId('about-install')).toHaveTextContent('…');
    await act(async () => mocks.resolve!(full));
    expect(screen.getByTestId('about-install')).toHaveTextContent(tAbout.installKinds.pwa);
    expect(screen.getByTestId('about-version')).toHaveTextContent('9.8.7');
  });

  it('with the info already known (read while the settings were open) there is no "…" at all', () => {
    mocks.known = full;
    draw();
    expect(screen.getByTestId('about-install')).toHaveTextContent(tAbout.installKinds.pwa);
    expect(mocks.resolve).toBeUndefined();
  });
});

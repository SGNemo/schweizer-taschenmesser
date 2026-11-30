// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { now, setNow } from '@/core/time/now';
import { cacheKey, writeCache } from '@/core/weather/cache';
import { chooseWeatherPlace, getWeatherSettings } from '@/core/weather/settings';
import { useUiStore } from '@/stores/ui';
import CockpitWeather from './CockpitWeather';

beforeEach(async () => {
  await db.table('_settings').clear();
  localStorage.clear();
  delete document.documentElement.dataset.pictures;
  delete document.documentElement.dataset.color;
  setNow(() => new Date(2026, 8, 29, 10, 0).getTime());
  vi.stubGlobal('fetch', vi.fn());
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  setNow();
  delete document.documentElement.dataset.pictures;
  delete document.documentElement.dataset.color;
});

async function withForecast() {
  await chooseWeatherPlace('Bern, Schweiz', 46.9, 7.4);
  const s = await getWeatherSettings();
  writeCache({
    key: cacheKey(s.lat, s.lon),
    at: now(),
    forecast: { temp: 14, group: 'partly', code: 2, time: '2026-09-29T10:00' },
  });
}
const show = () =>
  render(
    <MemoryRouter>
      <CockpitWeather />
    </MemoryRouter>,
  );

/** The weather tile of the cockpit's large display (maintainer report 2026-11-29). */
describe('cockpit weather tile', () => {
  it('stands on the weather scene, its text in the tile anatomy and measured by the scene', async () => {
    await withForecast();
    show();
    const tile = await screen.findByTestId('cockpit-weather');
    expect(tile).toHaveAttribute('data-variant', 'scene');
    expect(tile.getAttribute('data-ink')).toMatch(/^(light|dark)$/);
    expect(tile.querySelector('[data-testid="sky"]')).not.toBeNull();
    const text = tile.querySelector('[data-scene-text]');
    expect(text).toHaveTextContent('Bern');
    expect(screen.getByRole('link', { name: '14°' })).toHaveAttribute('href', '/weather');
  });

  it('"Bilder: Aufgeräumt" keeps the large display as it was: no tile', async () => {
    useUiStore.setState({ pictures: 'tidy' });
    await withForecast();
    show();
    // the same forecast without "Aufgeräumt" draws the tile (so the absence below is the setting, not the data)
    await new Promise((r) => setTimeout(r, 150));
    expect(screen.queryByTestId('cockpit-weather')).toBeNull();
    useUiStore.setState({ pictures: 'playful' });
    expect(await screen.findByTestId('cockpit-weather')).toBeInTheDocument();
  });

  it('"Ruhig" colours: the plain tile with the porthole, no scene behind the text', async () => {
    document.documentElement.dataset.color = 'calm';
    await withForecast();
    show();
    const tile = await screen.findByTestId('cockpit-weather');
    expect(tile).toHaveAttribute('data-variant', 'porthole');
    expect(tile.querySelector('[data-testid="sky"]')).toBeNull();
  });

  it('no place yet: no tile', () => {
    show();
    expect(screen.queryByTestId('cockpit-weather')).toBeNull();
  });
});

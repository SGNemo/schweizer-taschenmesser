// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { setNow } from '@/core/time/now';
import { localZone } from '@/core/time/placeSearch';
import { useUiStore } from '@/stores/ui';
import { KachelnBody, WidgetSizeContext, type WidgetSizeName } from '@/ui';
import { addPlace, listPlaces } from '../repo';
import { placeLine } from '../view';
import ClockWidget from '../widgets/ClockWidget';

const view = (size: WidgetSizeName = 'm') =>
  render(
    <MemoryRouter>
      <WidgetSizeContext.Provider value={size}>
        <ClockWidget />
      </WidgetSizeContext.Provider>
    </MemoryRouter>,
  );

describe('clock widget', () => {
  beforeEach(async () => {
    await db.table('clock_place').clear();
    setNow(() => Date.parse('2026-01-15T21:30:00Z'));
  });
  afterEach(() => {
    setNow();
    delete document.documentElement.dataset.pictures;
    useUiStore.getState().setPictureShown('clock', true);
  });

  it('shows an empty state with an action when there is no place', async () => {
    view();
    expect(await screen.findByRole('link', { name: /Ort eintragen/ })).toHaveAttribute(
      'href',
      '/clock?new=1',
    );
  });

  it('shows the time, the name and day or night in words with the offset', async () => {
    await addPlace('Büro Tokio', 'Asia/Tokyo');
    view();
    expect(await screen.findByText('Büro Tokio')).toBeInTheDocument();
    // The context line never relies on colour: the day part (four words) and the offset as text.
    expect(screen.getByText(/^(Nacht|Früh|Tag|Abend) · /)).toBeInTheDocument();
  });

  it('shows two places at size s, four at m', async () => {
    for (const [i, zone] of [
      'Asia/Tokyo',
      'UTC',
      'Europe/Lisbon',
      'Asia/Dubai',
      'Asia/Seoul',
    ].entries())
      await addPlace(`Ort ${i + 1}`, zone);
    const { unmount } = view('s');
    expect(await screen.findByText('Ort 2')).toBeInTheDocument();
    expect(screen.queryByText('Ort 3')).toBeNull();
    unmount();
    view('m');
    expect(await screen.findByText('Ort 4')).toBeInTheDocument();
    expect(screen.queryByText('Ort 5')).toBeNull();
  });

  it('draws each place as a sky tile, the word of its band beside the sky (living scenes, package 5)', async () => {
    // 21:30 UTC: 06:30 in Tokyo (morning), 16:30 in New York (day), 03:00 in Kolkata (night)
    await addPlace('Büro Tokio', 'Asia/Tokyo');
    await addPlace('Tante Ines', 'America/New_York');
    await addPlace('Kalkutta', 'Asia/Kolkata');
    view();
    expect(await screen.findByText('Büro Tokio')).toBeInTheDocument();
    expect(screen.getAllByTestId('sky-tile')).toHaveLength(3);
    const bands = Array.from(document.querySelectorAll('li[data-band]')).map((li) => [
      li.getAttribute('data-band'),
      li.textContent,
    ]);
    expect(bands).toEqual([
      ['morning', expect.stringContaining('Früh · ')],
      ['day', expect.stringContaining('Tag · ')],
      ['night', expect.stringContaining('Nacht · ')],
    ]);
    // the tile stays one link to the page
    expect(screen.getAllByRole('link').map((a) => a.getAttribute('href'))).toEqual([
      '/clock',
      '/clock',
      '/clock',
    ]);
  });

  for (const [name, off] of [
    ['"Bilder: Aufgeräumt"', () => (document.documentElement.dataset.pictures = 'tidy')],
    ['the clock\'s "Bild zeigen" off', () => useUiStore.getState().setPictureShown('clock', false)],
  ] as const)
    it(`${name} renders exactly today's plain tiles`, async () => {
      await addPlace('Büro Tokio', 'Asia/Tokyo');
      await addPlace('Tante Ines', 'America/New_York');
      off();
      const { container } = view();
      expect(await screen.findByText('Büro Tokio')).toBeInTheDocument();
      expect(screen.queryByTestId('sky-tile')).toBeNull();
      // the widget before package 5: the catalogue's tiles with the same data
      const places = await listPlaces();
      const at = Date.parse('2026-01-15T21:30:00Z');
      const before = render(
        <MemoryRouter>
          <WidgetSizeContext.Provider value="m">
            <KachelnBody
              tiles={places.map((p) => {
                const line = placeLine(at, p.zone, localZone());
                return {
                  key: p.id,
                  value: line.shown,
                  label: p.label,
                  state: `${line.dayPart} · ${line.context}`,
                  to: '/clock',
                  quiet: line.night,
                };
              })}
            />
          </WidgetSizeContext.Provider>
        </MemoryRouter>,
      );
      expect(container.querySelector('ul')!.outerHTML).toBe(
        before.container.querySelector('ul')!.outerHTML,
      );
    });

  it('"Aufgeräumt" quiets the night places, never the others (QA round 7)', async () => {
    // 21:30 UTC: 06:30 in Tokyo (morning), 03:00 in Kolkata (night)
    await addPlace('Büro Tokio', 'Asia/Tokyo');
    await addPlace('Kalkutta', 'Asia/Kolkata');
    document.documentElement.dataset.pictures = 'tidy';
    view();
    expect(await screen.findByText('Kalkutta')).toBeInTheDocument();
    const quiet = (name: string) =>
      screen.getByText(name).closest('li')!.hasAttribute('data-quiet');
    expect(quiet('Kalkutta')).toBe(true);
    expect(quiet('Büro Tokio')).toBe(false);
    // the words still say it: colour is never the only cue
    expect(screen.getByText('Kalkutta').closest('li')!.textContent).toContain('Nacht');
  });
});

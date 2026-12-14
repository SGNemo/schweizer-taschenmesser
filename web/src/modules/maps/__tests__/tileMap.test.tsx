// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Icon } from '@/ui';
import { TileMap, type MapMarker } from '../components/TileMap';
import { fromScreen, toScreen, type View } from '../logic';

afterEach(cleanup);

const VIEW: View = { lat: 49.5981, lon: 11.0044, zoom: 15 };
const LABELS = {
  map: 'Karte',
  zoomIn: 'Vergrößern',
  zoomOut: 'Verkleinern',
  blocked: 'blockiert',
  failed: 'fehlgeschlagen',
};
// jsdom has no layout: getBoundingClientRect is 0, so the map keeps its default size.
const W = 640;
const H = 420;

const draw = (props: Partial<Parameters<typeof TileMap>[0]> = {}) => {
  const onView = vi.fn();
  render(
    <TileMap
      view={VIEW}
      onView={onView}
      template="https://tile.test/{z}/{x}/{y}.png"
      markers={[]}
      labels={LABELS}
      attribution={null}
      resolve={async () => ({})}
      {...props}
    />,
  );
  return onView;
};

describe('TileMap free part (S14)', () => {
  it('zooms about the middle of the free part, so the point there stays put', () => {
    const onView = draw({ free: { top: 64, bottom: 300 } });
    fireEvent.click(screen.getByRole('button', { name: 'Vergrößern' }));
    expect(onView).toHaveBeenCalledTimes(1);
    const next = onView.mock.calls[0]![0] as View;
    expect(next.zoom).toBe(16);
    const y = (64 + H - 300) / 2;
    const before = fromScreen(VIEW, W / 2, y, W, H);
    const after = fromScreen(next, W / 2, y, W, H);
    expect(after.lat).toBeCloseTo(before.lat, 6);
    expect(after.lon).toBeCloseTo(before.lon, 6);
    const p = toScreen(next, before.lat, before.lon, W, H);
    expect(p.x).toBeCloseTo(W / 2, 3);
    expect(p.y).toBeCloseTo(y, 3);
  });

  it('without `free` the inset decides (default: the middle of the map)', () => {
    const onView = draw();
    fireEvent.click(screen.getByRole('button', { name: 'Vergrößern' }));
    const next = onView.mock.calls[0]![0] as View;
    const before = fromScreen(VIEW, W / 2, H / 2, W, H);
    const p = toScreen(next, before.lat, before.lon, W, H);
    expect(p.y).toBeCloseTo(H / 2, 3);
  });
});

describe('TileMap pins', () => {
  const marker = (extra: Partial<MapMarker> = {}): MapMarker => ({
    id: 'p1',
    lat: VIEW.lat,
    lon: VIEW.lon,
    label: 'Wohnung',
    kind: 'place',
    ...extra,
  });

  it('the chosen pin is marked current and carries its name', () => {
    draw({ markers: [marker()], chosen: 'p1' });
    expect(screen.getByTestId('map-marker')).toHaveAttribute('aria-current', 'true');
    expect(screen.getByTestId('map-pin-label')).toHaveTextContent('Wohnung');
  });

  it('a pin that is not chosen has neither mark nor name', () => {
    draw({ markers: [marker()] });
    expect(screen.getByTestId('map-marker')).not.toHaveAttribute('aria-current');
    expect(screen.queryByTestId('map-pin-label')).toBeNull();
  });

  it('the picked mark carries its label when it has one', () => {
    draw({ selected: { lat: VIEW.lat, lon: VIEW.lon, label: 'Schlossplatz' } });
    expect(screen.getByTestId('map-pin-label')).toHaveTextContent('Schlossplatz');
  });

  it('a marker with icon and hue wears the category icon and hue', () => {
    draw({ markers: [marker({ icon: 'home', hue: 'red' })] });
    const pin = screen.getByTestId('map-marker');
    const expected = render(<Icon name="home" size={16} />).container.innerHTML;
    expect(pin.innerHTML).toContain(expected);
    expect(pin.style.getPropertyValue('--pin-hue')).toBe('red');
  });

  it('a marker without icon wears the plain pin', () => {
    draw({ markers: [marker()] });
    const expected = render(<Icon name="mapPin" size={16} />).container.innerHTML;
    expect(screen.getByTestId('map-marker').innerHTML).toContain(expected);
  });
});

describe('TileMap failed tiles', () => {
  it('drops the „failed“ note and asks the failed tiles again once the device is back online', async () => {
    let online = false;
    const asked: string[] = [];
    const resolve = vi.fn(async (z: number, x: number, y: number) => {
      asked.push(`${z}/${x}/${y}`);
      return online ? { src: `blob:${z}/${x}/${y}` } : { error: 'failed' as const };
    });
    draw({ resolve });
    expect(await screen.findByRole('status')).toHaveTextContent('fehlgeschlagen');
    const first = asked.length;
    expect(first).toBeGreaterThan(0);

    online = true;
    act(() => void window.dispatchEvent(new Event('online')));
    await waitFor(() => expect(screen.queryByText('fehlgeschlagen')).toBeNull());
    await waitFor(() => expect(asked.length).toBe(first * 2)); // every failed tile once more

    // A tile that has its image does not ask again on the next „online“.
    act(() => void window.dispatchEvent(new Event('online')));
    await new Promise((r) => setTimeout(r, 20));
    expect(asked.length).toBe(first * 2);
  });

  it('drops the „failed“ note when a later tile loads', async () => {
    let calls = 0;
    const resolve = async () =>
      calls++ === 0 ? { error: 'failed' as const } : { src: 'blob:tile' };
    draw({ resolve });
    await waitFor(() => expect(calls).toBeGreaterThan(1));
    await waitFor(() => expect(screen.queryByText('fehlgeschlagen')).toBeNull());
  });
});

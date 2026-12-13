// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { setNow } from '@/core/time/now';
import { t } from '@/strings';
import { placeRepo } from '../repo';
import PlacesWidget from '../widgets/PlacesWidget';

function Where() {
  const l = useLocation();
  return <p data-testid="where">{l.pathname + l.search}</p>;
}
const draw = () =>
  render(
    <MemoryRouter>
      <PlacesWidget />
      <Where />
    </MemoryRouter>,
  );

let clock = 0;
beforeEach(async () => {
  clock = new Date(2026, 10, 3, 9, 0).getTime();
  // A strictly later stamp for every write: "newest first" is deterministic.
  setNow(() => (clock += 1000));
  await db.table('maps_place').clear();
  await db.table('maps_route').clear();
  vi.stubGlobal('fetch', vi.fn());
});
afterEach(() => {
  cleanup();
  setNow();
  vi.unstubAllGlobals();
});

const place = (name: string, pinned = false) =>
  placeRepo.create({ name, lat: 49.6, lon: 11, category: 'other', pinned });

describe('maps widget tiles', () => {
  it('reads its texts from the string table at render time', async () => {
    draw();
    expect(await screen.findByText(t.maps.widget.empty)).toBeVisible();
    expect(screen.getByRole('link', { name: t.maps.widget.addPlace })).toBeVisible();
  });

  it('a place tile is a button named by the place and opens it on the map', async () => {
    const home = await place('Zuhause');
    draw();
    await userEvent.click(await screen.findByRole('button', { name: 'Zuhause' }));
    expect(screen.getByTestId('where')).toHaveTextContent(`/maps?open=${home.id}`);
  });

  it('shows the newest places first and only as many tiles as the widget size has room for (six by default)', async () => {
    for (let i = 1; i <= 11; i++) await place(`Ort ${String(i).padStart(2, '0')}`);
    draw();
    await screen.findByRole('button', { name: 'Ort 11' });
    const names = screen.getAllByRole('button').map((b) => b.textContent);
    expect(names).toHaveLength(6);
    expect(names[0]).toBe('Ort 11');
    expect(names[5]).toBe('Ort 06');
  });

  it('a pinned place stays in front of newer ones', async () => {
    await place('Fest', true);
    await place('Neu');
    draw();
    await screen.findByRole('button', { name: 'Fest' });
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Fest', 'Neu']);
  });

  it('leaves deleted places out and never asks the network', async () => {
    const gone = await place('Weg');
    await place('Da');
    await placeRepo.remove(gone.id);
    draw();
    expect(await screen.findByRole('button', { name: 'Da' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Weg' })).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
});

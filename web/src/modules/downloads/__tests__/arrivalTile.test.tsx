// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { describe, expect, it } from 'vitest';
import type { Arrival, ArrivalsSource } from '@/core/modules/types';
import { ArrivalTile } from '../routes/ArrivalTile';

const source: ArrivalsSource = {
  list: async () => [],
  subscribe: () => () => undefined,
  open: async () => undefined,
  reveal: async () => undefined,
  page: '/exchange',
};

const item = (over: Partial<Arrival>): Arrival => ({
  key: 't1',
  name: 'Urlaub.jpg',
  mime: 'image/jpeg',
  size: 1000,
  done: 0,
  at: 1,
  from: 'Pixel 7',
  state: 'run',
  asks: false,
  canOpen: false,
  canFile: false,
  ...over,
});

const view = (arrival: Arrival, src: ArrivalsSource = source) =>
  render(
    <MemoryRouter initialEntries={['/downloads']}>
      <Routes>
        <Route
          path="/downloads"
          element={
            <ul>
              <ArrivalTile
                group={{ moduleId: 'exchange', items: [arrival], source: src }}
                item={arrival}
                current={false}
                onOpen={() => undefined}
              />
            </ul>
          }
        />
        <Route path="/exchange" element={<p>exchange page</p>} />
      </Routes>
    </MemoryRouter>,
  );

describe('ArrivalTile', () => {
  it('a file that did not arrive leads visibly to the source page', () => {
    view(item({ state: 'problem' }));
    fireEvent.click(screen.getByRole('button', { name: 'Im Austausch ansehen: Urlaub.jpg' }));
    expect(screen.getByText('exchange page')).toBeTruthy();
  });

  it('a running file has no such button on the tile', () => {
    view(item({ state: 'run' }));
    expect(screen.queryByRole('button', { name: 'Im Austausch ansehen: Urlaub.jpg' })).toBeNull();
  });

  describe('Zu Unterlagen …', () => {
    const withRead: ArrivalsSource = { ...source, read: async () => new Blob(['x']) };
    const openMenu = () => fireEvent.click(screen.getByRole('button', { name: /Mehr/ }));

    it('is in the ⋯ menu when the file may go and the source can read it', () => {
      view(item({ state: 'done', canFile: true }), withRead);
      openMenu();
      expect(screen.getByText('Zu Unterlagen …')).toBeTruthy();
    });

    it('is not offered when canFile is false', () => {
      view(item({ state: 'done', canFile: false }), withRead);
      openMenu();
      expect(screen.queryByText('Zu Unterlagen …')).toBeNull();
    });

    it('is not offered when the source cannot read', () => {
      view(item({ state: 'done', canFile: true }));
      openMenu();
      expect(screen.queryByText('Zu Unterlagen …')).toBeNull();
    });
  });
});

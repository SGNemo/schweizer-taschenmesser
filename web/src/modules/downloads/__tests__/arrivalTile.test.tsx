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
  ...over,
});

const view = (arrival: Arrival) =>
  render(
    <MemoryRouter initialEntries={['/downloads']}>
      <Routes>
        <Route
          path="/downloads"
          element={
            <ul>
              <ArrivalTile
                group={{ moduleId: 'exchange', items: [arrival], source }}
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
});

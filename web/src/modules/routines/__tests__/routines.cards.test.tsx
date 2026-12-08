// @vitest-environment jsdom
/**
 * R1 (CONCEPT ui-ideas-2026-12): routines as step cards. „Dran“ is grouped by time of day, a card says whose turn it is
 * on its plate and how far the turn got in step dots; „Alle nach Raum“ starts with room tiles that filter the cards.
 */
import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { setNow } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { routineRepo } from '../repo';
import RoutinesPage, { groupByDaypart, roomIcon } from '../routes/RoutinesPage';

describe('pure parts', () => {
  it('groups by time of day in the order of the day, any time last, empty slots left out', () => {
    const groups = groupByDaypart([
      { name: 'a' },
      { name: 'b', daypart: 'evening' as const },
      { name: 'c', daypart: 'morning' as const },
      { name: 'd', daypart: 'evening' as const },
    ]);
    expect(groups.map((g) => [g.slot, g.items.map((i) => i.name)])).toEqual([
      ['morning', ['c']],
      ['evening', ['b', 'd']],
      ['any', ['a']],
    ]);
  });

  it('picks a room picture by common words, a pin for anything else, a grid for no room', () => {
    expect(roomIcon('Bad')).toBe('droplets');
    expect(roomIcon('Küche')).toBe('flame');
    expect(roomIcon('Kitchen')).toBe('flame');
    expect(roomIcon('Schlafzimmer')).toBe('moon');
    expect(roomIcon('Dachterrasse')).toBe('sun');
    expect(roomIcon('Werkstatt')).toBe('mapPin');
    expect(roomIcon('')).toBe('grid');
  });
});

const base = {
  repeat: { freq: 'daily' as const, interval: 1 },
  startDate: '2026-11-16',
  dueDate: '2026-11-16',
  people: [] as string[],
  turn: 0,
};

beforeEach(async () => {
  setNow(() => new Date(2026, 10, 16, 10, 0).getTime());
  useUiStore.setState({ pictures: 'playful' });
  await db.table('routines_routine').clear();
  await routineRepo.create({
    ...base,
    name: 'Abendroutine',
    daypart: 'evening',
    steps: [
      { id: 's1', text: 'Zähne putzen' },
      { id: 's2', text: 'Handy laden' },
    ],
    progress: { day: '2026-11-16', done: ['s1'] },
  });
  await routineRepo.create({ ...base, name: 'Morgenroutine', daypart: 'morning' });
  await routineRepo.create({
    ...base,
    name: 'Müll rausbringen',
    room: 'Küche',
    people: ['Mia Berg', 'Ben'],
  });
  await routineRepo.create({
    ...base,
    name: 'Bad putzen',
    room: 'Bad',
    dueDate: '2026-11-18',
  });
});
afterEach(() => setNow());

const page = () =>
  render(
    <MemoryRouter>
      <RoutinesPage />
    </MemoryRouter>,
  );

it('„Dran“ groups the cards morning · evening · any time; the plate names whose turn it is; dots show the turn', async () => {
  page();
  const lists = await screen.findAllByRole('list', {}, { timeout: 5000 });
  const named = lists.map((l) => l.getAttribute('aria-label')).filter(Boolean);
  expect(named).toEqual(['Morgens', 'Abends', 'Jederzeit']);
  expect(screen.getByRole('img', { name: 'an der Reihe: Mia Berg' })).toHaveTextContent('MB');
  expect(screen.getByRole('img', { name: '1 von 2 Schritten erledigt' })).toBeInTheDocument();
  const evening = screen.getByRole('list', { name: 'Abends' });
  // A started turn goes on with „Weiter“; the button is named by the routine.
  expect(within(evening).getByRole('button', { name: 'Los: Abendroutine' })).toHaveTextContent(
    'Weiter',
  );
  // „Bad putzen“ waits until Wednesday: not on „Dran“.
  expect(screen.queryByText('Bad putzen')).toBeNull();
});

it('„Alle nach Raum“: room tiles with the next chore; a press shows only that room', async () => {
  page();
  fireEvent.click(await screen.findByRole('button', { name: 'Alle nach Raum' }));
  const tiles = await screen.findAllByTestId('routine-room');
  expect(tiles.map((t) => t.textContent)).toEqual([
    expect.stringContaining('Bad1 RoutineAls Nächstes: Bad putzen, Mi., 18. Nov.'),
    expect.stringContaining('Küche1 RoutineJetzt dran: Müll rausbringen'),
    expect.stringContaining('Ohne Raum2 Routinen'),
  ]);
  expect(screen.getAllByTestId('routine-card')).toHaveLength(4);
  fireEvent.click(tiles[1]!);
  expect(tiles[1]).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getAllByTestId('routine-card')).toHaveLength(1);
  fireEvent.click(tiles[1]!);
  expect(screen.getAllByTestId('routine-card')).toHaveLength(4);
});

it('"Bilder: Aufgeräumt": the dots fall back to their sentence as text', async () => {
  useUiStore.setState({ pictures: 'tidy' });
  page();
  expect(
    await screen.findByText('1 von 2 Schritten erledigt', {}, { timeout: 5000 }),
  ).toBeVisible();
  expect(screen.queryByRole('img', { name: '1 von 2 Schritten erledigt' })).toBeNull();
});

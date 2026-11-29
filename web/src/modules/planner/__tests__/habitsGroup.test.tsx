// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { createCollectionRepo } from '@/core/db/repo';
import { getManifest } from '@/core/modules/registry';
import { setNow } from '@/core/time/now';
import { resetUndoJournal, undoDepth, undoLast } from '@/core/undo';
import { rememberRoom, ROUTINES_FOLD_KEY } from '../room';
import PlannerPage from '../routes/PlannerPage';
import { setManifestsForTests } from '../services';

// Planner day room 2b: habit turns in the routines group. Monday 2026-11-09, invented data.
const TODAY = '2026-11-09';
const goalRepo = createCollectionRepo(getManifest('habits')!, 'goal');
const entryRepo = createCollectionRepo(getManifest('habits')!, 'entry');
const ids: Record<string, string> = {};
const draw = (day = TODAY) =>
  render(
    <MemoryRouter initialEntries={[`/planner?day=${day}`]}>
      <PlannerPage />
    </MemoryRouter>,
  );
const settle = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 80));
  });

beforeEach(async () => {
  setNow(() => new Date(2026, 10, 9, 10, 0).getTime());
  rememberRoom(TODAY, '');
  resetUndoJournal();
  for (const t of db.tables) await t.clear();
  for (const id of ['habits'])
    await db.table('_modules').put({
      id,
      enabled: true,
      dataPolicy: null,
      createdAt: 1,
      updatedAt: 1,
      deviceId: 't',
      deletedAt: null,
      _f: {},
    });
  setManifestsForTests(async () => [getManifest('habits')!]);
  const base = { kind: 'yesno', target: 1, weeklyTimes: 3, order: 0, planner: true };
  ids.Lesen = (await goalRepo.create({ ...base, name: 'Lesen', period: 'day', minutes: 15 })).id;
  ids.Laufen = (await goalRepo.create({ ...base, name: 'Laufen', period: 'week' })).id;
  await db.table('_meta').put({ key: ROUTINES_FOLD_KEY, value: TODAY });
});
afterEach(() => {
  setNow();
  setManifestsForTests(undefined);
});

describe('habits in the routines group', () => {
  it('the kept-free minutes stand on the member, not as a second row; weekly under „Diese Woche“', async () => {
    draw();
    const group = await screen.findByTestId('room-routines');
    const lesen = (await within(group).findByText('Lesen')).closest('[data-row-key]')!;
    expect(lesen).toHaveTextContent('15 Min');
    expect(screen.queryByTestId('room-fixed')).toBeNull();
    expect(within(group).getByText('Diese Woche')).toBeInTheDocument();
    expect(within(group).getByText('0 von 3')).toBeInTheDocument();
    // A habit without minutes shows none (never the default guess).
    const laufen = within(group).getByText('Laufen').closest('[data-row-key]')!;
    expect(laufen).not.toHaveTextContent(/Min/);
  });

  it('a member offers no move and no round; a tick writes today’s entry and one undo takes it back', async () => {
    draw();
    const group = await screen.findByTestId('room-routines');
    await within(group).findByText('Lesen');
    fireEvent.click(within(group).getByRole('button', { name: 'Aktionen für Lesen' }));
    const menu = await screen.findByRole('menu');
    expect(within(menu).queryByRole('menuitem', { name: /Verschieben/ })).toBeNull();
    expect(within(menu).queryByRole('menuitem', { name: /Fokus|Los/ })).toBeNull();
    expect(within(menu).getByRole('menuitem', { name: 'Als Nächstes' })).toBeInTheDocument();
    fireEvent.keyDown(menu, { key: 'Escape' });
    await settle();
    fireEvent.click(within(group).getByRole('checkbox', { name: 'Erledigt: Lesen' }));
    await waitFor(async () =>
      expect((await entryRepo.get(`${ids.Lesen}:${TODAY}`))?.count).toBe(1),
    );
    await waitFor(() => expect(undoDepth()).toBe(1));
    await undoLast();
    await waitFor(async () => {
      const e = await entryRepo.get(`${ids.Lesen}:${TODAY}`);
      expect(e === undefined || e.deletedAt !== null).toBe(true);
    });
  });

  it('a later day’s member has no tick', async () => {
    await db.table('_meta').put({ key: ROUTINES_FOLD_KEY, value: '2026-11-10' });
    draw('2026-11-10');
    const group = await screen.findByTestId('room-routines');
    await within(group).findByText('Lesen');
    expect(within(group).queryByRole('checkbox')).toBeNull();
  });

  it('made „Als Nächstes“ it keeps its limits: no lock, no start, only „Öffnen“ in ⋯', async () => {
    draw();
    const group = await screen.findByTestId('room-routines');
    await within(group).findByText('Lesen');
    fireEvent.click(within(group).getByRole('button', { name: 'Aktionen für Lesen' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Als Nächstes' }));
    const next = screen.getByRole('region', { name: 'Als Nächstes' });
    await within(next).findByText('Lesen');
    expect(screen.queryByTestId('room-start')).toBeNull();
    expect(within(next).queryByRole('button', { name: /fest/i })).toBeNull();
    fireEvent.click(within(next).getByRole('button', { name: 'Aktionen für Lesen' }));
    const menu = await screen.findByRole('menu');
    const names = within(menu)
      .getAllByRole('menuitem')
      .map((m) => m.textContent);
    expect(names.some((n) => /Verschieben|Fokus|fest|Vom Tag|Später/.test(n ?? ''))).toBe(false);
  });
});

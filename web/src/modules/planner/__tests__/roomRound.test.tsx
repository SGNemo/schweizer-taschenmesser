// @vitest-environment jsdom
import { act, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { getFocusSession } from '@/core/focus/state';
import { createCollectionRepo } from '@/core/db/repo';
import { getManifest } from '@/core/modules/registry';
import { setNow } from '@/core/time/now';
import { measureKey, recordsOf } from '../measure';
import { assignmentRepo } from '../repo';
import { rememberRoom } from '../room';
import { setManifestsForTests } from '../services';
import PlannerFocusRedirect from '../routes/FocusPage';
import PlannerPage from '../routes/PlannerPage';
import { ROUND_META_KEYS, written } from './metaSpy';

// The room renders a lot; under a loaded shard the 1 s default for `findBy…` is too short (CI shard 2/3).
configure({ asyncUtilTimeout: 5000 });

// Planner day room, package 1b: the round runs at the next step of the room. Monday 2026-11-09, invented data.
const TODAY = '2026-11-09';
let clockAt = new Date(2026, 10, 9, 10, 0).getTime();
const taskRepo = createCollectionRepo(getManifest('todos')!, 'task');

function Where() {
  const l = useLocation();
  return <output data-testid="where">{`${l.pathname}${l.search}`}</output>;
}
const at = () => screen.getByTestId('where').textContent;
const draw = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Where />
      <Routes>
        <Route path="/planner" element={<PlannerPage />} />
        <Route path="/planner/focus/:item" element={<PlannerFocusRedirect />} />
      </Routes>
    </MemoryRouter>,
  );

const ids: Record<string, string> = {};
async function thing(title: string, date: string, order: number) {
  const task = await taskRepo.create({
    listId: 'inbox',
    title,
    done: false,
    priority: 0,
    order,
    estimateMin: 20,
  });
  ids[title] = task.id;
  await assignmentRepo.upsert(`todos:${task.id}#0`, {
    itemKey: `todos:${task.id}`,
    k: 0,
    of: 1,
    date,
    minutes: 20,
    order,
    reason: 'new',
  });
}
const unit = (title: string) => `todos:${ids[title]}#0`;
const settle = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 50));
  });

// The round moves the focus onto „Fertig“ a moment after it appears; Esc sent earlier hits `body` and is lost,
// so the wait for the timer then runs into the test timeout on a loaded machine.
async function foldWithEsc() {
  await waitFor(() => expect(screen.getByRole('button', { name: 'Fertig' })).toHaveFocus());
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
}

beforeEach(async () => {
  clockAt = new Date(2026, 10, 9, 10, 0).getTime();
  setNow(() => clockAt);
  rememberRoom(TODAY, '');
  for (const t of db.tables) await t.clear();
  await db.table('_modules').put({
    id: 'todos',
    enabled: true,
    dataPolicy: null,
    createdAt: 1,
    updatedAt: 1,
    deviceId: 't',
    deletedAt: null,
    _f: {},
  });
  setManifestsForTests(async () => [getManifest('todos')!]);
  await thing('Erst A', TODAY, 0);
  await thing('Dann B', TODAY, 1);
  await thing('Morgen C', '2026-11-10', 0);
});
afterEach(() => setNow());

describe('the old focus screen', () => {
  it('redirects into the room at the row: `run`, the part, and `step` for „Los“', async () => {
    draw(`/planner/focus/${encodeURIComponent(unit('Erst A'))}`);
    // The room starts the round in place and drops `run` from the address.
    await screen.findByRole('timer');
    // `run` is read once: the address keeps no start (a reload never starts a round again).
    await waitFor(() => expect(at()).toBe(`/planner?day=${TODAY}`));
    expect((await getFocusSession())?.taskId).toBe(unit('Erst A'));
  });
});

describe('the round in the room', () => {
  it('„Anfangen · 5 Min“ starts in place; start and Esc write only the round, no planner table', async () => {
    draw(`/planner?day=${TODAY}`);
    const next = await screen.findByRole('region', { name: 'Als Nächstes' });
    await within(next).findByText('Erst A');
    const w = await written(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Anfangen · 5 Min: Erst A' }));
      const round = await within(next).findByRole('group', { name: /Fokus/ });
      expect(within(round).getByRole('timer')).toHaveTextContent('05:00');
      // The filled button has the focus; Esc folds the view and never ends the round.
      await foldWithEsc();
      await waitFor(() => expect(within(next).queryByRole('timer')).toBeNull());
      // The focus goes back to the row, never `body`.
      await waitFor(() =>
        expect(document.activeElement?.closest('[data-row-key]')).toHaveAttribute(
          'data-row-key',
          `todos:${ids['Erst A']}`,
        ),
      );
      await settle();
    });
    expect(w.tables.filter((x) => x !== '_outbox')).toEqual([]);
    expect(w.meta).toEqual([...ROUND_META_KEYS]);
    expect((await getFocusSession())?.taskId).toBe(unit('Erst A'));
    // The round keeps running: one line leads back to it (COPY L4).
    const line = await screen.findByTestId('room-hint');
    expect(line).toHaveTextContent('Läuft: Erst A');
    fireEvent.click(within(line).getByRole('button', { name: 'Zur Runde' }));
    expect(await within(next).findByRole('timer')).toBeInTheDocument();
  });

  it('„Fertig“ ticks the thing through its source with the minutes it ran; the next row moves up', async () => {
    draw(`/planner?day=${TODAY}`);
    const next = await screen.findByRole('region', { name: 'Als Nächstes' });
    await within(next).findByText('Erst A');
    fireEvent.click(screen.getByRole('button', { name: 'Anfangen · 5 Min: Erst A' }));
    await within(next).findByRole('timer');
    clockAt += 12 * 60_000;
    fireEvent.click(within(next).getByRole('button', { name: 'Fertig' }));
    await waitFor(async () => expect((await taskRepo.get(ids['Erst A']!))?.done).toBe(true));
    expect(await getFocusSession()).toBeUndefined();
    await within(next).findByText('Dann B');
    expect(within(next).queryByRole('timer')).toBeNull();
    // The focus moves to the row that took the place.
    await waitFor(() =>
      expect(document.activeElement?.closest('[data-row-key]')).toHaveAttribute(
        'data-row-key',
        `todos:${ids['Dann B']}`,
      ),
    );
    const key = measureKey({ moduleId: 'todos', title: 'Erst A' });
    const records = await recordsOf(key!);
    expect(records.map((r) => r.minutes)).toEqual([12]);
  });

  it('a round of another row shows there as the next step (view only); a later day offers no start', async () => {
    draw(`/planner?day=${TODAY}&item=${encodeURIComponent(`todos:${ids['Dann B']}`)}&run=1`);
    const next = await screen.findByRole('region', { name: 'Als Nächstes' });
    await within(next).findByRole('timer');
    expect(within(next).getByText('Dann B')).toBeInTheDocument();
    expect((await getFocusSession())?.taskId).toBe(unit('Dann B'));
    // Nothing was reordered: the stored order is unchanged.
    expect((await assignmentRepo.get(unit('Dann B')))?.order).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Nächster Tag' }));
    await screen.findByTestId('day-2026-11-10');
    await settle();
    expect(screen.queryByTestId('room-start')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Anfangen · 5 Min/ })).toBeNull();
  });

  it('another round running: starting here asks to replace or keep, in place', async () => {
    draw(`/planner?day=${TODAY}&item=${encodeURIComponent(`todos:${ids['Dann B']}`)}&run=1`);
    await screen.findByRole('timer');
    await foldWithEsc();
    await waitFor(() => expect(screen.queryByRole('timer')).toBeNull());
    fireEvent.click(await screen.findByRole('button', { name: 'Anfangen · 5 Min: Erst A' }));
    const next = screen.getByRole('region', { name: 'Als Nächstes' });
    expect(await within(next).findByText(/Dann B/)).toBeInTheDocument();
    // Replacing takes the minutes that were tapped: the minimum round.
    expect(within(next).getByRole('button', { name: 'Fokus starten · 5 Min' })).toBeInTheDocument();
    // Cancel: nothing changes, the other round runs on.
    fireEvent.click(within(next).getByRole('button', { name: 'Abbrechen' }));
    await settle();
    expect((await getFocusSession())?.taskId).toBe(unit('Dann B'));
    // Keep: the choice goes and the running round shows on its row.
    fireEvent.click(screen.getByRole('button', { name: 'Anfangen · 5 Min: Erst A' }));
    fireEvent.click(await within(next).findByRole('button', { name: 'Bei der laufenden bleiben' }));
    expect(await within(next).findByRole('timer')).toBeInTheDocument();
    expect(within(next).getByText('Dann B')).toBeInTheDocument();
    expect(within(next).queryByRole('button', { name: 'Bei der laufenden bleiben' })).toBeNull();
    expect((await getFocusSession())?.taskId).toBe(unit('Dann B'));
  });

  it('a running round survives leaving the room: back in the room it shows on its row', async () => {
    const first = draw(`/planner?day=${TODAY}`);
    const next = await screen.findByRole('region', { name: 'Als Nächstes' });
    await within(next).findByText('Erst A');
    fireEvent.click(screen.getByRole('button', { name: 'Anfangen · 5 Min: Erst A' }));
    await within(next).findByRole('timer');
    first.unmount();
    draw('/planner');
    const again = await screen.findByRole('region', { name: 'Als Nächstes' });
    expect(await within(again).findByRole('timer')).toBeInTheDocument();
    expect(within(again).getByText('Erst A')).toBeInTheDocument();
  });
  it('folded with Esc, to the overview and back: the round shows on its row again', async () => {
    draw(`/planner?day=${TODAY}`);
    const next = await screen.findByRole('region', { name: 'Als Nächstes' });
    await within(next).findByText('Erst A');
    fireEvent.click(screen.getByRole('button', { name: 'Anfangen · 5 Min: Erst A' }));
    await within(next).findByRole('timer');
    await foldWithEsc();
    await waitFor(() => expect(within(next).queryByRole('timer')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Zur Woche' }));
    const sheet = await screen.findByTestId(`day-${TODAY}`);
    fireEvent.click(await within(sheet).findByRole('button', { name: 'Tag öffnen' }));
    const again = await screen.findByRole('region', { name: 'Als Nächstes' });
    expect(await within(again).findByRole('timer')).toBeInTheDocument();
  });
});

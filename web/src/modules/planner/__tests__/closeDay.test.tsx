// @vitest-environment jsdom
/**
 * Planner day room 5: the sheet „Tag abschließen“ on a real board from the db. The three ways – „Liegen lassen“ (the
 * default) writes no planner table, only `planner.passDismissed` and `planner.closedDay`; „Ohne Tag“ and „Auf die
 * nächsten Tage verteilen“ are one journal entry each and leave a „fest“ row and a split part on today; one undo
 * takes the rows back. Closing the sheet without its button writes nothing. Monday 2026-11-09, invented data.
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { getMeta } from '@/core/db/metaKv';
import { createCollectionRepo } from '@/core/db/repo';
import { enableModule } from '@/core/modules/activation';
import { collectPlannable } from '@/core/modules/contributions';
import { getManifest } from '@/core/modules/registry';
import { setNow } from '@/core/time/now';
import { resetUndoJournal, undoDepth, undoLast } from '@/core/undo';
import { useUiStore } from '@/stores/ui';
import { spreadRest, takeOffMany } from '../actions';
import { buildBoard, type BoardDay } from '../board';
import { CLOSED_DAY_KEY } from '../close';
import { CloseSheet } from '../components/CloseSheet';
import manifest from '../manifest';
import { PASS_DISMISSED_KEY } from '../pass';
import { assignmentRepo, dayRepo, itemRepo } from '../repo';
import { runsSettled, setManifestsForTests } from '../services';
import { DEFAULT_PLANNER_SETTINGS } from '../settings';
import { written } from './metaSpy';

const NOW = new Date(2026, 10, 9, 19, 0).getTime();
const TODAY = '2026-11-09';
const TOMORROW = '2026-11-10';
const todos = getManifest('todos')!;
const taskRepo = createCollectionRepo(todos, 'task');
const key = (id: string) => `todos:${id}`;
const PLANNER_TABLES = ['planner_day', 'planner_item', 'planner_assignment'];
const TITLES: Record<string, string> = {
  a: 'Steuer sortieren',
  b: 'Fahrrad flicken',
  c: 'Arzt anrufen',
  d: 'Keller räumen',
};

async function lay(
  id: string,
  date: string,
  over: { k?: number; of?: number; locked?: boolean } = {},
) {
  const k = over.k ?? 0;
  await assignmentRepo.upsert(`${key(id)}#${k}`, {
    itemKey: key(id),
    k,
    of: over.of ?? 1,
    date,
    minutes: 30,
    order: k,
    reason: 'new',
    ...(over.locked ? { locked: true } : {}),
  } as never);
}

/** Today's board day as the page builds it. */
async function todayDay(): Promise<BoardDay> {
  const board = buildBoard({
    today: TODAY,
    span: 7,
    settings: DEFAULT_PLANNER_SETTINGS,
    dayRows: await dayRepo.active().toArray(),
    itemRows: await itemRepo.active().toArray(),
    assignments: await assignmentRepo.active().toArray(),
    entries: await collectPlannable({ today: TODAY, until: '2026-11-29' }, [todos]),
    calendar: [],
    unplaced: [],
    titles: {},
  });
  return board.days.find((d) => d.date === TODAY)!;
}

/** `(id, date, locked)` of every stored row: what an undo must bring back. */
const rows = async () =>
  (await assignmentRepo.active().toArray())
    .map((r) => ({ id: r.id, date: r.date, locked: r.locked === true }))
    .sort((x, y) => x.id.localeCompare(y.id));

const titles = () => Object.fromEntries(Object.entries(TITLES).map(([id, t]) => [key(id), t]));

let closed = 0;
let closedOnly = 0;
async function draw() {
  const day = await todayDay();
  return render(
    <MemoryRouter>
      <CloseSheet
        day={day}
        done={[]}
        titles={titles()}
        onClose={() => {
          closedOnly += 1;
        }}
        onClosed={() => {
          closed += 1;
        }}
      />
    </MemoryRouter>,
  );
}
const settle = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 80));
  });

beforeEach(async () => {
  setNow(() => NOW);
  closed = 0;
  closedOnly = 0;
  for (const t of db.tables) await t.clear();
  setManifestsForTests(async () => [todos]);
  await createCollectionRepo(todos, 'list').create({ name: 'Eingang', order: 0 }, { id: 'inbox' });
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
  await enableModule(manifest);
  for (const [id, title] of Object.entries(TITLES))
    await taskRepo.create(
      { listId: 'inbox', done: false, priority: 0, order: 0, title, estimateMin: 30 },
      { id },
    );
  // a, b: whole loose rows on today; c: „fest“ on today; d: split, one part today, one tomorrow.
  await lay('a', TODAY);
  await lay('b', TODAY);
  await lay('c', TODAY, { locked: true });
  await lay('d', TODAY, { k: 0, of: 2 });
  await lay('d', TOMORROW, { k: 1, of: 2 });
  resetUndoJournal();
  useUiStore.setState({ toasts: [] });
});
afterEach(async () => {
  await runsSettled();
  setNow();
  setManifestsForTests(undefined);
  resetUndoJournal();
  vi.restoreAllMocks();
});

describe('the sheet', () => {
  it('lists the loose things, names what stays, and „Liegen lassen“ is checked', async () => {
    await draw();
    const sheet = await screen.findByTestId('close-sheet');
    const ways = within(sheet).getByRole('group', { name: 'Und das Offene?' });
    expect(within(ways).getByText('Steuer sortieren')).toBeInTheDocument();
    expect(within(ways).getByText('Fahrrad flicken')).toBeInTheDocument();
    expect(within(ways).queryByText('Arzt anrufen')).toBeNull();
    expect(within(ways).queryByText('Keller räumen')).toBeNull();
    const stays = within(sheet).getByRole('list', { name: 'Bleibt auf heute:' });
    expect(
      within(stays)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['Arzt anrufen', 'Keller räumen']);
    expect(within(ways).getByRole('radio', { name: 'Liegen lassen' })).toBeChecked();
    expect(within(ways).getByRole('radio', { name: 'Ohne Tag' })).not.toBeChecked();
    expect(
      within(ways).getByRole('radio', { name: 'Auf die nächsten Tage verteilen' }),
    ).not.toBeChecked();
    expect(within(sheet).getByText('Es bleibt morgen unter „Noch offen“.')).toBeInTheDocument();
  });

  it('closing it without the button writes nothing', async () => {
    await draw();
    await screen.findByTestId('close-sheet');
    const w = await written(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
      await settle();
    });
    expect(closedOnly).toBe(1);
    expect(closed).toBe(0);
    expect(w).toEqual({ tables: [], meta: [] });
    expect(undoDepth()).toBe(0);
  });

  it('choosing a way and then closing writes nothing either', async () => {
    await draw();
    await screen.findByTestId('close-sheet');
    const w = await written(async () => {
      fireEvent.click(screen.getByRole('radio', { name: 'Auf die nächsten Tage verteilen' }));
      await screen.findByTestId('close-preview');
      fireEvent.click(screen.getByRole('radio', { name: 'Ohne Tag' }));
      fireEvent.click(screen.getByRole('button', { name: 'Schließen' }));
      await settle();
      await runsSettled();
    });
    expect(closed).toBe(0);
    expect(w.meta).toEqual([]);
    expect(w.tables.filter((t) => PLANNER_TABLES.includes(t))).toEqual([]);
    expect(undoDepth()).toBe(0);
  });
});

describe('„Liegen lassen“', () => {
  it('writes no planner table, only `planner.passDismissed` (the loose keys) and `planner.closedDay`', async () => {
    await draw();
    await screen.findByTestId('close-sheet');
    const before = await rows();
    const w = await written(async () => {
      fireEvent.click(screen.getByTestId('close-apply'));
      await waitFor(() => expect(closed).toBe(1));
      await runsSettled();
    });
    expect(w.tables).toEqual([]);
    expect(w.meta).toEqual([CLOSED_DAY_KEY, PASS_DISMISSED_KEY].sort());
    expect(await getMeta(CLOSED_DAY_KEY)).toBe(TODAY);
    expect(((await getMeta<string[]>(PASS_DISMISSED_KEY)) ?? []).sort()).toEqual(
      [key('a'), key('b')].sort(),
    );
    expect(await rows()).toEqual(before);
    expect(undoDepth()).toBe(0);
  });
});

describe('„Ohne Tag“', () => {
  it('through the sheet: a and b leave today in ONE journal entry; c and the split part stay; one undo', async () => {
    await draw();
    await screen.findByTestId('close-sheet');
    const before = await rows();
    fireEvent.click(screen.getByRole('radio', { name: 'Ohne Tag' }));
    const w = await written(async () => {
      fireEvent.click(screen.getByTestId('close-apply'));
      await waitFor(() => expect(closed).toBe(1));
      await runsSettled();
    });
    expect(w.meta).toContain(CLOSED_DAY_KEY);
    expect(w.meta).not.toContain(PASS_DISMISSED_KEY);
    expect(undoDepth()).toBe(1);
    const after = await rows();
    expect(after.map((r) => r.id)).toEqual([`${key('c')}#0`, `${key('d')}#0`, `${key('d')}#1`]);
    expect(after.find((r) => r.id === `${key('c')}#0`)).toMatchObject({
      date: TODAY,
      locked: true,
    });
    expect(after.find((r) => r.id === `${key('d')}#0`)).toMatchObject({ date: TODAY });
    expect(await undoLast()).toBeTruthy();
    await runsSettled();
    await expect.poll(rows, { timeout: 3000 }).toEqual(before);
  });

  it('`takeOffMany(keys, titles, tomorrow)` directly: today’s rows go (the pass’s default keeps them)', async () => {
    const before = await rows();
    // The pass's default (`before` = today) does not touch today's rows.
    expect(await takeOffMany([key('a'), key('b')], titles())).toBe(true);
    await runsSettled();
    expect(await rows()).toEqual(before);
    resetUndoJournal();
    const keys = [key('a'), key('b'), key('c'), key('d')];
    expect(await takeOffMany(keys, titles(), TOMORROW)).toBe(true);
    await runsSettled();
    expect(undoDepth()).toBe(1);
    expect((await rows()).map((r) => r.id)).toEqual([
      `${key('c')}#0`,
      `${key('d')}#0`,
      `${key('d')}#1`,
    ]);
    expect(useUiStore.getState().toasts.at(-1)?.message).toBe('2 Dinge sind jetzt ohne Tag');
    expect(await undoLast()).toBeTruthy();
    await runsSettled();
    await expect.poll(rows, { timeout: 3000 }).toEqual(before);
  });
});

describe('„Auf die nächsten Tage verteilen“', () => {
  it('through the sheet: preview first, then a and b land on tomorrow or later in ONE entry; c stays; one undo', async () => {
    await draw();
    await screen.findByTestId('close-sheet');
    const before = await rows();
    fireEvent.click(screen.getByRole('radio', { name: 'Auf die nächsten Tage verteilen' }));
    const apply = screen.getByTestId('close-apply');
    await screen.findByTestId('close-preview', {}, { timeout: 5000 });
    await waitFor(() => expect(apply).not.toBeDisabled());
    const w = await written(async () => {
      fireEvent.click(apply);
      await waitFor(() => expect(closed).toBe(1), { timeout: 5000 });
      await runsSettled();
    });
    expect(w.meta).toContain(CLOSED_DAY_KEY);
    expect(w.meta).not.toContain(PASS_DISMISSED_KEY);
    expect(undoDepth()).toBe(1);
    const after = await rows();
    for (const id of ['a', 'b']) {
      const mine = after.filter((r) => r.id.startsWith(`${key(id)}#`));
      expect(mine.length, id).toBeGreaterThan(0);
      for (const r of mine) expect(r.date >= TOMORROW, `${r.id} ${r.date}`).toBe(true);
    }
    expect(after.find((r) => r.id === `${key('c')}#0`)).toMatchObject({
      date: TODAY,
      locked: true,
    });
    expect(after.find((r) => r.id === `${key('d')}#0`)).toMatchObject({ date: TODAY });
    expect(await undoLast()).toBeTruthy();
    await runsSettled();
    await expect.poll(rows, { timeout: 3000 }).toEqual(before);
  }, 20_000);

  it('`spreadRest(keys, tomorrow, titles, tomorrow)` directly: one entry, the locked row is named and stays', async () => {
    const before = await rows();
    expect(await spreadRest([key('a'), key('b'), key('c')], TOMORROW, titles(), TOMORROW)).toBe(
      true,
    );
    await runsSettled();
    expect(undoDepth()).toBe(1);
    const after = await rows();
    for (const id of ['a', 'b'])
      for (const r of after.filter((x) => x.id.startsWith(`${key(id)}#`)))
        expect(r.date >= TOMORROW, r.id).toBe(true);
    expect(after.find((r) => r.id === `${key('c')}#0`)).toMatchObject({
      date: TODAY,
      locked: true,
    });
    expect(useUiStore.getState().toasts.at(-1)?.message).toBe(
      'Verteilt.\n1 ist fest und bleibt auf seinem Tag.',
    );
    expect(await undoLast()).toBeTruthy();
    await runsSettled();
    await expect.poll(rows, { timeout: 3000 }).toEqual(before);
  }, 20_000);
});

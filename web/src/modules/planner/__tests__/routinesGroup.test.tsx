// @vitest-environment jsdom
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { getMeta } from '@/core/db/metaKv';
import { createCollectionRepo } from '@/core/db/repo';
import { getManifest } from '@/core/modules/registry';
import { setNow } from '@/core/time/now';
import { assignmentRepo, itemRepo } from '../repo';
import { rememberRoom, ROUTINES_FOLD_KEY, ROUTINES_OFFER_KEY } from '../room';
import PlannerPage from '../routes/PlannerPage';
import { LAST_RUN_KEY } from '../run';
import { setManifestsForTests } from '../services';
import { written } from './metaSpy';

// Planner day room, package 2a: the routines group. Monday 2026-11-09, invented data.
const NOW = new Date(2026, 10, 9, 10, 0).getTime();
const TODAY = '2026-11-09';
const taskRepo = createCollectionRepo(getManifest('todos')!, 'task');
const routineRepo = createCollectionRepo(getManifest('routines')!, 'routine');
const daily = { freq: 'daily', interval: 1 } as const;

const draw = (url = `/planner?day=${TODAY}`) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <PlannerPage />
    </MemoryRouter>,
  );
const settle = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 80));
  });
const plannerTables = (tables: string[]) =>
  tables.filter((x) => x.startsWith('planner_') && x !== 'planner_run');

const ids: Record<string, string> = {};
async function routine(name: string, extra: Record<string, unknown> = {}) {
  const r = await routineRepo.create({
    name,
    repeat: daily,
    startDate: '2026-11-01',
    dueDate: TODAY,
    people: [],
    turn: 0,
    minutes: 10,
    ...extra,
  });
  ids[name] = r.id;
}

beforeEach(async () => {
  setNow(() => NOW);
  rememberRoom(TODAY, '');
  for (const t of db.tables) await t.clear();
  for (const id of ['todos', 'routines'])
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
  setManifestsForTests(async () => [getManifest('todos')!, getManifest('routines')!]);
  const task = await taskRepo.create({
    listId: 'inbox',
    title: 'Steuer sortieren',
    done: false,
    priority: 0,
    order: 0,
    estimateMin: 30,
  });
  ids['Steuer sortieren'] = task.id;
  await assignmentRepo.upsert(`todos:${task.id}#0`, {
    itemKey: `todos:${task.id}`,
    k: 0,
    of: 1,
    date: TODAY,
    minutes: 30,
    order: 0,
    reason: 'new',
  });
  await routine('Zähne putzen', { daypart: 'evening' });
  await routine('Lüften', { daypart: 'morning' });
});
afterEach(() => {
  setNow();
  setManifestsForTests(undefined);
});

describe('the routines group', () => {
  it('is folded by default: one line with the count; members are never the next step', async () => {
    draw();
    const group = await screen.findByTestId('room-routines');
    const toggle = within(group).getByTestId('routines-toggle');
    await waitFor(() => expect(toggle).toHaveTextContent('2 offen · 0 erledigt'));
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(within(group).queryByRole('checkbox')).toBeNull();
    const next = screen.getByRole('region', { name: 'Als Nächstes' });
    expect(next).toHaveTextContent('Steuer sortieren');
    expect(next).not.toHaveTextContent('Lüften');
  });

  it('unfolding writes only `planner.routinesFold`; a tick writes no planner table; order by daypart', async () => {
    draw();
    const toggle = await screen.findByTestId('routines-toggle');
    await waitFor(() => expect(toggle).toHaveTextContent('2 offen'));
    const w1 = await written(async () => {
      fireEvent.click(toggle);
      await waitFor(() => expect(toggle).toHaveAttribute('aria-expanded', 'true'));
      await settle();
    });
    expect(w1.meta).toEqual([ROUTINES_FOLD_KEY]);
    expect(plannerTables(w1.tables)).toEqual([]);
    expect(await getMeta(ROUTINES_FOLD_KEY)).toBe(TODAY);
    const group = screen.getByTestId('room-routines');
    const first = within(group).getByRole('checkbox', { name: 'Erledigt: Lüften' });
    const second = within(group).getByRole('checkbox', { name: 'Erledigt: Zähne putzen' });
    // Morning before evening (the source's order: daypart, time, name).
    expect(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const w2 = await written(async () => {
      fireEvent.click(first);
      await waitFor(() => expect(toggle).toHaveTextContent('1 offen · 1 erledigt'));
      await settle();
    });
    expect(plannerTables(w2.tables)).toEqual([]);
    expect(w2.tables).toContain('routines_routine');
    expect(w2.meta.filter((k) => k !== LAST_RUN_KEY)).toEqual([]);
  });

  it('„Als Nächstes“ writes only `asThing` of this day; that turn leads the day, and only on this day', async () => {
    await db.table('_meta').put({ key: ROUTINES_FOLD_KEY, value: TODAY });
    draw();
    const group = await screen.findByTestId('room-routines');
    await within(group).findByText('Lüften');
    const w = await written(async () => {
      fireEvent.click(within(group).getByRole('button', { name: 'Aktionen für Lüften' }));
      fireEvent.click(await screen.findByRole('menuitem', { name: 'Als Nächstes' }));
      await waitFor(() =>
        expect(screen.getByRole('region', { name: 'Als Nächstes' })).toHaveTextContent('Lüften'),
      );
      await settle();
    });
    expect(plannerTables(w.tables)).toEqual(['planner_item']);
    // Every planner action stamps its run (`planner.lastRun`); nothing else.
    expect(w.meta.filter((k) => k !== LAST_RUN_KEY)).toEqual([]);
    const key = `routines:${ids['Lüften']}:${TODAY}`;
    expect((await itemRepo.get(key))?.asThing).toBe(TODAY);
    // Out of the group while chosen.
    expect(
      within(screen.getByTestId('room-routines')).getByTestId('routines-toggle'),
    ).toHaveTextContent('1 offen');
  });

  it('`asThing` of yesterday does nothing today', async () => {
    const key = `routines:${ids['Lüften']}:${TODAY}`;
    await itemRepo.upsert(key, {
      source: { module: 'routines', id: `${ids['Lüften']}:${TODAY}` },
      asThing: '2026-11-08',
      order: 0,
    });
    draw();
    const toggle = await screen.findByTestId('routines-toggle');
    await waitFor(() => expect(toggle).toHaveTextContent('2 offen'));
    expect(screen.getByRole('region', { name: 'Als Nächstes' })).toHaveTextContent(
      'Steuer sortieren',
    );
  });

  it('„Nicht im Plan zeigen“ writes the routine’s own switch in one undo and never brings the offer back', async () => {
    await db.table('_meta').put({ key: ROUTINES_FOLD_KEY, value: TODAY });
    draw();
    const group = await screen.findByTestId('room-routines');
    await within(group).findByText('Lüften');
    const w = await written(async () => {
      fireEvent.click(within(group).getByRole('button', { name: 'Aktionen für Lüften' }));
      fireEvent.click(await screen.findByRole('menuitem', { name: 'Nicht im Plan zeigen' }));
      await waitFor(async () =>
        expect((await routineRepo.get(ids['Lüften']!))?.planner).toBe(false),
      );
      await settle();
    });
    expect(plannerTables(w.tables)).toEqual([]);
    // His own „no“ also ends the one-time offer: it never asks back what he just chose (FOCUS).
    expect(w.meta.filter((k) => k !== LAST_RUN_KEY)).toEqual([ROUTINES_OFFER_KEY]);
    await settle();
    expect(screen.queryByTestId('routines-offer')).toBeNull();
  });

  it('a daily routine switched off before: the offer once – „Zeigen“ shows it, ✕ ends it on this device', async () => {
    await routineRepo.update(ids['Lüften']!, { planner: false });
    const first = draw();
    const offer = await screen.findByTestId('routines-offer');
    expect(offer).toHaveTextContent('1 tägliche Routine steht nicht im Plan');
    fireEvent.click(within(offer).getByRole('button', { name: 'Zeigen' }));
    await waitFor(async () => expect((await routineRepo.get(ids['Lüften']!))?.planner).toBe(true));
    await waitFor(() => expect(screen.queryByTestId('routines-offer')).toBeNull());
    // „Zeigen“ ends the offer too.
    await waitFor(async () => expect(await getMeta(ROUTINES_OFFER_KEY)).toBe(true));
    first.unmount();
    // Closed with ✕ instead: only its key is written.
    await db.table('_meta').delete(ROUTINES_OFFER_KEY);
    await routineRepo.update(ids['Lüften']!, { planner: false });
    draw();
    const again = await screen.findByTestId('routines-offer');
    const w = await written(async () => {
      fireEvent.click(within(again).getByRole('button', { name: 'Hinweis schließen' }));
      await waitFor(() => expect(screen.queryByTestId('routines-offer')).toBeNull());
    });
    expect(w.meta).toEqual([ROUTINES_OFFER_KEY]);
    expect(w.tables.filter((x) => x !== '_outbox')).toEqual([]);
  });

  it('a folded group opened by a link to a member folds again on its button', async () => {
    const key = `routines:${ids['Zähne putzen']}:${TODAY}`;
    draw(`/planner?day=${TODAY}&item=${encodeURIComponent(key)}`);
    const toggle = await screen.findByTestId('routines-toggle');
    await waitFor(() => expect(toggle).toHaveAttribute('aria-expanded', 'true'));
    // The name carries the state (A11Y).
    expect(toggle).toHaveAccessibleName('Routinen, 2 offen, 0 erledigt');
    fireEvent.click(toggle);
    await waitFor(() => expect(toggle).toHaveAttribute('aria-expanded', 'false'));
  });

  it('only routines open: the next step’s place names them and one tap unfolds the group', async () => {
    await taskRepo.update(ids['Steuer sortieren']!, { done: true });
    draw();
    const place = await screen.findByTestId('routines-next-place');
    expect(place).toHaveTextContent('Routinen · 2 offen');
    fireEvent.click(place);
    await waitFor(() =>
      expect(screen.getByTestId('routines-toggle')).toHaveAttribute('aria-expanded', 'true'),
    );
  });

  it('a link to a member (`item`) unfolds the group for this visit without writing the fold', async () => {
    const key = `routines:${ids['Zähne putzen']}:${TODAY}`;
    draw(`/planner?day=${TODAY}&item=${encodeURIComponent(key)}`);
    const toggle = await screen.findByTestId('routines-toggle');
    await waitFor(() => expect(toggle).toHaveAttribute('aria-expanded', 'true'));
    await settle();
    expect(await getMeta(ROUTINES_FOLD_KEY)).toBeUndefined();
  });
});

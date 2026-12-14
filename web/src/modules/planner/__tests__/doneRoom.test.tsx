// @vitest-environment jsdom
/**
 * Planner day room 5 („Geschafft“): `reopenDone` is one act (one journal entry, one undo makes it done again) and
 * writes no planner table; `collectPlanDone` dedupes, never reads the vault and drops a failing source quietly (no
 * title in the log); on the page „Geschafft“ stands below the routines group with today's count and the setting
 * `showDone: false` hides it. Monday 2026-11-09, invented data.
 */
import { act, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { createCollectionRepo } from '@/core/db/repo';
import { enableModule } from '@/core/modules/activation';
import { collectPlanDone, type PlanDoneEntry } from '@/core/modules/contributions';
import { getManifest } from '@/core/modules/registry';
import type { ModuleManifest } from '@/core/modules/types';
import { setSettings } from '@/core/settings/settings';
import { setNow } from '@/core/time/now';
import { resetUndoJournal, undoDepth, undoLast } from '@/core/undo';
import { useUiStore } from '@/stores/ui';
import { reopenDone } from '../actions';
import manifest from '../manifest';
import { assignmentRepo } from '../repo';
import { rememberRoom } from '../room';
import PlannerPage from '../routes/PlannerPage';
import { runsSettled, setManifestsForTests } from '../services';
import { PLANNER_SCOPE } from '../settings';
import { written } from './metaSpy';

const NOW = new Date(2026, 10, 9, 10, 0).getTime();
const TODAY = '2026-11-09';
const todos = getManifest('todos')!;
const routines = getManifest('routines')!;
const taskRepo = createCollectionRepo(todos, 'task');
const routineRepo = createCollectionRepo(routines, 'routine');
const plannerTables = (tables: string[]) => tables.filter((x) => x.startsWith('planner_'));

const moduleRow = (id: string) =>
  db.table('_modules').put({
    id,
    enabled: true,
    dataPolicy: null,
    createdAt: 1,
    updatedAt: 1,
    deviceId: 't',
    deletedAt: null,
    _f: {},
  });

async function task(title: string, done = false) {
  const x = await taskRepo.create({
    listId: 'inbox',
    title,
    done,
    priority: 0,
    order: 0,
    estimateMin: 20,
    ...(done ? { completedAt: NOW - 60_000 } : {}),
  });
  return x.id;
}

beforeEach(async () => {
  setNow(() => NOW);
  rememberRoom(TODAY, '');
  for (const t of db.tables) await t.clear();
  for (const id of ['todos', 'routines']) await moduleRow(id);
  setManifestsForTests(async () => [todos, routines]);
  await createCollectionRepo(todos, 'list').create({ name: 'Eingang', order: 0 }, { id: 'inbox' });
  await enableModule(manifest);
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

describe('reopenDone', () => {
  it('a ToDo done today: open again in one act, no planner table written; one undo makes it done again', async () => {
    const id = await task('Formular abschicken', true);
    const [d] = await collectPlanDone(TODAY, [todos]);
    expect(d).toMatchObject({ itemKey: `todos:${id}`, reopen: true });
    const w = await written(async () => {
      expect(await reopenDone(d!, {})).toBe(true);
      await runsSettled();
    });
    expect(plannerTables(w.tables)).toEqual([]);
    expect(w.tables).toContain('todos_task');
    expect(await taskRepo.get(id)).toMatchObject({ done: false });
    expect(await collectPlanDone(TODAY, [todos])).toEqual([]);
    expect(undoDepth()).toBe(1);
    expect(useUiStore.getState().toasts.at(-1)?.message).toBe(
      'Formular abschicken ist wieder offen.',
    );
    expect(await undoLast()).toBeTruthy();
    await runsSettled();
    expect(await taskRepo.get(id)).toMatchObject({ done: true });
    expect((await collectPlanDone(TODAY, [todos])).map((x) => x.itemKey)).toEqual([`todos:${id}`]);
  });

  it('an entry with `reopen: false` does nothing: no write, no journal entry, no toast', async () => {
    const id = await task('Müll', true);
    const d: PlanDoneEntry = {
      moduleId: 'todos',
      itemKey: `todos:${id}`,
      title: 'Müll',
      reopen: false,
    };
    const w = await written(async () => {
      expect(await reopenDone(d, {})).toBe(false);
      await runsSettled();
    });
    expect(w).toEqual({ tables: [], meta: [] });
    expect(undoDepth()).toBe(0);
    expect(useUiStore.getState().toasts).toEqual([]);
    expect(await taskRepo.get(id)).toMatchObject({ done: true });
  });

  it('a source without `onReopen` (routines) does nothing even if asked', async () => {
    const d: PlanDoneEntry = {
      moduleId: 'routines',
      itemKey: 'routines:r1:2026-11-09',
      title: 'Lüften',
      reopen: true,
    };
    const w = await written(async () => {
      expect(await reopenDone(d, {})).toBe(false);
    });
    expect(w).toEqual({ tables: [], meta: [] });
    expect(undoDepth()).toBe(0);
  });
});

describe('collectPlanDone', () => {
  /** A fake module whose plan source lists `list` (or throws). */
  const fake = (
    id: string,
    list: () => Promise<{ key: string; title: string; reopen?: boolean }[]>,
    onReopen = false,
  ) =>
    ({
      id,
      contributions: {
        plannable: async () => ({
          default: {
            list: async () => [],
            listDone: list,
            ...(onReopen ? { onReopen: async () => undefined } : {}),
          },
        }),
      },
    }) as unknown as ModuleManifest;

  it('dedupes keys, keeps manifest order, sets `reopen` from the source', async () => {
    const out = await collectPlanDone(TODAY, [
      fake(
        'a',
        async () => [
          { key: '1', title: 'Eins' },
          { key: '1', title: 'Eins doppelt' },
          { key: '2', title: 'Zwei', reopen: false },
        ],
        true,
      ),
      fake('b', async () => [{ key: '1', title: 'Bee' }]),
    ]);
    expect(out).toEqual([
      { moduleId: 'a', itemKey: 'a:1', title: 'Eins', reopen: true },
      { moduleId: 'a', itemKey: 'a:2', title: 'Zwei', reopen: false },
      { moduleId: 'b', itemKey: 'b:1', title: 'Bee', reopen: false },
    ]);
  });

  it('never `accounts`, even when a manifest of that id offers a list', async () => {
    const vault = vi.fn(async () => [{ key: 'x', title: 'Geheim' }]);
    const out = await collectPlanDone(TODAY, [fake('accounts', vault)]);
    expect(out).toEqual([]);
    expect(vault).not.toHaveBeenCalled();
  });

  it('a throwing source is just missing; the log has its id and the error name, never a title', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const out = await collectPlanDone(TODAY, [
      fake('broken', async () => {
        throw new TypeError('Geheimer Titel Steuerbescheid');
      }),
      fake('ok', async () => [{ key: '1', title: 'Bleibt' }]),
    ]);
    expect(out.map((d) => d.itemKey)).toEqual(['ok:1']);
    expect(spy).toHaveBeenCalledTimes(1);
    const logged = spy.mock.calls[0]!.map((a) => String(a)).join(' ');
    expect(logged).toContain('broken');
    expect(logged).toContain('TypeError');
    expect(logged).not.toContain('Geheimer');
    expect(logged).not.toContain('Steuerbescheid');
    for (const a of spy.mock.calls[0]!) expect(a).not.toBeInstanceOf(Error);
  });
});

describe('„Geschafft“ in today’s room', () => {
  const draw = () =>
    render(
      <MemoryRouter initialEntries={[`/planner?day=${TODAY}`]}>
        <PlannerPage />
      </MemoryRouter>,
    );
  const settle = () =>
    act(async () => {
      await new Promise((r) => setTimeout(r, 80));
    });

  beforeEach(async () => {
    const open = await task('Steuer sortieren');
    await assignmentRepo.upsert(`todos:${open}#0`, {
      itemKey: `todos:${open}`,
      k: 0,
      of: 1,
      date: TODAY,
      minutes: 20,
      order: 0,
      reason: 'new',
    });
    await task('Formular abschicken', true);
    await task('Brief einwerfen', true);
    await routineRepo.create({
      name: 'Lüften',
      repeat: { freq: 'daily', interval: 1 },
      startDate: '2026-11-01',
      dueDate: TODAY,
      people: [],
      turn: 0,
      minutes: 10,
    });
  });

  it('stands below the routines group, folded, with today’s count', async () => {
    draw();
    const done = await screen.findByTestId('room-done');
    const routinesGroup = await screen.findByTestId('room-routines');
    expect(
      routinesGroup.compareDocumentPosition(done) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    const toggle = within(done).getByTestId('done-toggle');
    await waitFor(() => expect(toggle).toHaveTextContent('Geschafft'));
    expect(toggle).toHaveTextContent('2 Dinge');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(within(done).queryByText('Formular abschicken')).toBeNull();
    await settle();
  });

  it('the setting `showDone: false` hides it', async () => {
    await setSettings(PLANNER_SCOPE, { showDone: false });
    draw();
    await screen.findByTestId('room-routines');
    await settle();
    expect(screen.queryByTestId('room-done')).toBeNull();
  });
});

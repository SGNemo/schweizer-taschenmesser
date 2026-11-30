/**
 * The tidy step (planner day room, growth): a run removes the stored row of a thing its answering source no longer
 * lists – only on a passed day, never for a failed or switched-off source, never a row of today or later.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { getMeta } from '@/core/db/metaKv';
import { createCollectionRepo } from '@/core/db/repo';
import { getManifest } from '@/core/modules/registry';
import type { ModuleManifest } from '@/core/modules/types';
import { setNow } from '@/core/time/now';
import { assignmentRepo, itemRepo, putRow } from '../repo';
import { finishedRows, runPlanner, TIDIED_ON_KEY, type RunDeps } from '../run';
import type { AssignmentRow } from '../schema';
import { DEFAULT_PLANNER_SETTINGS } from '../settings';

const TODAY = '2026-11-09';
const YESTERDAY = '2026-11-08';
const todos = getManifest('todos')!;
const taskRepo = createCollectionRepo(todos, 'task');
const base = { listId: 'inbox', done: false, priority: 0, order: 0 };
const H = { ...DEFAULT_PLANNER_SETTINGS, horizonDays: '7' as const };

/** The ToDos with a source that fails on every read. */
const failing: ModuleManifest = {
  ...todos,
  contributions: {
    ...todos.contributions,
    plannable: async () => ({
      default: {
        list: async () => {
          throw new Error('offline');
        },
      },
    }),
  },
} as ModuleManifest;

const deps = (over: Partial<RunDeps> = {}): RunDeps => ({
  today: TODAY,
  manifests: [todos],
  settings: H,
  planLimit: 3,
  settled: true,
  ...over,
});
const lay = (itemKey: string, date: string, over: Partial<AssignmentRow> = {}) =>
  putRow(assignmentRepo, `${itemKey}#0`, {
    itemKey,
    k: 0,
    of: 1,
    date,
    minutes: 30,
    order: 0,
    reason: 'pinned',
    ...over,
  } as AssignmentRow);
/** A background run's options: the first run of a day tidies. */
const TIDY = { force: true, tidy: true } as const;
const live = async () => (await assignmentRepo.active().toArray()).map((r) => r.id).sort();

beforeEach(async () => {
  setNow(() => new Date(2026, 10, 9, 10, 0).getTime());
  for (const t of [
    'planner_day',
    'planner_item',
    'planner_assignment',
    'todos_task',
    'invoices_invoice',
    '_meta',
    '_settings',
  ])
    await db.table(t).clear();
});
afterEach(() => setNow());

describe('tidyFinished', () => {
  it('a done ToDo’s row on a passed day goes (soft delete); an open one stays („Noch offen“)', async () => {
    const done = await taskRepo.create({ ...base, title: 'Erledigt', done: true });
    const open = await taskRepo.create({ ...base, title: 'Offen' });
    await lay(`todos:${done.id}`, YESTERDAY);
    await lay(`todos:${open.id}`, YESTERDAY);
    const r = await runPlanner(deps(), TIDY);
    expect(r.rowWrites).toBe(1);
    expect(await live()).toEqual([`todos:${open.id}#0`]);
    // Soft delete through the repo: the removal syncs like every other.
    const gone = await assignmentRepo.table.get(`todos:${done.id}#0`);
    expect(gone?.deletedAt).not.toBeNull();
  });

  it('once a day: a thing ticked after today’s tidy keeps its passed row until tomorrow (today’s undo finds it)', async () => {
    const t = await taskRepo.create({ ...base, title: 'Später abgehakt' });
    await lay(`todos:${t.id}`, YESTERDAY);
    await runPlanner(deps(), TIDY);
    expect(await getMeta(TIDIED_ON_KEY)).toBe(TODAY);
    await taskRepo.update(t.id, { done: true });
    await runPlanner(deps(), TIDY);
    expect(await live()).toEqual([`todos:${t.id}#0`]);
    // The first run of the next day tidies.
    await runPlanner(deps({ today: '2026-11-10' }), TIDY);
    expect(await live()).toEqual([]);
  });

  it('a user action never tidies (no `tidy`: never part of its undo entry)', async () => {
    const done = await taskRepo.create({ ...base, title: 'Erledigt', done: true });
    await lay(`todos:${done.id}`, YESTERDAY);
    await runPlanner(deps(), { force: true });
    expect(await live()).toEqual([`todos:${done.id}#0`]);
    expect(await getMeta(TIDIED_ON_KEY)).toBeUndefined();
  });

  it('a thing deleted at its source goes too; its item row stays untouched', async () => {
    const t = await taskRepo.create({ ...base, title: 'Weg' });
    await itemRepo.upsert(`todos:${t.id}`, {
      source: { module: 'todos', id: t.id },
      order: 0,
      priority: 2,
    });
    await taskRepo.remove(t.id);
    await lay(`todos:${t.id}`, YESTERDAY);
    await runPlanner(deps(), TIDY);
    expect(await live()).toEqual([]);
    expect(await itemRepo.get(`todos:${t.id}`)).toBeDefined();
  });

  it('a row of a source that failed or is switched off stays', async () => {
    const done = await taskRepo.create({ ...base, title: 'Erledigt', done: true });
    await lay(`todos:${done.id}`, YESTERDAY);
    await runPlanner(deps({ manifests: [failing] }), TIDY);
    expect(await live()).toEqual([`todos:${done.id}#0`]);
    await runPlanner(deps({ manifests: [], today: '2026-11-10' }), TIDY);
    expect(await live()).toEqual([`todos:${done.id}#0`]);
  });

  it('a row of today or later stays, „fest“ or not – also of a finished thing', async () => {
    const done = await taskRepo.create({ ...base, title: 'Heute erledigt', done: true });
    const later = await taskRepo.create({ ...base, title: 'Fest', done: true });
    await lay(`todos:${done.id}`, TODAY);
    await lay(`todos:${later.id}`, '2026-11-11', { locked: true });
    await runPlanner(deps(), TIDY);
    expect(await live()).toEqual([`todos:${done.id}#0`, `todos:${later.id}#0`].sort());
  });

  it('a thing still open but due after the run’s horizon keeps its passed row (read as far as the board)', async () => {
    const invoices = getManifest('invoices')!;
    const inv = await createCollectionRepo(invoices, 'invoice').create({
      payee: 'Strom',
      amountMinor: 1000,
      dueDate: '2026-11-25',
      status: 'open',
    });
    await lay(`invoices:${inv.id}`, YESTERDAY);
    // The run reads 7 days (until 11-15): the invoice is not in its read, only in the board's 28 days.
    await runPlanner(deps({ manifests: [invoices] }), TIDY);
    expect(await live()).toEqual([`invoices:${inv.id}#0`]);
  });

  it('finishedRows: never an occurrence key, never a source that did not answer (pure)', () => {
    const listed = Object.assign([], { answered: ['habits', 'todos'] });
    const rows = [
      { id: 'a', itemKey: 'habits:g1:2026-11-08', date: YESTERDAY },
      { id: 'b', itemKey: 'todos:x', date: YESTERDAY },
      { id: 'c', itemKey: 'lists:y', date: YESTERDAY },
    ];
    expect(finishedRows(rows, listed, TODAY).map((r) => r.id)).toEqual(['b']);
  });
});

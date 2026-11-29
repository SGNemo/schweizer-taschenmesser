import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { getManifest } from '@/core/modules/registry';
import { setNow } from '@/core/time/now';
import { INBOX_ID, listRepo, taskRepo } from '@/modules/todos/repo';
import {
  commitImport,
  countRecords,
  listBatches,
  markOnboardingHandled,
  undoImport,
  wasOnboardingHandled,
} from './batches';
import { buildPreview, ImportError } from './plan';
import type { ImportCandidate, ImporterRuntime } from './types';

const todos = getManifest('todos')!;
const runtime: ImporterRuntime = {
  parse: () => ({ candidates: [], notes: [] }),
  existingKeys: async () =>
    new Set((await taskRepo.active().toArray()).map((task) => task.title.toLowerCase())),
};

const task = (title: string): ImportCandidate => ({
  collection: 'task',
  data: { listId: INBOX_ID, title },
  label: title,
  dedupeKey: title.toLowerCase(),
});

let clock = 1_700_000_000_000;

beforeEach(async () => {
  clock = 1_700_000_000_000;
  setNow(() => clock);
  for (const table of ['todos_task', 'todos_list', '_imports', '_outbox', '_meta'])
    await db.table(table).clear();
  await listRepo.create({ name: 'Inbox', order: 0 }, { id: INBOX_ID });
});
afterEach(() => setNow());

describe('buildPreview: preselected, known, restore (finance package 4a)', () => {
  it('`preselected` overrides the rule (a ticked change, an unticked new row), never for an invalid or known row', async () => {
    const stored = await taskRepo.create({
      listId: INBOX_ID,
      title: 'Da',
      done: false,
      priority: 0,
      order: 0,
    });
    const change: ImportCandidate = {
      ...task('Da'),
      id: stored.id,
      dedupeKey: 'change',
      update: { before: { title: 'Da' }, after: { title: 'Da!' }, lines: [] },
    };
    const rows = await buildPreview(todos, runtime, [
      { ...change, preselected: true },
      change,
      { ...task('Neu'), preselected: false },
      { ...task('Kaputt'), data: { listId: INBOX_ID, title: '' }, preselected: true },
      { ...task('Bekannt'), known: true, preselected: true },
    ]);
    expect(rows.map((r) => r.selected)).toEqual([true, false, false, false, false]);
    expect(rows[4]!.duplicate).toBe(true);
  });
});

describe('commitImport: what it really wrote', () => {
  it('counts created, updated, restored and skipped; undo deletes a restored record again', async () => {
    const gone = await taskRepo.create({
      listId: INBOX_ID,
      title: 'Weg',
      done: false,
      priority: 0,
      order: 0,
    });
    await taskRepo.remove(gone.id);
    const rows = await buildPreview(todos, runtime, [
      task('Eins'),
      {
        ...task('Weg'),
        id: gone.id,
        restore: true,
        preselected: true,
        data: { listId: INBOX_ID, title: 'Weg 2' },
      },
      { ...task('Später'), deferred: true },
    ]);
    const batch = await commitImport(todos, { batchId: 'w1', importerId: 'x', source: 's', rows });
    expect(batch.written).toEqual({ created: 1, updated: 0, restored: 1, skipped: 1 });
    expect(await taskRepo.get(gone.id)).toMatchObject({ title: 'Weg 2' });
    expect(countRecords(batch)).toBe(2);
    await undoImport(todos, 'w1');
    expect(await taskRepo.get(gone.id)).toBeUndefined();
    expect(await taskRepo.active().count()).toBe(0);
  });
});

describe('buildPreview', () => {
  it('ticks new rows and unticks duplicates (stored and repeated) and invalid rows', async () => {
    await taskRepo.create({
      listId: INBOX_ID,
      title: 'Vorhanden',
      done: false,
      priority: 0,
      order: 0,
    });
    const rows = await buildPreview(todos, runtime, [
      task('Neu'),
      task('vorhanden'),
      task('Neu'),
      { ...task('Kaputt'), data: { listId: INBOX_ID, title: '' } },
    ]);
    expect(rows.map((r) => [r.duplicate, Boolean(r.invalid), r.selected])).toEqual([
      [false, false, true],
      [true, false, false],
      [true, false, false],
      [false, true, false],
    ]);
    expect(rows[3]!.invalid).toMatch(/title/);
  });

  it('refuses a candidate for a collection the module does not have', async () => {
    await expect(
      buildPreview(todos, runtime, [{ ...task('x'), collection: 'nope' }]),
    ).rejects.toBeInstanceOf(ImportError);
  });

  it('does not store anything', async () => {
    await buildPreview(todos, runtime, [task('A'), task('B')]);
    expect(await taskRepo.active().count()).toBe(0);
    expect(await db.table('_imports').count()).toBe(0);
  });
});

describe('D17 (round 5): imported dates', () => {
  it('a candidate keeps its dates; undo still removes the untouched record', async () => {
    const rows = await buildPreview(todos, runtime, [
      { ...task('Alt'), dates: { createdAt: clock - 86_400_000, updatedAt: clock - 3_600_000 } },
    ]);
    const batch = await commitImport(todos, {
      batchId: 'bd',
      importerId: 'text',
      source: 'Text',
      rows,
    });
    const [stored] = await taskRepo.active().toArray();
    expect([stored!.createdAt, stored!.updatedAt]).toEqual([clock - 86_400_000, clock - 3_600_000]);
    expect(await undoImport(todos, batch.id)).toEqual({ removed: 1, kept: 0 });
  });

  it('a future or "now" modified date still counts as untouched for undo', async () => {
    const rows = await buildPreview(todos, runtime, [
      {
        ...task('Zukunft'),
        dates: { createdAt: clock - 86_400_000, updatedAt: clock + 86_400_000 },
      },
      { ...task('Jetzt'), dates: { createdAt: clock - 86_400_000, updatedAt: clock } },
    ]);
    const batch = await commitImport(todos, {
      batchId: 'bf',
      importerId: 'text',
      source: 'Text',
      rows,
    });
    expect(await undoImport(todos, batch.id)).toEqual({ removed: 2, kept: 0 });
  });

  it('undo keeps a record that was edited after the import', async () => {
    const rows = await buildPreview(todos, runtime, [
      { ...task('Alt'), dates: { createdAt: clock - 86_400_000 } },
    ]);
    const batch = await commitImport(todos, {
      batchId: 'be',
      importerId: 'text',
      source: 'Text',
      rows,
    });
    const [stored] = await taskRepo.active().toArray();
    clock += 1000;
    await taskRepo.update(stored!.id, { title: 'Bearbeitet' });
    expect(await undoImport(todos, batch.id)).toEqual({ removed: 0, kept: 1 });
  });
});

describe('commitImport / undoImport', () => {
  async function importTasks(titles: string[], batchId = 'b1') {
    const rows = await buildPreview(todos, runtime, titles.map(task));
    return commitImport(todos, { batchId, importerId: 'text', source: 'Text', rows });
  }

  it('writes only the ticked rows, with batch ids, and records the batch', async () => {
    const rows = await buildPreview(todos, runtime, [task('A'), task('B'), task('C')]);
    rows[1]!.selected = false;
    const batch = await commitImport(todos, {
      batchId: 'b1',
      importerId: 'text',
      source: 'Text',
      rows,
    });
    expect(countRecords(batch)).toBe(2);
    expect((await taskRepo.active().toArray()).map((x) => x.title).sort()).toEqual(['A', 'C']);
    expect(batch.records[0]!.ids.every((id) => id.startsWith('imp-b1-'))).toBe(true);
    expect((await listBatches('todos'))[0]).toMatchObject({
      id: 'b1',
      importerId: 'text',
      source: 'Text',
    });
    // Imported records take part in sync like any other write.
    expect(await db.table('_outbox').count()).toBeGreaterThanOrEqual(3);
  });

  it('skips a row whose dependency is not written', async () => {
    const list: ImportCandidate = {
      collection: 'list',
      id: 'new-list',
      data: { name: 'Neu', order: 1 },
      label: 'Neu',
      dedupeKey: 'list|neu',
    };
    const child: ImportCandidate = {
      ...task('A'),
      id: 'child',
      data: { listId: 'new-list', title: 'A' },
      dependsOn: 'new-list',
    };
    const rows = await buildPreview(todos, runtime, [list, child]);
    rows[0]!.selected = false;
    await expect(
      commitImport(todos, { batchId: 'b1', importerId: 'text', source: 'Text', rows }),
    ).rejects.toBeInstanceOf(ImportError);
    expect(await taskRepo.get('child')).toBeUndefined();
  });

  it('honours fixed candidate ids', async () => {
    const rows = await buildPreview(todos, runtime, [{ ...task('A'), id: 'fixed-1' }]);
    await commitImport(todos, { batchId: 'b1', importerId: 'text', source: 'Text', rows });
    expect(await taskRepo.get('fixed-1')).toBeDefined();
  });

  it('rejects an empty selection', async () => {
    const rows = await buildPreview(todos, runtime, [task('A')]);
    rows[0]!.selected = false;
    await expect(
      commitImport(todos, { batchId: 'b1', importerId: 'text', source: 'Text', rows }),
    ).rejects.toMatchObject({ code: 'nothing-selected' });
  });

  it('undo removes untouched records and keeps edited ones', async () => {
    const batch = await importTasks(['A', 'B', 'C']);
    const [a, b] = batch.records[0]!.ids as [string, string, string];
    clock += 1000;
    await taskRepo.update(b, { done: true }); // edited after the import
    const result = await undoImport(todos, 'b1');
    expect(result).toEqual({ removed: 2, kept: 1 });
    expect((await taskRepo.active().toArray()).map((x) => x.id)).toEqual([b]);
    expect(await taskRepo.get(a)).toBeUndefined();
    expect((await listBatches('todos'))[0]).toMatchObject({ keptOnUndo: 1 });
    expect((await listBatches('todos'))[0]!.undoneAt).toBeDefined();
  });

  it('undo tombstones (so the removal syncs) and is idempotent', async () => {
    const batch = await importTasks(['A']);
    const id = batch.records[0]!.ids[0]!;
    await undoImport(todos, 'b1');
    const stored = await taskRepo.table.get(id);
    expect(stored?.deletedAt).not.toBeNull();
    expect(await undoImport(todos, 'b1')).toEqual({ removed: 0, kept: 0 });
    expect(await undoImport(todos, 'unknown')).toEqual({ removed: 0, kept: 0 });
  });

  it('does not touch records the user deleted meanwhile', async () => {
    const batch = await importTasks(['A', 'B']);
    await taskRepo.remove(batch.records[0]!.ids[0]!);
    expect(await undoImport(todos, 'b1')).toEqual({ removed: 1, kept: 0 });
  });

  it('lists batches per module, newest first', async () => {
    await importTasks(['A'], 'first');
    clock += 5000;
    await importTasks(['B'], 'second');
    expect((await listBatches('todos')).map((b) => b.id)).toEqual(['second', 'first']);
    expect(await listBatches('finance')).toEqual([]);
  });
});

describe('onboarding flag', () => {
  it('remembers per module that the wizard was handled', async () => {
    expect(await wasOnboardingHandled('todos')).toBe(false);
    await markOnboardingHandled('todos');
    expect(await wasOnboardingHandled('todos')).toBe(true);
    expect(await wasOnboardingHandled('finance')).toBe(false);
  });
});

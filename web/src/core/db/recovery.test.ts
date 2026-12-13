import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBackup, serializeBackup } from '@/core/backup/backup';
import { createRepo } from './repo';
import { tableName } from './schema';
import todos from '@/modules/todos/manifest';
import { createTestDb } from '@/test-utils';
import type { TaschenmesserDB } from './db';
import { keepBrokenCopy, restoreIntoFreshDb } from './recovery';

const dbs: TaschenmesserDB[] = [];
const mk = () => {
  const d = createTestDb();
  dbs.push(d);
  return d;
};
afterEach(async () => {
  for (const d of dbs.splice(0)) {
    d.close();
    await d.delete();
  }
});

const dump = { text: '{}', rows: 0, tables: 0, unreadable: [], readFailed: false };

const platform = (save: 'saved' | 'cancelled', kind: 'web' | 'desktop' = 'web') => {
  const saveFile = vi.fn(async (_req: { data: string | Uint8Array }) => save);
  const write = vi.fn(async (_path: string, _data: string | Uint8Array) => undefined);
  return { saveFile, files: { write }, fake: { kind, saveFile, files: { write } } as never };
};

async function backupText(): Promise<string> {
  const source = mk();
  const lists = createRepo(
    tableName('todos', 'list'),
    todos.dataSchema.collections.list!.schema,
    source,
  );
  await lists.create({ name: 'Einkauf', order: 0 } as never);
  return serializeBackup(await createBackup(source));
}

describe('recovery: restore a backup into a fresh database', () => {
  it('keeps a copy of the defective state, then restores', async () => {
    const text = await backupText();
    const broken = mk();
    await broken.table('todos_list').add({ id: 'old', name: 'Alt' });
    const p = platform('saved');
    const out = await restoreIntoFreshDb(text, undefined, { database: broken, platform: p.fake });
    expect(out).toMatchObject({ ok: true });
    expect(p.saveFile).toHaveBeenCalledOnce();
    expect(p.saveFile.mock.calls[0]![0].data).toContain('Alt');
    const names = (await broken.table('todos_list').toArray()).map((r: { name: string }) => r.name);
    expect(names).toEqual(['Einkauf']);
  });

  it('stops without touching anything when the user cancels the copy', async () => {
    const text = await backupText();
    const broken = mk();
    await broken.table('todos_list').add({ id: 'old', name: 'Alt' });
    const out = await restoreIntoFreshDb(text, undefined, {
      database: broken,
      platform: platform('cancelled').fake,
    });
    expect(out).toEqual({ ok: false, reason: 'cancelled' });
    expect(await broken.table('todos_list').count()).toBe(1);
  });

  it('checks the whole backup before anything is copied or deleted', async () => {
    const text = await backupText();
    const broken = mk();
    await broken.table('todos_list').add({ id: 'old', name: 'Alt' });
    const p = platform('saved');
    // The trial restore cannot run: the backup counts as not verified.
    const verify = {
      tableNames: ['todos_list'],
      createTempDb: () => {
        throw new Error('no temp db');
      },
    };
    expect(
      await restoreIntoFreshDb(text, undefined, {
        database: broken,
        platform: p.fake,
        verifyDeps: verify,
      }),
    ).toEqual({
      ok: false,
      reason: 'unverified',
    });
    expect(p.saveFile).not.toHaveBeenCalled();
    expect(await broken.table('todos_list').count()).toBe(1);
  });

  it('tells a full disk during the check apart from a bad file', async () => {
    const text = await backupText();
    const broken = mk();
    const verifyDeps = {
      tableNames: ['todos_list'],
      createTempDb: () => {
        const tmp = mk();
        (tmp as unknown as { transaction: () => never }).transaction = () => {
          throw new DOMException('full', 'QuotaExceededError');
        };
        return tmp;
      },
    };
    const p = platform('saved');
    expect(
      await restoreIntoFreshDb(text, undefined, { database: broken, platform: p.fake, verifyDeps }),
    ).toEqual({ ok: false, reason: 'storage-full' });
    expect(p.saveFile).not.toHaveBeenCalled();
  });

  it('read error: stops with "read-failed", goes on only when confirmed', async () => {
    const text = await backupText();
    const broken = mk();
    await broken.table('todos_list').add({ id: 'old', name: 'Alt' });
    const p = platform('saved');
    const real = indexedDB.open.bind(indexedDB);
    // Only the raw read of the broken database fails (the backup check opens its own database).
    const open = vi.spyOn(indexedDB, 'open').mockImplementation((name, version) => {
      if (name !== broken.name || version !== undefined) return real(name, version);
      const req = {} as IDBOpenDBRequest & { error: DOMException };
      queueMicrotask(() => {
        Object.defineProperty(req, 'error', { value: new DOMException('broken', 'UnknownError') });
        req.onerror?.(new Event('error'));
      });
      return req;
    });
    expect(
      await restoreIntoFreshDb(text, undefined, { database: broken, platform: p.fake }),
    ).toEqual({ ok: false, reason: 'read-failed', tables: [] });
    open.mockRestore();
    expect(await broken.table('todos_list').count()).toBe(1);
    const out = await restoreIntoFreshDb(text, undefined, {
      database: broken,
      platform: p.fake,
      withoutFullCopy: true,
    });
    expect(out).toMatchObject({ ok: true });
    expect(p.saveFile).not.toHaveBeenCalled();
  });

  it('rejects a file that is not a backup before anything happens', async () => {
    const broken = mk();
    await broken.table('todos_list').add({ id: 'old', name: 'Alt' });
    const p = platform('saved');
    expect(
      await restoreIntoFreshDb('{"nope":1}', undefined, { database: broken, platform: p.fake }),
    ).toEqual({
      ok: false,
      reason: 'unreadable',
    });
    expect(p.saveFile).not.toHaveBeenCalled();
    expect(await broken.table('todos_list').count()).toBe(1);
  });
});

describe('keepBrokenCopy', () => {
  it('writes to the data folder on native platforms', async () => {
    const p = platform('cancelled', 'desktop');
    expect(await keepBrokenCopy({ ...dump, rows: 3, tables: 1 }, p.fake)).toBe('kept');
    expect(p.files.write).toHaveBeenCalledOnce();
    expect(p.saveFile).not.toHaveBeenCalled();
  });
  it('needs nothing when nothing was readable', async () => {
    const p = platform('cancelled');
    expect(await keepBrokenCopy(dump, p.fake)).toBe('kept');
  });
  it('never counts a read error as "nothing to save"', async () => {
    const p = platform('saved');
    expect(await keepBrokenCopy({ ...dump, readFailed: true }, p.fake)).toBe('read-failed');
    expect(p.saveFile).not.toHaveBeenCalled();
  });
  it('saves a copy without the unreadable tables and says it is partial', async () => {
    const p = platform('saved');
    expect(await keepBrokenCopy({ ...dump, unreadable: ['todos_task'] }, p.fake)).toBe('partial');
    expect(p.saveFile).toHaveBeenCalledOnce();
  });
  it('names each copy by date and time, so a second copy never replaces the first', async () => {
    const p = platform('cancelled', 'desktop');
    await keepBrokenCopy({ ...dump, rows: 1 }, p.fake);
    expect(p.files.write.mock.calls[0]![0]).toMatch(
      /^backups\/nemo-defekte-datenbank-\d{8}-\d{6}\.json$/,
    );
  });
  it('reports a cancelled save', async () => {
    expect(await keepBrokenCopy({ ...dump, rows: 1 }, platform('cancelled').fake)).toBe(
      'cancelled',
    );
  });
});

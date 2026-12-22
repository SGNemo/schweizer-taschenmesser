import Dexie from 'dexie';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTestDb } from '@/test-utils';
import { TaschenmesserDB } from './db';
import { checkDb, dumpDb, repairDb, replaceWithEmptyDb } from './health';

const opened: TaschenmesserDB[] = [];
const mk = (name?: string) => {
  const d = name ? new TaschenmesserDB(name) : createTestDb();
  opened.push(d);
  return d;
};
afterEach(async () => {
  for (const d of opened.splice(0)) {
    d.close();
    await d.delete();
  }
});

/** A database written by a "newer app": plain IndexedDB with a version far above the app's. */
async function newerDatabase(name: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const req = indexedDB.open(name, 99999);
    req.onupgradeneeded = () => {
      const store = req.result.createObjectStore('todos_task', { keyPath: 'id' });
      store.put({ id: 'a', title: 'Brot kaufen' });
      req.result
        .createObjectStore('_secrets', { keyPath: 'key' })
        .put({ key: 'k', value: 'geheim' });
    };
    req.onsuccess = () => {
      req.result.close();
      resolve();
    };
    req.onerror = () => reject(req.error);
  });
}

describe('database health', () => {
  it('reports a healthy database as healthy', async () => {
    expect(await checkDb(mk())).toBeUndefined();
  });

  it('reads every table in one transaction when all is well', async () => {
    const d = mk();
    const tx = vi.spyOn(IDBDatabase.prototype, 'transaction'); // Dexie binds it while opening
    await d.open();
    tx.mockClear();
    expect(await checkDb(d)).toBeUndefined();
    expect(tx).toHaveBeenCalledTimes(1);
    expect([...(tx.mock.calls[0]![0] as string[])].sort()).toEqual(
      d.tables.map((t) => t.name).sort(),
    );
    tx.mockRestore();
  });

  it('names exactly the tables that cannot be read', async () => {
    const d = mk();
    await d.open();
    const real = IDBObjectStore.prototype.openCursor;
    const realGetAll = IDBObjectStore.prototype.getAll;
    const broken = (store: IDBObjectStore) => {
      if (store.name === 'todos_task') throw new DOMException('unreadable', 'DataError');
    };
    const cursor = vi.spyOn(IDBObjectStore.prototype, 'openCursor').mockImplementation(function (
      this: IDBObjectStore,
      ...args
    ) {
      broken(this);
      return real.apply(this, args);
    });
    const all = vi.spyOn(IDBObjectStore.prototype, 'getAll').mockImplementation(function (
      this: IDBObjectStore,
      ...args
    ) {
      broken(this);
      return realGetAll.apply(this, args as Parameters<typeof realGetAll>);
    });
    const problem = await checkDb(d);
    cursor.mockRestore();
    all.mockRestore();
    expect(problem).toMatchObject({ name: 'DataError', tables: ['todos_task'] });
  });

  it('detects a database from a newer version and never touches it in repair', async () => {
    const name = `newer-${Date.now()}`;
    await newerDatabase(name);
    const d = mk(name);
    d.close();
    vi.spyOn(d, 'open').mockRejectedValue(new Dexie.VersionError('stored version is newer'));
    const problem = await checkDb(d);
    expect(problem?.name).toBe('VersionError');
    expect((await repairDb(d))?.name).toBe('VersionError');
    // still there afterwards
    const dump = await dumpDb(name);
    expect(dump.rows).toBe(1);
  });

  it('dump keeps readable rows but never device secrets', async () => {
    const name = `dump-${Date.now()}`;
    await newerDatabase(name);
    const { text } = await dumpDb(name);
    expect(text).toContain('Brot kaufen');
    expect(text).not.toContain('geheim');
    expect(JSON.parse(text).format).toBe('nemo-broken-db-copy');
    mk(name); // deleted in afterEach
  });

  it('dump reports a database it could not open instead of "no rows"', async () => {
    const open = vi.spyOn(indexedDB, 'open').mockImplementation(() => {
      const req = {} as IDBOpenDBRequest & { error: DOMException };
      queueMicrotask(() => {
        Object.defineProperty(req, 'error', { value: new DOMException('broken', 'UnknownError') });
        req.onerror?.(new Event('error'));
      });
      return req;
    });
    const dump = await dumpDb('whatever');
    open.mockRestore();
    expect(dump).toMatchObject({ rows: 0, readFailed: true });
  });

  it('dump names tables it could not read', async () => {
    const name = `partial-${Date.now()}`;
    await newerDatabase(name);
    const tx = vi.spyOn(IDBDatabase.prototype, 'transaction').mockImplementation(() => {
      throw new DOMException('unreadable', 'DataError');
    });
    const dump = await dumpDb(name);
    tx.mockRestore();
    expect(dump).toMatchObject({ readFailed: false, rows: 0, unreadable: ['todos_task'] });
    expect(JSON.parse(dump.text).unreadable).toEqual(['todos_task']);
    mk(name);
  });

  it('replaces a broken database with an empty one that works', async () => {
    const name = `reset-${Date.now()}`;
    await newerDatabase(name);
    const d = mk(name);
    const open = vi
      .spyOn(d, 'open')
      .mockRejectedValueOnce(new Dexie.UpgradeError('cannot upgrade'));
    d.close();
    expect((await checkDb(d))?.name).toBe('UpgradeError');
    open.mockRestore();
    await replaceWithEmptyDb(d);
    expect(await checkDb(d)).toBeUndefined();
    expect(await d.table('todos_task').count()).toBe(0);
  });

  it('empties an unreadable table and reports healthy afterwards', async () => {
    const d = mk();
    await d.open();
    const broken = d.table('todos_task');
    // Unreadable until it is emptied, however often it is asked.
    const read = broken.limit.bind(broken);
    const empty = broken.clear.bind(broken);
    let corrupt = true;
    vi.spyOn(broken, 'limit').mockImplementation((n) => {
      if (corrupt) throw new Error('corrupt table');
      return read(n);
    });
    const clear = vi.spyOn(broken, 'clear').mockImplementation(() => {
      corrupt = false;
      return empty();
    });
    const problem = await checkDb(d);
    expect(problem).toMatchObject({ message: 'corrupt table', tables: ['todos_task'] });
    expect(await repairDb(d)).toBeUndefined();
    expect(clear).toHaveBeenCalledTimes(1);
  });
});

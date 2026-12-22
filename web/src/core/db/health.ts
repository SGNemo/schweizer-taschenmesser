/**
 * Start-up health of the local database and the recovery actions behind the recovery dialog
 * (`layout/RecoveryScreen.tsx`). Nothing here runs by itself except `checkDb`, which only reads.
 * Every destructive step is preceded by `dumpDb` (a copy of whatever is still readable).
 */
import Dexie from 'dexie';
import { db as defaultDb, type TaschenmesserDB } from './db';
import { readTransaction } from './tx';

/** Never part of the safety copy: device secrets and binary files. */
export const DUMP_EXCLUDED = new Set(['_secrets', '_blobs']);

export interface DbProblem {
  /** Dexie / DOM error name, e.g. `VersionError`. */
  name: string;
  message: string;
  /** Tables that exist but could not be read (the rest is fine). Empty when the open itself failed. */
  tables: string[];
}

const describe = (e: unknown): { name: string; message: string } =>
  e instanceof Error ? { name: e.name, message: e.message } : { name: 'Error', message: String(e) };

/** Reads one row of every table in one transaction: one round trip instead of one per table. */
async function everyTableReads(database: TaschenmesserDB): Promise<boolean> {
  try {
    await readTransaction(database, database.tables, () =>
      Promise.all(database.tables.map((table) => table.limit(1).toArray())),
    );
    return true;
  } catch {
    return false; // which table it was is found out one by one (`checkDb`)
  }
}

/**
 * Opens the database and reads one row of every table. `undefined` = healthy. The start waits for this, so all
 * tables are read together; only when that fails are they read one by one to name the broken ones.
 */
export async function checkDb(
  database: TaschenmesserDB = defaultDb,
): Promise<DbProblem | undefined> {
  try {
    if (!database.isOpen()) await database.open();
  } catch (e) {
    return { ...describe(e), tables: [] };
  }
  if (await everyTableReads(database)) return undefined;
  const bad: string[] = [];
  let first: { name: string; message: string } | undefined;
  for (const table of database.tables) {
    try {
      await table.limit(1).toArray();
    } catch (e) {
      bad.push(table.name);
      first ??= describe(e);
    }
  }
  return bad.length ? { ...first!, tables: bad } : undefined;
}

/**
 * Repairs what can be repaired: reopens the database and empties tables that cannot be read.
 * A database written by a newer app version (`VersionError`) is never touched. Returns what is
 * still wrong, `undefined` when the database is healthy now.
 */
export async function repairDb(
  database: TaschenmesserDB = defaultDb,
): Promise<DbProblem | undefined> {
  database.close();
  let problem = await checkDb(database);
  if (!problem) return undefined;
  if (problem.name === 'VersionError' || problem.tables.length === 0) return problem;
  for (const name of problem.tables) {
    try {
      await database.table(name).clear();
    } catch {
      // still unreadable: reported below
    }
  }
  problem = await checkDb(database);
  return problem;
}

type RawRows = Record<string, unknown[]>;

/** Reads every object store of the stored database with plain IndexedDB, independent of the app's schema. */
async function readRaw(
  name: string,
): Promise<{ version: number; stores: RawRows; unreadable: string[] }> {
  const idb = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(name);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('blocked'));
  });
  try {
    const stores: RawRows = {};
    const unreadable: string[] = [];
    for (const store of Array.from(idb.objectStoreNames)) {
      if (DUMP_EXCLUDED.has(store)) continue;
      try {
        stores[store] = await new Promise<unknown[]>((resolve, reject) => {
          const req = idb.transaction(store, 'readonly').objectStore(store).getAll();
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
      } catch {
        unreadable.push(store); // the dump says so, it never counts as an empty table
      }
    }
    return { version: idb.version, stores, unreadable };
  } finally {
    idb.close();
  }
}

export interface DumpResult {
  text: string;
  /** Rows saved. */
  rows: number;
  /** Tables saved. */
  tables: number;
  /** Tables that exist but could not be read: their rows are not in the copy. */
  unreadable: string[];
  /** The stored database could not be opened at all: the copy holds nothing, and nothing may be deleted. */
  readFailed: boolean;
}

/**
 * JSON copy of what is still readable in the stored database (for the user to keep). Contains user data: never
 * part of diagnostics. Read errors are reported (`readFailed`, `unreadable`), never turned into "no rows".
 */
export async function dumpDb(name: string = defaultDb.name): Promise<DumpResult> {
  let raw: { version: number; stores: RawRows; unreadable: string[] };
  let readFailed = false;
  try {
    raw = await readRaw(name);
  } catch {
    raw = { version: 0, stores: {}, unreadable: [] };
    readFailed = true;
  }
  const rows = Object.values(raw.stores).reduce((n, r) => n + r.length, 0);
  return {
    text: JSON.stringify(
      {
        format: 'nemo-broken-db-copy',
        version: 1,
        idbVersion: raw.version,
        tables: raw.stores,
        unreadable: raw.unreadable,
      },
      null,
      1,
    ),
    rows,
    tables: Object.keys(raw.stores).length,
    unreadable: raw.unreadable,
    readFailed,
  };
}

/** Deletes the stored database and opens a fresh, empty one. Only call after `dumpDb` was kept. */
export async function replaceWithEmptyDb(database: TaschenmesserDB = defaultDb): Promise<void> {
  database.close();
  await Dexie.delete(database.name);
  await database.open();
}

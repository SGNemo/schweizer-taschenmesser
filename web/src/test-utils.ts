import { TaschenmesserDB, db } from '@/core/db/db';

let counter = 0;
const created = new Set<TaschenmesserDB>();

/** Fresh, isolated database per test (fake-indexeddb); `resetDb()` deletes it again. */
export function createTestDb(): TaschenmesserDB {
  const d = new TaschenmesserDB(`test-${counter++}-${Math.random().toString(36).slice(2, 8)}`);
  created.add(d);
  return d;
}

/**
 * Empties every table of the app database and deletes the databases `createTestDb()` made.
 * The `node` test project (vitest.config.ts) calls it before every test file, so a file never
 * sees rows another file left behind. It deletes every `createTestDb()` database made so far.
 */
export async function resetDb(): Promise<void> {
  const stale = [...created];
  created.clear();
  await Promise.all(stale.map((d) => d.delete()));
  if (!db.isOpen()) await db.open();
  // One clear per table, no transaction: Dexie's typing of a transaction over every table is too deep for tsc.
  await Promise.all(db.tables.map((t) => t.clear()));
}

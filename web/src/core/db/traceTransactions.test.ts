import Dexie from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import { traceTransactions } from './db';

class TraceDB extends Dexie {
  constructor() {
    super('trace-test');
    this.version(1).stores({ items: 'id' });
  }
}
traceTransactions(TraceDB.prototype);

const database = new TraceDB();
// Dexie's transaction() overloads make inference explode on async scopes (see core/db/tx.ts).
const run = database.transaction.bind(database) as unknown as <R>(
  mode: 'rw',
  table: string,
  scope: () => Promise<R>,
) => Promise<R>;
afterEach(() => database.table('items').clear());

describe('traceTransactions (Dev-Preview)', () => {
  it('puts the opener stack on a failed transaction', async () => {
    const failed = await run('rw', 'items', async () => {
      throw new Error('boom');
    }).catch((e: unknown) => e as { txStack?: string; message: string });
    expect(failed.message).toBe('boom');
    expect(failed.txStack).toContain('transaction opened here');
    expect(failed.txStack).toContain('traceTransactions.test');
  });

  it('changes nothing for a transaction that succeeds', async () => {
    const out = await run('rw', 'items', async () => {
      await database.table('items').put({ id: 'a' });
      return database.table('items').count();
    });
    expect(out).toBe(1);
  });
});

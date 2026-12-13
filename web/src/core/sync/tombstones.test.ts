import { afterEach, describe, expect, it } from 'vitest';
import type { TaschenmesserDB } from '@/core/db/db';
import { createTestDb } from '@/test-utils';
import { purgeTombstones, TOMBSTONE_RETENTION_MS } from './tombstones';

const DAY = 24 * 3600_000;
const AT = 1_900_000_000_000;
const TABLE = 'notes_note';

const row = (id: string, deletedAt: number | null) => ({
  id,
  createdAt: 1,
  updatedAt: 1,
  deviceId: 'dev',
  deletedAt,
  _f: {},
});

let database: TaschenmesserDB;
afterEach(async () => {
  await database.delete();
});

describe('purgeTombstones paging', () => {
  it('purges old tombstones across several pages and keeps live, young and queued ones', async () => {
    database = createTestDb();
    const old = AT - TOMBSTONE_RETENTION_MS - DAY;
    const young = AT - DAY;
    await database.table(TABLE).bulkPut([
      row('n00', old),
      row('n01', null),
      row('n02', old),
      row('n03', young),
      row('n04', old),
      row('n05', old), // queued in the outbox
      row('n06', null),
      row('n07', old),
      row('n08', old),
      row('n09', young),
    ]);
    await database.table('_outbox').put({ collection: TABLE, id: 'n05', queuedAt: 1 });

    expect(await purgeTombstones(database, [TABLE], AT, TOMBSTONE_RETENTION_MS, 3)).toBe(5);
    const left = (await database.table(TABLE).toArray()).map((r) => r.id).sort();
    expect(left).toEqual(['n01', 'n03', 'n05', 'n06', 'n09']);
    expect(await purgeTombstones(database, [TABLE], AT, TOMBSTONE_RETENTION_MS, 3)).toBe(0);
  });
});

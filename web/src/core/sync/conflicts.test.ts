import { afterEach, describe, expect, it } from 'vitest';
import type { TaschenmesserDB } from '@/core/db/db';
import { createTestDb } from '@/test-utils';
import { purgeConflicts } from './conflicts';
import {
  MAX_CONFLICT_ROWS,
  OPEN_KEEP_MS,
  RESOLVED_KEEP_MS,
  type ConflictRow,
  type ConflictStatus,
} from './conflictLog';

const DAY = 24 * 3600_000;
const AT = 1_900_000_000_000;

const conflict = (at: number, status: ConflictStatus, recordId = 'r'): ConflictRow => ({
  at,
  collection: 'example_entry',
  recordId,
  field: 'title',
  kept: 'remote',
  keptValue: 'a',
  lostValue: 'b',
  lostHlc: 'l',
  keptHlc: 'k',
  remoteDevice: 'd',
  status,
});

let database: TaschenmesserDB;
afterEach(async () => {
  await database.delete();
});

describe('purgeConflicts', () => {
  it('drops open entries after 90 days and resolved ones after 30', async () => {
    database = createTestDb();
    const t = database.table<ConflictRow, number>('_conflicts');
    const ids = await t.bulkAdd(
      [
        conflict(AT - OPEN_KEEP_MS - DAY, 'open', 'open-ancient'),
        conflict(AT - 60 * DAY, 'open', 'open-mid'),
        conflict(AT - 5 * DAY, 'open', 'open-fresh'),
        conflict(AT - RESOLVED_KEEP_MS - DAY, 'dismissed', 'dismissed-old'),
        conflict(AT - RESOLVED_KEEP_MS - 2 * DAY, 'restored', 'restored-old'),
        conflict(AT - 10 * DAY, 'dismissed', 'dismissed-fresh'),
        conflict(AT - OPEN_KEEP_MS - 5 * DAY, 'restored', 'restored-ancient'),
      ],
      { allKeys: true },
    );
    expect(ids).toHaveLength(7);
    expect(await purgeConflicts(database, AT)).toBe(4);
    const left = (await t.toArray()).map((r) => r.recordId).sort();
    expect(left).toEqual(['dismissed-fresh', 'open-fresh', 'open-mid']);
  });

  it('keeps only the newest MAX_CONFLICT_ROWS fresh rows', async () => {
    database = createTestDb();
    const t = database.table<ConflictRow, number>('_conflicts');
    const total = MAX_CONFLICT_ROWS + 20;
    await t.bulkAdd(
      Array.from({ length: total }, (_, i) => conflict(AT - DAY + i, 'open', `r${i}`)),
    );
    expect(await purgeConflicts(database, AT)).toBe(20);
    const left = await t.toArray();
    expect(left).toHaveLength(MAX_CONFLICT_ROWS);
    expect(Math.min(...left.map((r) => r.at))).toBe(AT - DAY + 20);
  });
});

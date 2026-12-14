/**
 * Tombstone cleanup. Deleting a synced record keeps a row with `deletedAt` so the deletion reaches
 * other devices. Once it has been synced and is older than the retention period it is removed
 * locally. The retention is long on purpose: a device that was offline for longer than this could
 * bring a deleted record back, so the device list flags devices unseen for that long.
 *
 * Links (`_links`) whose carrying record was purged here are soft-deleted in the same run (`sweepPurged`):
 * the link's own tombstone syncs and is purged a retention period later, like any row.
 */
import { db as defaultDb, type TaschenmesserDB } from '@/core/db/db';
import { syncedTableNames } from '@/core/db/schema';
import { rwTransaction } from '@/core/db/tx';
import { LINKS_TABLE, sweepPurged } from '@/core/entitylinks/store';
import { allManifests } from '@/core/modules/registry';
import { now } from '@/core/time/now';
import type { SyncRow } from './ops';

export const TOMBSTONE_RETENTION_MS = 90 * 24 * 3600_000;

/** Rows read per step. Each step is its own short read, each purge its own short write: an edit never waits long. */
export const TOMBSTONE_PAGE = 500;

export async function purgeTombstones(
  database: TaschenmesserDB = defaultDb,
  tableNames: string[] = syncedTableNames(allManifests),
  at: number = now(),
  retentionMs: number = TOMBSTONE_RETENTION_MS,
  pageSize: number = TOMBSTONE_PAGE,
): Promise<number> {
  const cutoff = at - retentionMs;
  const isOld = (r: SyncRow | undefined): r is SyncRow =>
    !!r && r.deletedAt !== null && r.deletedAt < cutoff;
  let removed = 0;
  const purged = new Map<string, string[]>();
  const outbox = database.table('_outbox');
  for (const name of tableNames) {
    const table = database.table<SyncRow, string>(name);
    let after: string | undefined;
    for (;;) {
      // Read a page by primary key, outside any write lock.
      const page = await (
        after === undefined ? table.orderBy(':id') : table.where(':id').above(after)
      )
        .limit(pageSize)
        .toArray();
      if (page.length === 0) break;
      after = page[page.length - 1]!.id;
      const old = page.filter(isOld).map((r) => r.id);
      if (old.length > 0) {
        const purge = await rwTransaction(database, [table, outbox], async () => {
          // Checked again under the lock: a record restored or edited since the read stays.
          const rows = await table.bulkGet(old);
          // A tombstone that was not pushed yet must survive until the server has it.
          const queued = await outbox.bulkGet(old.map((id): [string, string] => [name, id]));
          const ids = old.filter((_id, i) => isOld(rows[i]) && !queued[i]);
          await table.bulkDelete(ids);
          return ids;
        });
        if (purge.length > 0) purged.set(name, [...(purged.get(name) ?? []), ...purge]);
        removed += purge.length;
      }
      if (page.length < pageSize) break;
    }
  }
  // After the purge, outside its transactions: the links the purged records carried become tombstones.
  if (tableNames.includes(LINKS_TABLE)) await sweepPurged(purged, database);
  return removed;
}

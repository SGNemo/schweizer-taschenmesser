/** Batch bookkeeping, the write step and "Import rückgängig machen". Local only (`_imports`). */
import { useLiveQuery } from 'dexie-react-hooks';
import { db as defaultDb, type TaschenmesserDB } from '@/core/db/db';
import { createCollectionRepo, type ImportDates, untouchedSinceCreated } from '@/core/db/repo';
import { bulkWrite } from '@/core/modules/sharedQuery';
import type { AiActionHandler, ModuleManifest } from '@/core/modules/types';
import { now } from '@/core/time/now';
import { ImportError } from './plan';
import { deepEqual } from '@/core/db/util';
import type { BatchStatus, BatchUpdate, ImportBatch, PreviewRow, WriteCounts } from './types';

const table = (database: TaschenmesserDB) => database.table<ImportBatch, string>('_imports');

export function newBatchId(): string {
  return crypto.randomUUID().replaceAll('-', '').slice(0, 12);
}

/**
 * Writes the ticked rows of the preview – one `createMany` per collection, then the changes of
 * existing records – and records the batch. Ids are `imp-<batch>-<n>` unless the candidate fixes
 * one, so a repeated commit is idempotent. A change is skipped (and counted as conflict) when the
 * record was edited since the preview, so nothing is overwritten silently. A `restore` row brings a
 * deleted record back; a `deferred` row is left to the importer's `afterCommit`. `written` counts what
 * really happened – never a skipped row.
 */
/** From this many rows on, a commit is a bulk write (`bulkWrite`). */
const BULK_ROWS = 50;

export function commitImport(
  manifest: ModuleManifest,
  args: {
    batchId: string;
    importerId: string;
    source: string;
    rows: PreviewRow[];
    /** Fields of an existing (pending) batch row to keep. */
    base?: Partial<ImportBatch>;
    /** Module logic for updates that carry `update.via` (assistant transitions). */
    handlers?: Record<string, AiActionHandler>;
  },
  database: TaschenmesserDB = defaultDb,
): Promise<ImportBatch> {
  // A big import writes many rows in several writes: the open page's shared queries run once at the end. A small one
  // (the assistant, one bank line) re-runs only the queries of the tables it writes, as before.
  return args.rows.length > BULK_ROWS
    ? bulkWrite(() => writeImport(manifest, args, database))
    : writeImport(manifest, args, database);
}

async function writeImport(
  manifest: ModuleManifest,
  args: Parameters<typeof commitImport>[1],
  database: TaschenmesserDB,
): Promise<ImportBatch> {
  // A row whose `dependsOn` partner is not written would point at nothing (a task of a skipped new
  // list); along the whole chain (a subtask whose parent is left out because of its list).
  let chosen = args.rows.filter((r) => r.selected && !r.invalid);
  for (let size = -1; size !== chosen.length;) {
    size = chosen.length;
    const ids = new Set(chosen.map((r) => r.candidate.id));
    chosen = chosen.filter((r) => !r.candidate.dependsOn || ids.has(r.candidate.dependsOn));
  }
  if (chosen.length === 0) throw new ImportError('nothing-selected');

  const byCollection = new Map<
    string,
    { data: Record<string, unknown>; id: string; at?: ImportDates }[]
  >();
  const changes = chosen.filter((r) => r.candidate.update && r.candidate.id);
  const removals = chosen.filter((r) => r.candidate.remove && r.candidate.id);
  const restoring = chosen.filter(
    (r) => r.candidate.restore && r.candidate.id && !r.candidate.update && !r.candidate.deferred,
  );
  const deferred = chosen.filter((r) => r.candidate.deferred).length;
  chosen.forEach((row, n) => {
    if (row.candidate.update || row.candidate.remove || row.candidate.deferred) return;
    if (row.candidate.restore && row.candidate.id) return;
    const list = byCollection.get(row.candidate.collection) ?? [];
    list.push({
      data: row.candidate.data,
      id: row.candidate.id ?? `imp-${args.batchId}-${n}`,
      ...(row.candidate.dates ? { at: row.candidate.dates } : {}),
    });
    byCollection.set(row.candidate.collection, list);
  });

  const records: ImportBatch['records'] = [];
  const updates: BatchUpdate[] = [];
  let conflicts = 0;
  const deletes: NonNullable<ImportBatch['deletes']> = [];
  const restores: NonNullable<ImportBatch['restores']> = [];
  let plannedCreates = 0;

  // The batch row is written first, with the ids about to be created (only those that do not exist
  // yet), so an import cut off half way (tab closed) can still be undone; it is completed below.
  // Cut off, it counts the planned records, and changes/removals (recorded at the end) are not in it.
  const before = await table(database).get(args.batchId);
  const planned: ImportBatch['records'] = [];
  for (const [collection, items] of byCollection) {
    if (!manifest.dataSchema.collections[collection]) throw new ImportError('unknown-collection');
    const repo = createCollectionRepo(manifest, collection, database);
    const existing = await repo.table.bulkGet(items.map((i) => i.id));
    planned.push({ collection, ids: items.filter((_, i) => !existing[i]).map((i) => i.id) });
  }
  const startedAt = now();
  await table(database).put({
    ...args.base,
    id: args.batchId,
    moduleId: manifest.id,
    importerId: args.importerId,
    source: args.source,
    createdAt: args.base?.createdAt ?? startedAt,
    committedAt: startedAt,
    records: planned,
    status: 'committed',
    rows: undefined,
  });

  // A failure half way must not leave a half import: what this call wrote is taken back again.
  try {
    await writeAll();
  } catch (e) {
    for (const { collection, ids } of records) {
      await createCollectionRepo(manifest, collection, database)
        .removeMany(ids)
        .catch(() => {});
    }
    for (const { collection, id } of restores)
      await createCollectionRepo(manifest, collection, database)
        .remove(id)
        .catch(() => {});
    // Changes already applied go back to their previous values (through their handler when they have one).
    for (const change of updates) {
      const handler = change.via ? args.handlers?.[change.via] : undefined;
      await (
        handler?.revert
          ? handler.revert(change.id, change.before)
          : createCollectionRepo(manifest, change.collection, database).update(
              change.id,
              change.before,
            )
      ).catch(() => {});
    }
    if (before) await table(database).put(before);
    else await table(database).delete(args.batchId);
    throw e;
  }

  async function writeAll() {
    for (const [collection, items] of byCollection) {
      const def = manifest.dataSchema.collections[collection];
      if (!def) throw new ImportError('unknown-collection');
      const repo = createCollectionRepo(manifest, collection, database);
      const written = await repo.createMany(items);
      plannedCreates += items.length;
      records.push({ collection, ids: written.map((r) => r.id) });
    }

    // A deleted record comes back with the imported values (one record per bank reference, never a second one).
    for (const row of restoring) {
      const { collection } = row.candidate;
      if (!manifest.dataSchema.collections[collection]) throw new ImportError('unknown-collection');
      const repo = createCollectionRepo(manifest, collection, database);
      const current = await repo.table.get(row.candidate.id!);
      if (!current || current.deletedAt === null) {
        conflicts++;
        continue;
      }
      await repo.restore(current.id);
      // Recorded before the values are written: a failure in between still deletes it again below.
      restores.push({ collection, id: current.id, after: row.candidate.data });
      await repo.update(current.id, row.candidate.data);
    }

    for (const row of changes) {
      const { collection } = row.candidate;
      const { before, after } = row.candidate.update!;
      if (!manifest.dataSchema.collections[collection]) throw new ImportError('unknown-collection');
      const repo = createCollectionRepo(manifest, collection, database);
      const current = await repo.get(row.candidate.id!);
      const unchanged =
        current !== undefined && Object.keys(before).every((k) => deepEqual(current[k], before[k]));
      if (!unchanged) {
        conflicts++;
        continue;
      }
      const via = row.candidate.update!.via;
      const handler = via ? args.handlers?.[via] : undefined;
      if (handler) await handler.apply(current.id, after);
      else await repo.update(current.id, after);
      updates.push({ collection, id: current.id, before, after, ...(via ? { via } : {}) });
    }

    for (const row of removals) {
      const { collection } = row.candidate;
      if (!manifest.dataSchema.collections[collection]) throw new ImportError('unknown-collection');
      const repo = createCollectionRepo(manifest, collection, database);
      const current = await repo.get(row.candidate.id!);
      const before = row.candidate.remove!.before;
      const unchanged =
        current !== undefined && Object.keys(before).every((k) => deepEqual(current[k], before[k]));
      if (!unchanged) {
        conflicts++;
        continue;
      }
      await repo.remove(current.id);
      deletes.push({ collection, id: current.id });
    }
  }

  const created = records.reduce((n, r) => n + r.ids.length, 0);
  const written: WriteCounts = {
    created,
    updated: updates.length,
    restored: restores.length,
    skipped: plannedCreates - created + conflicts + deferred,
  };
  const at = now();
  const batch: ImportBatch = {
    ...args.base,
    id: args.batchId,
    moduleId: manifest.id,
    importerId: args.importerId,
    source: args.source,
    createdAt: args.base?.createdAt ?? at,
    committedAt: at,
    records,
    ...(args.base?.report
      ? {
          report: {
            ...args.base.report,
            imported: created + updates.length + deletes.length + restores.length,
          },
        }
      : {}),
    status: 'committed',
    rows: undefined,
    ...(updates.length > 0 ? { updates } : {}),
    ...(deletes.length > 0 ? { deletes } : {}),
    ...(restores.length > 0 ? { restores } : {}),
    ...(conflicts > 0 ? { conflicts } : {}),
    written,
  };
  await table(database).put(batch);
  return batch;
}

export function countRecords(batch: ImportBatch): number {
  return (
    batch.records.reduce((n, r) => n + r.ids.length, 0) +
    (batch.updates?.length ?? 0) +
    (batch.restores?.length ?? 0) +
    (batch.deletes?.length ?? 0)
  );
}

export const batchStatus = (batch: ImportBatch): BatchStatus =>
  batch.status ?? (batch.undoneAt ? 'undone' : 'committed');

/**
 * Removes what the batch created – but only records nobody has touched since (the rule, which
 * ignores imported dates: `untouchedSinceCreated`) – and restores the previous values of records
 * it changed, if they still hold the imported values. Edited records stay; their number is
 * reported. Deletions are tombstones and sync.
 */
export async function undoImport(
  manifest: ModuleManifest,
  batchId: string,
  database: TaschenmesserDB = defaultDb,
  handlers?: Record<string, AiActionHandler>,
): Promise<{ removed: number; kept: number }> {
  const batch = await table(database).get(batchId);
  if (!batch || batchStatus(batch) !== 'committed') return { removed: 0, kept: 0 };
  let removed = 0;
  let kept = 0;
  /** Ids of created or restored records this undo really deleted (a record edited since is kept). */
  const undoneIds: string[] = [];
  for (const { collection, ids } of batch.records) {
    const def = manifest.dataSchema.collections[collection];
    if (!def) continue;
    const repo = createCollectionRepo(manifest, collection, database);
    const rows = await repo.table.bulkGet(ids);
    const untouched: string[] = [];
    for (const row of rows) {
      if (!row || row.deletedAt !== null) continue; // gone already
      if (untouchedSinceCreated(row)) untouched.push(row.id);
      else kept++;
    }
    await repo.removeMany(untouched);
    removed += untouched.length;
    undoneIds.push(...untouched);
  }
  for (const change of batch.updates ?? []) {
    if (!manifest.dataSchema.collections[change.collection]) continue;
    const repo = createCollectionRepo(manifest, change.collection, database);
    const current = await repo.get(change.id);
    const still =
      current !== undefined &&
      Object.keys(change.after).every((k) => deepEqual(current[k], change.after[k]));
    if (!still) {
      kept++;
      continue;
    }
    const handler = change.via ? handlers?.[change.via] : undefined;
    if (handler?.revert) await handler.revert(change.id, change.before);
    else await repo.update(change.id, change.before);
    removed++;
  }
  // A record the batch brought back is deleted again, unless it was edited since.
  for (const back of batch.restores ?? []) {
    if (!manifest.dataSchema.collections[back.collection]) continue;
    const repo = createCollectionRepo(manifest, back.collection, database);
    const current = await repo.get(back.id);
    if (!current) continue;
    if (!Object.keys(back.after).every((k) => deepEqual(current[k], back.after[k]))) {
      kept++;
      continue;
    }
    await repo.remove(back.id);
    undoneIds.push(back.id);
    removed++;
  }
  for (const gone of batch.deletes ?? []) {
    if (!manifest.dataSchema.collections[gone.collection]) continue;
    const repo = createCollectionRepo(manifest, gone.collection, database);
    await repo.restore(gone.id);
    removed++;
  }
  await table(database).update(batchId, {
    undoneAt: now(),
    keptOnUndo: kept,
    status: 'undone',
    undoneIds,
  });
  return { removed, kept };
}

export async function listBatches(
  moduleId: string,
  database: TaschenmesserDB = defaultDb,
): Promise<ImportBatch[]> {
  const all = await table(database).where('moduleId').equals(moduleId).toArray();
  // Waiting and rejected API batches are not imports (yet); they have their own place.
  return all
    .filter((b) => ['committed', 'undone'].includes(batchStatus(b)))
    .sort((a, b) => b.createdAt - a.createdAt);
}

/** Live list for the wizard ("Zuletzt importiert"). */
export function useImportBatches(moduleId: string): ImportBatch[] | undefined {
  return useLiveQuery(() => listBatches(moduleId), [moduleId]);
}

/* ---- "Don't offer the wizard again" flag, per device ---- */

const seenKey = (moduleId: string) => `onboarding.${moduleId}`;
const meta = (database: TaschenmesserDB) =>
  database.table<{ key: string; value: unknown }, string>('_meta');

export async function markOnboardingHandled(
  moduleId: string,
  database: TaschenmesserDB = defaultDb,
): Promise<void> {
  await meta(database).put({ key: seenKey(moduleId), value: now() });
}

export async function wasOnboardingHandled(
  moduleId: string,
  database: TaschenmesserDB = defaultDb,
): Promise<boolean> {
  return (await meta(database).get(seenKey(moduleId))) !== undefined;
}

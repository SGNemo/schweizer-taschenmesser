import { db as defaultDb, type TaschenmesserDB } from '@/core/db/db';
import { createCollectionRepo } from '@/core/db/repo';
import { isQuotaError } from '@/core/db/storageAlerts';
import type { ModuleContext, ModuleManifest } from './types';

const versionKey = (id: string) => `moduleVersion.${id}`;

/** Dexie/IndexedDB errors about the database, not about one record. */
const STORAGE_FAILURES = new Set([
  'DatabaseClosedError',
  'InvalidStateError',
  'ReadOnlyError',
  'MissingAPIError',
  'OpenFailedError',
  'VersionChangeError',
  'AbortError',
  'TimeoutError',
  'UnknownError',
]);
const isStorageFailure = (e: unknown): boolean =>
  isQuotaError(e) || (e instanceof Error && STORAGE_FAILURES.has(e.name));

/**
 * Runs pending data migrations. The installed version is device-local (`_meta`), because
 * every device migrates its own copy of the data; field-level LWW keeps the results convergent.
 * A module seen for the first time is considered current (nothing to migrate).
 *
 * A record a step cannot migrate (its patch throws or fails the schema, e.g. an old row that breaks a newer rule)
 * is logged by id (never its values) and skipped, also by the later steps of this run, so one bad row never
 * blocks the start. The version is still recorded: steps run once (`ModuleManifest.migrations`), and a skipped
 * row stays as it was, editable like any other. A storage failure (full, closed) stops the run with the version
 * kept, so the steps start again later over rows already patched: they must be idempotent. Resolves the number of skipped records.
 */
export async function runMigrations(
  manifest: ModuleManifest,
  database: TaschenmesserDB = defaultDb,
): Promise<{ skipped: number }> {
  const meta = database.table<{ key: string; value: number }, string>('_meta');
  const row = await meta.get(versionKey(manifest.id));
  const installed = row?.value ?? manifest.version;

  const pending = Object.keys(manifest.migrations)
    .map(Number)
    .filter((v) => v > installed && v <= manifest.version)
    .sort((a, b) => a - b);

  const skippedIds = new Set<string>();
  const ctx: ModuleContext = {
    moduleId: manifest.id,
    async forEachRecord(collection, fn) {
      const def = manifest.dataSchema.collections[collection];
      if (!def) throw new Error(`Unknown collection "${collection}" in module "${manifest.id}"`);
      const repo = createCollectionRepo(manifest, collection, database);
      for (const rec of await repo.active().toArray()) {
        if (skippedIds.has(`${collection}/${rec.id}`)) continue;
        try {
          const patch = fn(rec as unknown as Record<string, unknown>);
          if (patch) await repo.update(rec.id, patch);
        } catch (e) {
          // The storage itself failed (full, closed, upgraded elsewhere): no row is at fault, so the whole run
          // fails and the version stays for the next start.
          if (isStorageFailure(e)) throw e;
          skippedIds.add(`${collection}/${rec.id}`);
          // Ids and the error name only: never field values (they are user data).
          console.warn(
            `[migrate] ${manifest.id}/${collection} ${rec.id} skipped:`,
            e instanceof Error ? e.name : 'Error',
          );
        }
      }
    },
  };

  for (const v of pending) await manifest.migrations[v]!(ctx);
  if (row?.value !== manifest.version) {
    await meta.put({ key: versionKey(manifest.id), value: manifest.version });
  }
  return { skipped: skippedIds.size };
}

import { db as defaultDb, type TaschenmesserDB } from '@/core/db/db';
import { createCollectionRepo } from '@/core/db/repo';
import type { ModuleContext, ModuleManifest } from './types';

const versionKey = (id: string) => `moduleVersion.${id}`;

/**
 * Runs pending data migrations. The installed version is device-local (`_meta`), because
 * every device migrates its own copy of the data; field-level LWW keeps the results convergent.
 * A module seen for the first time is considered current (nothing to migrate).
 *
 * A record the step cannot migrate (its patch throws or fails the schema, e.g. an old row that breaks a newer
 * rule) is logged by id and skipped, so one bad row never blocks the start. The version is then kept, so the
 * steps run again at the next start (they are idempotent) and pick the row up once it was fixed. Resolves the
 * number of skipped records.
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

  let skipped = 0;
  const ctx: ModuleContext = {
    moduleId: manifest.id,
    async forEachRecord(collection, fn) {
      const def = manifest.dataSchema.collections[collection];
      if (!def) throw new Error(`Unknown collection "${collection}" in module "${manifest.id}"`);
      const repo = createCollectionRepo(manifest, collection, database);
      for (const rec of await repo.active().toArray()) {
        try {
          const patch = fn(rec as unknown as Record<string, unknown>);
          if (patch) await repo.update(rec.id, patch);
        } catch (e) {
          skipped++;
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
  if (skipped === 0 && row?.value !== manifest.version) {
    await meta.put({ key: versionKey(manifest.id), value: manifest.version });
  }
  return { skipped };
}

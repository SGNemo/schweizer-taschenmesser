import type { ModuleManifest } from '@/core/modules/types';

/** System tables. `synced` ones use the record envelope and travel through sync. */
export const SYSTEM_TABLES = {
  _meta: { stores: 'key', synced: false },
  _outbox: { stores: '[collection+id], queuedAt', synced: false },
  _secrets: { stores: 'key', synced: false },
  /** Binary files (vault documents). Local only: never synced, not part of the JSON backup. */
  _blobs: { stores: 'key', synced: false },
  /** Assistant: validated structured queries by question (never results). */
  _aiCache: { stores: 'key, createdAt', synced: false },
  /** Assistant: one row per model call or cache hit (token accounting). */
  _aiUsage: { stores: '++id, at', synced: false },
  /** Start-data wizard: one row per import batch (basis of "Import rückgängig machen"). Local only. */
  _imports: { stores: 'id, createdAt, moduleId', synced: false },
  /** Sync conflicts where last-write-wins overwrote a value (kept for review/restore). Local only. */
  _conflicts: { stores: '++id, at, status', synced: false },
  /** Registry of generated test data (Dev-Preview only writes it); sync and backup skip these rows. */
  _seeds: { stores: 'id, batchId, table', synced: false },
  /** Automations: one row per rule run (also dry runs and skips); the log and the basis of "Rückgängig". Local only. */
  _automationLog: { stores: '++id, at, ruleId, groupId', synced: false },
  _settings: { stores: 'id, updatedAt', synced: true },
  _modules: { stores: 'id, updatedAt', synced: true },
  /**
   * Links between entities of different modules, one row per link (`core/entitylinks`, its only writer
   * and reader). The id is a hash – a record id travels in clear – and both refs are values.
   */
  _links: { stores: 'id, updatedAt, fromKey, toKey', synced: true },
  /**
   * Training examples of the AI entry stage (`core/ai/training`, its only writer and reader): the user's
   * own data, synced and in the backup, never shared, never in a data API, never sent to a cloud model.
   */
  _aiTraining: { stores: 'id, updatedAt', synced: true },
  /**
   * "Später" entries of notifications, one row per entry (`core/notifications/snooze.ts`, its only writer
   * and reader). Rows, not an array: two devices that snooze at once both keep their entry.
   */
  _snoozes: { stores: 'id, updatedAt', synced: true },
} as const;

export type SystemTableName = keyof typeof SYSTEM_TABLES;

const ID_RE = /^[a-z][a-z0-9]*$/;
const COLLECTION_RE = /^[a-z][a-zA-Z0-9]*$/;

export function tableName(moduleId: string, collection: string): string {
  return `${moduleId}_${collection}`;
}

/** Derive Dexie `stores()` definitions from module manifests (plus system tables). */
export function buildStores(manifests: readonly ModuleManifest[]): Record<string, string> {
  const stores: Record<string, string> = {};
  for (const [name, def] of Object.entries(SYSTEM_TABLES)) stores[name] = def.stores;
  for (const m of manifests) {
    if (!ID_RE.test(m.id)) throw new Error(`Invalid module id "${m.id}"`);
    for (const [collection, def] of Object.entries(m.dataSchema.collections)) {
      if (!COLLECTION_RE.test(collection)) {
        throw new Error(`Invalid collection name "${collection}" in module "${m.id}"`);
      }
      const indexes = [...new Set(['id', 'updatedAt', ...def.indexes])];
      stores[tableName(m.id, collection)] = indexes.join(', ');
    }
  }
  // Stable key order → stable snapshot.
  return Object.fromEntries(Object.entries(stores).sort(([a], [b]) => a.localeCompare(b)));
}

/** Tables of `personal` collections (`CollectionDef.personal`): never shared with someone else, never counted. */
export function personalTableNames(manifests: readonly ModuleManifest[]): Set<string> {
  return new Set(
    manifests.flatMap((m) =>
      Object.entries(m.dataSchema.collections)
        .filter(([, def]) => def.personal)
        .map(([collection]) => tableName(m.id, collection)),
    ),
  );
}

/** Tables whose records travel through sync (module collections plus the synced system tables). */
export function syncedTableNames(manifests: readonly ModuleManifest[]): string[] {
  const local = new Set(
    manifests.flatMap((m) =>
      Object.entries(m.dataSchema.collections)
        .filter(([, def]) => def.local)
        .map(([collection]) => tableName(m.id, collection)),
    ),
  );
  return Object.keys(buildStores(manifests)).filter((name) => {
    if (local.has(name)) return false;
    const system = SYSTEM_TABLES[name as SystemTableName];
    return system ? system.synced : true;
  });
}

/** `_settings` id prefix of a device's module version row (`core/modules/deviceVersions.ts`). */
export const DEVICE_ROW_PREFIX = 'device.';

/**
 * A device's version row: history, not state of the person. `device.` is a reserved `_settings` scope prefix (no
 * settings scope may start with it): a replace restore merges these rows, the fresh-start check ignores them. Here
 * (not in `deviceVersions.ts`) so the start path needs no extra module.
 */
export const isDeviceVersionRow = (table: string, id: string): boolean =>
  table === '_settings' && id.startsWith(DEVICE_ROW_PREFIX);

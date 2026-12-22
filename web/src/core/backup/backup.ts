import { z } from 'zod';
import { db as defaultDb, type TaschenmesserDB } from '@/core/db/db';
import { formatHlc, HLC_RE, isHlcTooFarAhead } from '@/core/db/hlc';
import { now, toDateString } from '@/core/time/now';
import { syncedTableNames } from '@/core/db/schema';
import { allManifests } from '@/core/modules/registry';
import type { StorageAdapter } from '@/core/storage/types';
import type { SyncRow } from '@/core/sync/ops';
import { MAX_ID_LENGTH } from '@/core/sync/limits';
import { applyBackup } from './apply';
import type { DroppedModule } from './dropped';
import { seededIdsOfTable } from '@/core/seed/guard';
import { aboutInfoNow } from '@/core/about/info';
import { readOrigin, type BackupOrigin } from './origin';

export const BACKUP_FORMAT = 'taschenmesser-backup';
export const BACKUP_VERSION = 1;

/** A backup file larger than this (as text) is refused before it is parsed. A real backup is a few MB. */
export const MAX_BACKUP_CHARS = 64 * 1024 * 1024;

/** What a row must have for the file to count as a backup at all (a failure here refuses the whole file). */
const coreRowSchema = z.looseObject({
  id: z.string().min(1),
  deletedAt: z.number().nullable(),
  _f: z.record(z.string().min(1), z.string().regex(HLC_RE)),
});

/** Further envelope checks: a row that fails them is skipped and counted, the rest is still restored. */
// The id within the sync store's bound (`core/sync/limits.ts`): a record id is never edited, so a
// restored row beyond it could never be uploaded.
const extraRowSchema = z.looseObject({
  id: z.string().max(MAX_ID_LENGTH),
  createdAt: z.number().finite().optional(),
  updatedAt: z.number().finite().optional(),
  deviceId: z.string().max(200).optional(),
});

const backupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.number().int().min(1),
  exportedAt: z.string(),
  tables: z.record(z.string(), z.array(z.unknown())),
});

export interface Backup extends BackupOrigin {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  /** Raw rows including tombstones and per-field stamps. */
  tables: Record<string, SyncRow[]>;
}

export type ParseResult =
  | { ok: true; backup: Backup; skippedRows: number }
  | { ok: false; reason: 'not-json' | 'wrong-format' | 'newer-version' | 'invalid' };

export type ImportMode = 'merge' | 'replace';

export interface ImportSummary {
  /** Records written from the backup. */
  records: number;
  /** Records deleted because the backup does not contain them (replace only). */
  removed: number;
  /** Tables in the file that this app version does not know. */
  skippedTables: number;
  /** Those tables by module, only modules with entries (`dropped.ts`). */
  dropped: DroppedModule[];
}

/**
 * Snapshot of all synced data (module data, module states, settings). Device-local data such as
 * the sync token, the encryption key or an API key is never included.
 */
export async function createBackup(
  database: TaschenmesserDB = defaultDb,
  tableNames: string[] = syncedTableNames(allManifests),
  exportedAt: Date = new Date(now()),
): Promise<Backup> {
  const tables: Record<string, SyncRow[]> = {};
  for (const name of tableNames) {
    const rows = await database.table<SyncRow, string>(name).toArray();
    // Generated test data never goes into a backup.
    const seeded = await seededIdsOfTable(database, name);
    tables[name] = seeded.size > 0 ? rows.filter((r) => !seeded.has(r.id)) : rows;
  }
  const appVersion = aboutInfoNow().version;
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: exportedAt.toISOString(),
    ...(appVersion ? { appVersion } : {}),
    schemaVersion: database.verno,
    moduleVersions: Object.fromEntries(allManifests.map((m) => [m.id, m.version])),
    tables,
  };
}

export const serializeBackup = (backup: Backup): string => JSON.stringify(backup);

/** Stamps beyond the drift bound, set to the current time (same device id), so they cannot block later edits. */
function clampFutureStamps(f: Record<string, string>): Record<string, string> {
  const at = now();
  return Object.fromEntries(
    Object.entries(f).map(([field, stamp]) => [
      field,
      isHlcTooFarAhead(stamp, at) ? formatHlc(at, 0, stamp.slice(19)) : stamp,
    ]),
  );
}

/** Rows and the tables that actually hold rows (a backup lists every table, most of them empty). */
export function backupCounts(backup: Pick<Backup, 'tables'>): { records: number; tables: number } {
  const filled = Object.values(backup.tables).filter((rows) => rows.length > 0);
  return { records: filled.reduce((n, rows) => n + rows.length, 0), tables: filled.length };
}

export function backupFileName(date: Date = new Date(now())): string {
  return `nemo-backup-${toDateString(date)}.json`;
}

export function parseBackup(text: string): ParseResult {
  if (text.length > MAX_BACKUP_CHARS) return { ok: false, reason: 'invalid' };
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'not-json' };
  }
  if (
    typeof json !== 'object' ||
    json === null ||
    (json as { format?: unknown }).format !== BACKUP_FORMAT
  ) {
    return { ok: false, reason: 'wrong-format' };
  }
  const version = (json as { version?: unknown }).version;
  if (typeof version === 'number' && version > BACKUP_VERSION)
    return { ok: false, reason: 'newer-version' };
  const parsed = backupSchema.safeParse(json);
  if (!parsed.success) return { ok: false, reason: 'invalid' };
  const tables: Record<string, SyncRow[]> = {};
  let skippedRows = 0;
  for (const [name, rows] of Object.entries(parsed.data.tables)) {
    const good: SyncRow[] = [];
    for (const row of rows) {
      const core = coreRowSchema.safeParse(row);
      if (!core.success) return { ok: false, reason: 'invalid' };
      if (!extraRowSchema.safeParse(row).success) {
        skippedRows++;
        continue;
      }
      // R5: a field stamped beyond the sync drift bound would win against every later edit on all
      // devices and stall sync. The row is kept (a clock running ahead must not cost data); its
      // stamp is pulled back to now, so a later edit anywhere wins again.
      good.push({ ...core.data, _f: clampFutureStamps(core.data._f) } as unknown as SyncRow);
    }
    tables[name] = good;
  }
  const { format, exportedAt } = parsed.data;
  return {
    ok: true,
    backup: { format, version: parsed.data.version, exportedAt, ...readOrigin(json), tables },
    skippedRows,
  };
}

/**
 * Restores a backup – in one transaction, so a failure leaves the data untouched (see `apply.ts`).
 *  - merge:   field-level last-write-wins against the current data (same rule as sync), nothing is
 *             deleted. Everything that changed is queued for sync.
 *  - replace: the backup becomes the truth. Records that are not in the backup are deleted
 *             (tombstones) and every backup record is written as a fresh edit, so the restore also
 *             wins against other devices when sync pushes it. Tables missing from the file are kept.
 *
 * `_storage` is only kept so that existing callers keep compiling; the import no longer goes
 * through the storage adapter.
 */
export async function importBackup(
  backup: Backup,
  mode: ImportMode,
  database: TaschenmesserDB = defaultDb,
  tableNames: string[] = syncedTableNames(allManifests),
  _storage?: StorageAdapter,
): Promise<ImportSummary> {
  void _storage;
  return applyBackup(backup, mode, database, tableNames);
}

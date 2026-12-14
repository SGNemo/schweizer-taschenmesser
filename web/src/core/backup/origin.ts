import { z } from 'zod';
import { db as defaultDb } from '@/core/db/db';
import { allManifests } from '@/core/modules/registry';

/**
 * Where a backup file came from (`docs/features/data-versions.md`, "Who wrote a field"). Additive and optional: files
 * of older apps have none, and released parsers strip them (`z.object`), so the format `version` stays 1.
 */
export interface BackupOrigin {
  /** App version that wrote the file (`1.4.0`). */
  appVersion?: string;
  /** Its Dexie schema version. */
  schemaVersion?: number;
  /** Its module versions (`ModuleManifest.version`), all known modules. */
  moduleVersions?: Record<string, number>;
}

/** More modules than any app has: a larger record is left out (the header is outside the checksum). */
const MAX_MODULE_VERSIONS = 500;

const originFields = {
  appVersion: z.string().min(1).max(64),
  schemaVersion: z.number().int().min(1),
  moduleVersions: z
    .record(z.string().max(64), z.number().int().min(0))
    .refine((o) => Object.keys(o).length <= MAX_MODULE_VERSIONS),
};

/** The origin fields of a parsed file, read leniently: a field that does not fit is left out, never refuses the file. */
export function readOrigin(json: object): BackupOrigin {
  const origin: Record<string, unknown> = {};
  for (const [key, schema] of Object.entries(originFields)) {
    const parsed = schema.safeParse((json as Record<string, unknown>)[key]);
    if (parsed.success) origin[key] = parsed.data;
  }
  return origin as BackupOrigin;
}

/**
 * The file was written by a newer app: its Dexie schema or one of its module versions is above this one. Restore
 * stays possible (decision 2): fields this version does not know are kept, unknown tables are skipped. A file
 * without origin fields (older app) is never "newer".
 */
export function isFromNewerApp(
  backup: BackupOrigin,
  schemaVersion: number = defaultDb.verno,
  manifests: readonly { id: string; version: number }[] = allManifests,
): boolean {
  if (backup.schemaVersion !== undefined && backup.schemaVersion > schemaVersion) return true;
  const versions = backup.moduleVersions ?? {};
  return manifests.some((m) => Object.hasOwn(versions, m.id) && versions[m.id]! > m.version);
}

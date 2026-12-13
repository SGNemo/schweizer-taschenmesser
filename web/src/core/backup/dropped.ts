/**
 * Tables in a backup that this app version no longer has (retired or reshaped modules, see
 * `docs/decisions/modules-retired-notes.md`). They are never restored; the preview and the backup
 * check name them by module with the number of entries that would be left out.
 */
import type { Backup } from './backup';

/** Module id of a table: "packing_item" → "packing"; system tables (`_settings`) → "core". */
export function moduleOfTable(name: string): string {
  return name.startsWith('_') ? 'core' : name.split('_')[0]!;
}

/**
 * Modules whose whole folder left the app (0.9.0). Their names live in the strings
 * (`tBackup.retiredModules`); a dropped table of a module that still exists is an older version of it.
 */
export const RETIRED_MODULES = [
  'birthdays',
  'contracts',
  'gifts',
  'launcher',
  'news',
  'packing',
  'reminders',
  'shopping',
] as const;
export type RetiredModule = (typeof RETIRED_MODULES)[number];

export const isRetiredModule = (id: string): id is RetiredModule =>
  (RETIRED_MODULES as readonly string[]).includes(id);

export interface DroppedModule {
  module: string;
  /** Entries left out (tombstones are no entries and are not counted). */
  rows: number;
  /** The file's table names of this module, e.g. `packing_list`, `packing_item`. */
  tables: string[];
}

/**
 * Unknown tables of the file grouped by module, only those with at least one entry (a backup lists
 * every table of its version, most of them empty), sorted by module id.
 */
export function droppedModules(
  backup: Pick<Backup, 'tables'>,
  tableNames: readonly string[],
): DroppedModule[] {
  const known = new Set(tableNames);
  const byModule = new Map<string, DroppedModule>();
  for (const [table, rows] of Object.entries(backup.tables)) {
    if (known.has(table)) continue;
    const entries = rows.filter((r) => r.deletedAt === null).length;
    if (entries === 0) continue;
    const module = moduleOfTable(table);
    const entry = byModule.get(module) ?? { module, rows: 0, tables: [] };
    entry.rows += entries;
    entry.tables.push(table);
    byModule.set(module, entry);
  }
  return [...byModule.values()].sort((a, b) => a.module.localeCompare(b.module));
}

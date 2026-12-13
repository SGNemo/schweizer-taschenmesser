/** Restore with a mandatory safety copy first; the data change itself is one transaction (`apply.ts`). */
import { runAppMigrations } from '@/core/db/appMigrations';
import { db as defaultDb, type TaschenmesserDB } from '@/core/db/db';
import { syncedTableNames } from '@/core/db/schema';
import { copyTodoLinksAfterRestore } from '@/core/entitylinks/migrate';
import { LINKS_TABLE } from '@/core/entitylinks/store';
import { allManifests } from '@/core/modules/registry';
import { applyBackup, planRestore, type ApplyHooks, type RestorePlan } from './apply';
import type { Backup, ImportMode, ImportSummary } from './backup';

export { planRestore, type RestorePlan, type ModuleChange } from './apply';

export interface RestoreOptions {
  database?: TaschenmesserDB;
  tableNames?: string[];
  /** Takes the safety copy; must throw when it cannot (then nothing is restored). */
  safety: () => Promise<string>;
  /** Abort before anything is written. Once the transaction runs it is all-or-nothing anyway. */
  signal?: AbortSignal;
  hooks?: ApplyHooks;
}

export interface RestoreResult {
  summary: ImportSummary;
  /** Where the safety copy went. */
  safetyBackup: string;
  /**
   * Follow-up steps that failed after the restore was committed (the data is in, so the restore succeeded):
   * `app-migrations` (copies between merged modules), `todo-links` (link rows from ToDo fields). Log-only; both run again
   * at the next start.
   */
  warnings: RestoreWarning[];
}

export type RestoreWarning = 'app-migrations' | 'todo-links';

export class RestoreAborted extends Error {
  constructor() {
    super('restore aborted');
    this.name = 'RestoreAborted';
  }
}

export function preview(
  backup: Backup,
  mode: ImportMode,
  database: TaschenmesserDB = defaultDb,
  tableNames: string[] = syncedTableNames(allManifests),
): Promise<RestorePlan> {
  return planRestore(backup, mode, database, tableNames);
}

export async function restoreBackup(
  backup: Backup,
  mode: ImportMode,
  opts: RestoreOptions,
): Promise<RestoreResult> {
  const database = opts.database ?? defaultDb;
  const tableNames = opts.tableNames ?? syncedTableNames(allManifests);
  if (opts.signal?.aborted) throw new RestoreAborted();
  const safetyBackup = await opts.safety();
  if (opts.signal?.aborted) throw new RestoreAborted();
  const summary = await applyBackup(backup, mode, database, tableNames, opts.hooks);
  // From here on the restore is committed: a failing follow-up step is a warning, never "restore failed".
  const warnings: RestoreWarning[] = [];
  const followUp = async (name: RestoreWarning, step: () => Promise<unknown>) => {
    try {
      await step();
    } catch (e) {
      warnings.push(name);
      console.warn(`[restore] ${name} failed after commit:`, e instanceof Error ? e.name : 'Error');
    }
  };
  // A backup from before a merge only has the old tables: copy them forward.
  await followUp('app-migrations', () =>
    runAppMigrations(database, { tableNames, restamp: mode === 'replace' }),
  );
  // A backup from before the link table carries ToDo links only in the task's own field.
  if (tableNames.includes(LINKS_TABLE))
    await followUp('todo-links', () =>
      copyTodoLinksAfterRestore(database, {
        revive: mode === 'replace' && !(LINKS_TABLE in backup.tables),
      }),
    );
  return { summary, safetyBackup, warnings };
}

/**
 * The calm backup reminder of the browser app: in a browser the entries live only in this browser's storage on this
 * device, and clearing site data or losing the device takes them along. Shown as one folded entry in „Jetzt wichtig“
 * (never a notification) when nothing else keeps a copy: no sync, no automatic backup, and no backup file for a while.
 * Off switch `focus.backupHint`. Device-local state in `_meta` (never synced, never in a backup): only the time this
 * device was first seen with entries, so a fresh installation is not reminded on its first day.
 */
import { db as defaultDb, type TaschenmesserDB } from '@/core/db/db';
import { now } from '@/core/time/now';
import { loadLastBackup, type LastBackup } from './lastBackup';

const SINCE_KEY = 'backup.reminder.since';
const DAY_MS = 24 * 60 * 60 * 1000;
/** Days without a backup (and since the first entry) before the entry appears. */
export const BACKUP_REMIND_DAYS = 14;

export interface BackupReminderInput {
  /** The focus setting `backupHint`. */
  enabled: boolean;
  /** Desktop and Android back up by themselves (automatic backup in the settings); only the browser is meant. */
  native: boolean;
  /** Sync keeps a copy on the user's server. */
  syncOn: boolean;
  hasEntries: boolean;
  /** When this device was first seen with entries. */
  since: number | undefined;
  last: LastBackup | undefined;
  at: number;
}

export function backupReminderDue(i: BackupReminderInput): boolean {
  if (!i.enabled || i.native || i.syncOn || !i.hasEntries || i.since === undefined) return false;
  const from = Math.max(i.since, i.last?.ok ? i.last.at : 0);
  return i.at - from >= BACKUP_REMIND_DAYS * DAY_MS;
}

const meta = (database: TaschenmesserDB) =>
  database.table<{ key: string; value: unknown }, string>('_meta');

/**
 * Reads what the rule needs beyond the settings. `hasEntries` = the app holds entries now: the first time it does,
 * the moment is stored as `since`.
 */
export async function loadBackupReminderState(
  hasEntries: boolean,
  database: TaschenmesserDB = defaultDb,
  at: number = now(),
): Promise<{ since: number | undefined; last: LastBackup | undefined }> {
  const stored = (await meta(database).get(SINCE_KEY))?.value as { at?: unknown } | undefined;
  let since = typeof stored?.at === 'number' ? stored.at : undefined;
  if (since === undefined && hasEntries) {
    since = at;
    await meta(database).put({ key: SINCE_KEY, value: { at } });
  }
  return { since, last: await loadLastBackup(database) };
}

import { readBackupText } from '@/core/backup/encrypted';
import { restoreBackup } from '@/core/backup/restore';
import { defaultVerifyDeps, verifyBackup, type VerifyDeps } from '@/core/backup/verify';
import { getPlatform } from '@/core/platform';
import { toDateString } from '@/core/time/now';
import { dumpDb, replaceWithEmptyDb, type DumpResult } from './health';
import { db as defaultDb, type TaschenmesserDB } from './db';

/** `kept`: copy saved (or truly nothing to save); `cancelled`: the user did not save it; `read-failed`: the database could not be read, so there is no copy. */
export type CopyOutcome = 'kept' | 'cancelled' | 'read-failed';

/**
 * Keeps a copy of the defective database for the user before anything destructive happens:
 * written to the app's data folder where the platform has one, otherwise offered as a download.
 * Anything but `kept` means the caller must stop. "Nothing to save" only counts as kept when the read worked
 * and every table was read; a read error is never mistaken for an empty database.
 */
export async function keepBrokenCopy(
  dump: DumpResult,
  platform = getPlatform(),
): Promise<CopyOutcome> {
  if (dump.readFailed) return 'read-failed';
  if (dump.rows === 0 && dump.unreadable.length === 0) return 'kept';
  const fileName = `nemo-defekte-datenbank-${toDateString(new Date())}.json`;
  if (platform.kind !== 'web') {
    try {
      await platform.files.write(`backups/${fileName}`, dump.text);
      return 'kept';
    } catch {
      // fall through to the manual save
    }
  }
  return (await platform.saveFile({ fileName, data: dump.text, mime: 'application/json' })) ===
    'saved'
    ? 'kept'
    : 'cancelled';
}

export type RestoreOutcome =
  | { ok: true; records: number }
  | {
      ok: false;
      reason:
        | 'unreadable'
        | 'passphrase-required'
        | 'wrong-passphrase'
        | 'unverified'
        | 'cancelled'
        | 'read-failed'
        | 'failed';
    };

/**
 * The chosen backup is checked completely first (checksum, decryption, a trial restore into a throw-away database),
 * then the defective state is copied, and only then is the database replaced and filled. Delete and fill are two
 * steps, so everything that can fail is ruled out before the delete.
 */
export async function restoreIntoFreshDb(
  text: string,
  passphrase: string | undefined,
  database: TaschenmesserDB = defaultDb,
  platform = getPlatform(),
  verifyDeps: VerifyDeps = defaultVerifyDeps(),
): Promise<RestoreOutcome> {
  const read = await readBackupText(text, passphrase);
  if (!read.ok) {
    if (read.reason === 'passphrase-required') return { ok: false, reason: 'passphrase-required' };
    if (read.reason === 'wrong-passphrase') return { ok: false, reason: 'wrong-passphrase' };
    return { ok: false, reason: 'unreadable' };
  }
  try {
    if (!(await verifyBackup(text, passphrase, verifyDeps)).ok)
      return { ok: false, reason: 'unverified' };
  } catch {
    return { ok: false, reason: 'unverified' };
  }
  const copy = await keepBrokenCopy(await dumpDb(database.name), platform);
  if (copy !== 'kept') return { ok: false, reason: copy };
  try {
    await replaceWithEmptyDb(database);
    const { summary } = await restoreBackup(read.backup, 'replace', {
      database,
      safety: async () => 'recovery',
    });
    return { ok: true, records: summary.records };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}

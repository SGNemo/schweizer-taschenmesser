import { readBackupText } from '@/core/backup/encrypted';
import { restoreBackup } from '@/core/backup/restore';
import { defaultVerifyDeps, verifyBackup, type VerifyDeps } from '@/core/backup/verify';
import { isQuotaError } from './storageAlerts';
import { getPlatform } from '@/core/platform';
import { stampOf } from '@/core/backup/safety';
import { now } from '@/core/time/now';
import { dumpDb, replaceWithEmptyDb, type DumpResult } from './health';
import { db as defaultDb, type TaschenmesserDB } from './db';

/**
 * `kept`: the copy is saved (or there was truly nothing to save). `partial`: saved, but tables that could not be read
 * are missing from it. `read-failed`: the database could not be read at all, so there is no copy. `cancelled`: the
 * user did not save it. Anything but `kept` means the caller stops; after `partial` or `read-failed` it may go on
 * only once the person confirmed it, knowing what the copy lacks.
 */
export type CopyOutcome = 'kept' | 'partial' | 'cancelled' | 'read-failed';

/**
 * Keeps a copy of the defective database for the user before anything destructive happens:
 * written to the app's data folder where the platform has one, otherwise offered as a download.
 * A read error is never mistaken for an empty database.
 */
export async function keepBrokenCopy(
  dump: DumpResult,
  platform = getPlatform(),
): Promise<CopyOutcome> {
  if (dump.readFailed) return 'read-failed';
  if (dump.rows === 0 && dump.unreadable.length === 0) return 'kept';
  const done = (): CopyOutcome => (dump.unreadable.length > 0 ? 'partial' : 'kept');
  // Date and time: a second copy (a retry after a failed step) never overwrites the first one.
  const fileName = `nemo-defekte-datenbank-${stampOf(new Date(now()))}.json`;
  if (platform.kind !== 'web') {
    try {
      await platform.files.write(`backups/${fileName}`, dump.text);
      return done();
    } catch {
      // fall through to the manual save
    }
  }
  return (await platform.saveFile({ fileName, data: dump.text, mime: 'application/json' })) ===
    'saved'
    ? done()
    : 'cancelled';
}

export type RestoreOutcome =
  | { ok: true; records: number }
  | { ok: false; reason: 'partial' | 'read-failed'; tables: string[] }
  | {
      ok: false;
      reason:
        | 'unreadable'
        | 'passphrase-required'
        | 'wrong-passphrase'
        | 'unverified'
        | 'storage-full'
        | 'cancelled'
        | 'failed';
    };

export interface RestoreIntoFreshOptions {
  database?: TaschenmesserDB;
  platform?: ReturnType<typeof getPlatform>;
  verifyDeps?: VerifyDeps;
  /**
   * The person confirmed going on after `partial` (copy saved without the unreadable tables) or `read-failed`
   * (no copy possible): the copy step is not repeated.
   */
  withoutFullCopy?: boolean;
}

/**
 * The chosen backup is checked completely first (checksum, decryption, a trial restore into a throw-away database),
 * then the defective state is copied, and only then is the database replaced and filled. Delete and fill are two
 * steps, so everything that can fail is ruled out before the delete.
 */
export async function restoreIntoFreshDb(
  text: string,
  passphrase: string | undefined,
  opts: RestoreIntoFreshOptions = {},
): Promise<RestoreOutcome> {
  const database = opts.database ?? defaultDb;
  const read = await readBackupText(text, passphrase);
  if (!read.ok) {
    if (read.reason === 'passphrase-required') return { ok: false, reason: 'passphrase-required' };
    if (read.reason === 'wrong-passphrase') return { ok: false, reason: 'wrong-passphrase' };
    return { ok: false, reason: 'unreadable' };
  }
  // A full disk fails the trial restore too: that is no fault of the file.
  const verified = await verifyBackup(
    text,
    passphrase,
    opts.verifyDeps ?? defaultVerifyDeps(),
  ).then(
    (report) =>
      report.ok ? 'ok' : report.failure === 'storage-full' ? 'storage-full' : 'unverified',
    (e: unknown) => (isQuotaError(e) ? 'storage-full' : 'unverified'),
  );
  if (verified !== 'ok') return { ok: false, reason: verified };
  if (!opts.withoutFullCopy) {
    const dump = await dumpDb(database.name);
    const copy = await keepBrokenCopy(dump, opts.platform ?? getPlatform());
    if (copy === 'partial' || copy === 'read-failed')
      return { ok: false, reason: copy, tables: dump.unreadable };
    if (copy !== 'kept') return { ok: false, reason: copy };
  }
  try {
    await replaceWithEmptyDb(database);
    const { summary } = await restoreBackup(read.backup, 'replace', {
      database,
      safety: async () => 'recovery',
    });
    return { ok: true, records: summary.records };
  } catch {
    // After the delete: never "nothing changed" (that text belongs to the check above).
    return { ok: false, reason: 'failed' };
  }
}

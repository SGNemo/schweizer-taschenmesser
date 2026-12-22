/**
 * Local binary storage (documents). Files live in the device-local `_blobs` table: they are not
 * part of the field-operation sync protocol and not exported to the JSON backup.
 * Data is kept as ArrayBuffer (structured-clone safe everywhere) and turned into a Blob on read.
 */
import { db as defaultDb, type TaschenmesserDB } from '@/core/db/db';

interface BlobRow {
  key: string;
  type: string;
  data: ArrayBuffer;
}

const table = (database: TaschenmesserDB) => database.table<BlobRow, string>('_blobs');

export async function putBlob(
  key: string,
  file: Blob,
  database: TaschenmesserDB = defaultDb,
): Promise<void> {
  await table(database).put({ key, type: file.type, data: await file.arrayBuffer() });
}

export async function getBlob(
  key: string,
  database: TaschenmesserDB = defaultDb,
): Promise<Blob | undefined> {
  const row = await table(database).get(key);
  return row ? new Blob([row.data], { type: row.type }) : undefined;
}

export const deleteBlob = (key: string, database: TaschenmesserDB = defaultDb): Promise<void> =>
  table(database).delete(key);

/**
 * Saves a record together with its file, both or neither. The file goes first: it is the big write, the one a full
 * storage refuses, so a refusal leaves no record without its file (and no second one after another try). When the
 * record cannot be written, the file that was there before is back.
 */
export async function withBlob<T>(
  key: string,
  file: Blob,
  writeRecord: () => Promise<T>,
  database: TaschenmesserDB = defaultDb,
): Promise<T> {
  const before = await table(database).get(key);
  const row: BlobRow = { key, type: file.type, data: await file.arrayBuffer() };
  await table(database).put(row);
  let saved: T;
  try {
    saved = await writeRecord();
  } catch (e) {
    await (before ? table(database).put(before) : deleteBlob(key, database));
    throw e;
  }
  // A clean-up (`pruneBlobs`) that ran before the record existed took the file for an orphan: stored once more.
  if (!(await table(database).where('key').equals(key).count())) await table(database).put(row);
  return saved;
}

export const blobKeys = (database: TaschenmesserDB = defaultDb): Promise<string[]> =>
  table(database).toCollection().primaryKeys();

/** Keys of other features (`notes:img:<id>`, …) live in the same table; the vault never prunes them. */
const isForeignKey = (key: string): boolean =>
  key.startsWith('notes:') || key.startsWith('invoices:') || key.startsWith('bookmarks:');

/** Removes files whose key is not in `keep` (e.g. documents deleted on another device). */
export async function pruneBlobs(
  keep: ReadonlySet<string>,
  database: TaschenmesserDB = defaultDb,
): Promise<number> {
  const orphans = (await blobKeys(database)).filter((k) => !keep.has(k) && !isForeignKey(k));
  await table(database).bulkDelete(orphans);
  return orphans.length;
}

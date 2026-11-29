/**
 * What a bank import does besides writing its rows, and how "Rückgängig" takes it back (CONCEPT-INTAKE §1):
 * the main income settled (case 3, `settleIncome`), invoices marked paid (case 7, `invoice.settleRequested`), the
 * file's content hash. Device-local (`_meta`): `finance.importEffects` per batch, `finance.importHashes`,
 * `finance.lastImportUndo` (every id the undone import created, restored or settled – a re-import restores them).
 */
import { bus } from '@/core/events';
import { getMeta, setMeta } from '@/core/db/metaKv';
import type { ImportBatch, PreviewRow } from '@/core/importer/types';
import { settleIncome, unsettleIncome } from '../income';

export const SETTLE_REF = 'settle:';
export const LAST_UNDO_KEY = 'finance.lastImportUndo';
export const EFFECTS_KEY = 'finance.importEffects';
export const HASHES_KEY = 'finance.importHashes';

const MAX_EFFECTS = 20;
const MAX_HASHES = 100;

export interface LastImportUndo {
  batchId: string;
  ids: string[];
}

interface Effects {
  settles: { root: string; due: string; id: string }[];
  invoices: { invoiceId: string; bookingId: string; date: string }[];
}

type Database = NonNullable<Parameters<typeof getMeta>[1]>;

/** The rows `commitImport` took, in its order: their position gives the `imp-<batch>-<n>` id of a new row. */
const chosenRows = (rows: readonly PreviewRow[]) => rows.filter((r) => r.selected && !r.invalid);

export async function afterBankCommit(
  batch: ImportBatch,
  rows: readonly PreviewRow[],
  database?: Database,
): Promise<number> {
  const written = new Set(batch.records.flatMap((r) => r.ids));
  for (const r of batch.restores ?? []) written.add(r.id);
  const effects: Effects = { settles: [], invoices: [] };
  let count = 0;
  const chosen = chosenRows(rows);
  for (const [n, row] of chosen.entries()) {
    const c = row.candidate;
    if (c.deferred && c.ref?.startsWith(SETTLE_REF)) {
      const [root, due] = c.ref.slice(SETTLE_REF.length).split(':') as [string, string];
      const id = await settleIncome(
        root,
        due,
        {
          amountMinor: Number(c.data.amountMinor),
          date: String(c.data.date),
          bankRef: String(c.data.bankRef),
        },
        database ? { database } : {},
      );
      if (id) {
        effects.settles.push({ root, due, id });
        count++;
      }
      continue;
    }
    const link = typeof c.data.sourceRef === 'string' ? c.data.sourceRef : '';
    if (!link.startsWith('invoice:') || !c.tick?.on || c.update) continue;
    const bookingId = c.id ?? `imp-${batch.id}-${n}`;
    if (!written.has(bookingId)) continue;
    const invoiceId = link.slice('invoice:'.length);
    const date = String(c.data.date);
    await bus.emit('invoice.settleRequested', { invoiceId, date, bookingId });
    effects.invoices.push({ invoiceId, bookingId, date });
  }
  if (effects.settles.length > 0 || effects.invoices.length > 0) {
    const all = (await getMeta<Record<string, Effects>>(EFFECTS_KEY, database)) ?? {};
    delete all[batch.id];
    const next = { ...all, [batch.id]: effects };
    for (const k of Object.keys(next).slice(0, Math.max(0, Object.keys(next).length - MAX_EFFECTS)))
      delete next[k];
    await setMeta(EFFECTS_KEY, next, database);
  }
  return count;
}

/** After `undoImport`: settles and invoices go back, the hash goes, and the ids are kept for a re-import. */
export async function afterBankUndo(batch: ImportBatch, database?: Database): Promise<void> {
  const all = (await getMeta<Record<string, Effects>>(EFFECTS_KEY, database)) ?? {};
  const effects = all[batch.id];
  for (const s of effects?.settles ?? [])
    await unsettleIncome(s.root, s.due, database ? { database } : {});
  for (const i of effects?.invoices ?? [])
    await bus.emit('invoice.settleRequested', { ...i, undo: true });
  if (effects) {
    delete all[batch.id];
    await setMeta(EFFECTS_KEY, all, database);
  }
  const ids = [
    ...batch.records.flatMap((r) => r.ids),
    ...(batch.restores ?? []).map((r) => r.id),
    ...(effects?.settles ?? []).map((s) => s.id),
  ];
  await setMeta(LAST_UNDO_KEY, { batchId: batch.id, ids } satisfies LastImportUndo, database);
  await forgetHash(batch.id, database);
}

interface StoredHash {
  hash: string;
  batchId: string;
}

export async function knownHash(hash: string, database?: Database): Promise<boolean> {
  return ((await getMeta<StoredHash[]>(HASHES_KEY, database)) ?? []).some((h) => h.hash === hash);
}

export async function rememberHash(
  hash: string,
  batchId: string,
  database?: Database,
): Promise<void> {
  const list = ((await getMeta<StoredHash[]>(HASHES_KEY, database)) ?? []).filter(
    (h) => h.hash !== hash,
  );
  await setMeta(HASHES_KEY, [...list, { hash, batchId }].slice(-MAX_HASHES), database);
}

async function forgetHash(batchId: string, database?: Database): Promise<void> {
  const list = (await getMeta<StoredHash[]>(HASHES_KEY, database)) ?? [];
  if (list.some((h) => h.batchId === batchId))
    await setMeta(
      HASHES_KEY,
      list.filter((h) => h.batchId !== batchId),
      database,
    );
}

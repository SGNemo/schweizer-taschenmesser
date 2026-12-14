/**
 * What a bank import does besides writing its rows, and how "Rückgängig" takes it back (CONCEPT-INTAKE §1):
 * the main income settled (case 3, `settleIncome`), invoices marked paid (case 7, `invoice.settleRequested`), the
 * file's content hash. Device-local (`_meta`): `finance.importEffects` per batch, `finance.importHashes`,
 * `finance.lastImportUndo` (every id the undone import created, restored or settled – a re-import restores them).
 */
import { bus } from '@/core/events';
import { getMeta, setMeta } from '@/core/db/metaKv';
import type { ImportBatch, PreviewRow } from '@/core/importer/types';
import { listOpenInvoices } from '@/modules/invoices/public';
import { occurrenceId, settleIncome, unsettleIncome } from '../income';
import { accountRepo, transactionRepo } from '../repo';
import type { Transaction } from '../schema';
import { loadPaypalAccount, paypalAccountOf, paypalHalf, paypalHalfId } from './paypal';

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
  /** What the settle wrote: the undo takes it back only while the booking still holds it. */
  settles: {
    root: string;
    due: string;
    id: string;
    amountMinor: number;
    date: string;
    bankRef: string;
  }[];
  invoices: { invoiceId: string; bookingId: string; date: string }[];
  /** PayPal halves this import wrote (`intake/paypal.ts`): the undo deletes each one whose giro half it took back. */
  transfers?: { bookingId: string; halfId: string }[];
}

type Database = NonNullable<Parameters<typeof getMeta>[1]>;

/** The rows `commitImport` took, in its order: their position gives the `imp-<batch>-<n>` id of a new row. */
const chosenRows = (rows: readonly PreviewRow[]) => rows.filter((r) => r.selected && !r.invalid);

async function saveEffects(batchId: string, effects: Effects, database?: Database): Promise<void> {
  const all = (await getMeta<Record<string, Effects>>(EFFECTS_KEY, database)) ?? {};
  delete all[batchId];
  const next = { ...all, [batchId]: effects };
  for (const k of Object.keys(next).slice(0, Math.max(0, Object.keys(next).length - MAX_EFFECTS)))
    delete next[k];
  await setMeta(EFFECTS_KEY, next, database);
}

/**
 * Settles and invoices of the rows `commitImport` wrote. Only what this call really did is recorded – a salary the user
 * settled meanwhile by hand, or an invoice already paid, is left alone – and each step is recorded as soon as it is
 * done, so a failure half way still leaves an undo that takes back every step that happened.
 */
export async function afterBankCommit(
  batch: ImportBatch,
  rows: readonly PreviewRow[],
  database?: Database,
): Promise<number> {
  const written = new Set(batch.records.flatMap((r) => r.ids));
  for (const r of batch.restores ?? []) written.add(r.id);
  const effects: Effects = { settles: [], invoices: [], transfers: [] };
  const open = new Set((await listOpenInvoices()).map((i) => i.id));
  const paypal = paypalAccountOf(
    await accountRepo.active().toArray(),
    await loadPaypalAccount(database),
  );
  let count = 0;
  for (const [n, row] of chosenRows(rows).entries()) {
    const c = row.candidate;
    // A giro row that paid PayPal: the PayPal account gets the other half of the transfer.
    if (c.data.transferId && !c.update && paypal && c.data.accountId !== paypal.id) {
      const bookingId = c.id ?? `imp-${batch.id}-${n}`;
      const halfId = paypalHalfId(bookingId);
      if (!written.has(bookingId)) continue;
      // A re-import after "Rückgängig" brings the giro half back (restore): its PayPal half comes back with it.
      const stored = await transactionRepo.table.get(halfId);
      if (stored && stored.deletedAt === null) continue;
      if (stored) await transactionRepo.restore(halfId);
      else
        await transactionRepo.create(paypalHalf(c.data as unknown as Transaction, paypal.id), {
          id: halfId,
        });
      effects.transfers!.push({ bookingId, halfId });
      await saveEffects(batch.id, effects, database);
      continue;
    }
    if (c.deferred && c.ref?.startsWith(SETTLE_REF)) {
      const [root, due] = c.ref.slice(SETTLE_REF.length).split(':') as [string, string];
      const id = occurrenceId(root, due);
      // Settled by "Ist da" while the line waited: that booking is the user's, not this import's.
      if ((await transactionRepo.get(id)) !== undefined) continue;
      const after = {
        amountMinor: Number(c.data.amountMinor),
        date: String(c.data.date),
        bankRef: String(c.data.bankRef),
      };
      if (!(await settleIncome(root, due, after, database ? { database } : {}))) continue;
      effects.settles.push({ root, due, id, ...after });
      count++;
      await saveEffects(batch.id, effects, database);
      continue;
    }
    const link = typeof c.data.sourceRef === 'string' ? c.data.sourceRef : '';
    if (!link.startsWith('invoice:') || !c.tick?.on || c.update) continue;
    const bookingId = c.id ?? `imp-${batch.id}-${n}`;
    const invoiceId = link.slice('invoice:'.length);
    // Only an invoice still open: one paid meanwhile by hand stays the user's (and is never reopened by an undo).
    if (!written.has(bookingId) || !open.has(invoiceId)) continue;
    const date = String(c.data.date);
    await bus.emit('invoice.settleRequested', { invoiceId, date, bookingId });
    effects.invoices.push({ invoiceId, bookingId, date });
    await saveEffects(batch.id, effects, database);
  }
  return count;
}

/**
 * After `undoImport`: settles and invoices go back – only for bookings the undo really removed, and a settle only while
 * it still holds what the import wrote –, the hash goes, and the ids it really removed are kept for a re-import.
 */
export async function afterBankUndo(batch: ImportBatch, database?: Database): Promise<void> {
  const all = (await getMeta<Record<string, Effects>>(EFFECTS_KEY, database)) ?? {};
  const effects = all[batch.id];
  const undone = new Set(batch.undoneIds ?? []);
  const settledBack: string[] = [];
  for (const s of effects?.settles ?? []) {
    const now = await transactionRepo.get(s.id);
    // Edited since the import (amount, date or reference changed): kept, like every edited record. Deleted by hand:
    // the series still goes back to waiting.
    if (
      now &&
      (now.amountMinor !== s.amountMinor || now.date !== s.date || now.bankRef !== s.bankRef)
    )
      continue;
    await unsettleIncome(s.root, s.due, database ? { database } : {});
    settledBack.push(s.id);
  }
  // A PayPal half goes with its giro half.
  for (const tr of effects?.transfers ?? [])
    if (undone.has(tr.bookingId) && (await transactionRepo.get(tr.halfId)))
      await transactionRepo.remove(tr.halfId);
  // The invoice goes back to open unless its booking is still there (kept because it was edited).
  for (const i of effects?.invoices ?? [])
    if (undone.has(i.bookingId) || !(await transactionRepo.get(i.bookingId)))
      await bus.emit('invoice.settleRequested', { ...i, undo: true });
  if (effects) {
    delete all[batch.id];
    await setMeta(EFFECTS_KEY, all, database);
  }
  await setMeta(
    LAST_UNDO_KEY,
    { batchId: batch.id, ids: [...undone, ...settledBack] } satisfies LastImportUndo,
    database,
  );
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

/**
 * The one way from a bank file to "Übernehmen" (CONCEPT-INTAKE §1): checks before reading → read and recognise →
 * account → match → the line → written → "Rückgängig". Nothing is written before "Übernehmen" – the remembered
 * account and the content hash included.
 */
import { buildPreview } from '@/core/importer/plan';
import { commitImport, listBatches, newBatchId, undoImport } from '@/core/importer/batches';
import { decodeTextBytes } from '@/core/io/pickFile';
import type { PreviewRow } from '@/core/importer/types';
import { currencyOf } from '@/core/money';
import manifest from '../manifest';
import { readBank } from '../bankRead';
import { accountKeyOf, loadBankAccount, saveBankAccount } from '../bankMemory';
import runtime, { bankRowCount, mappingSlot, planBank } from '../importer';
import { sortAccounts } from '../logic';
import { accountRepo, ensureDefaults } from '../repo';
import { checkBankFile, checkBankRows } from './checkFile';
import { afterBankCommit, afterBankUndo, knownHash, rememberHash } from './effects';
import { useImportLines, type HeldFile } from './lineStore';
import { announcement } from './lineText';

const store = () => useImportLines.getState();

/**
 * One step per line at a time, whatever is mounted: a second "Übernehmen" of the same batch (tab switched and back
 * mid-commit) would overwrite the batch row and leave the first write without an undo.
 */
async function exclusive(id: string, step: () => Promise<void>): Promise<void> {
  if (held(id)?.working) return;
  store().patch(id, { working: true });
  try {
    await step();
  } finally {
    store().patch(id, { working: false });
  }
}

/**
 * Moves a line to its next state; the status region speaks for the line the user just started (a pick or drop) and
 * for "Übernehmen" / "Rückgängig". A line from elsewhere (4b: share, folder) would stay quiet.
 */
function to(id: string, patch: Partial<HeldFile>): void {
  store().patch(id, patch);
  const file = store().files.find((f) => f.id === id);
  if (!file || file.state.kind === 'busy') return;
  const mine = store().focus === id || file.state.kind === 'done' || file.state.kind === 'undone';
  if (mine) useImportLines.setState({ say: announcement(file) });
}

const hexOf = async (bytes: ArrayBuffer): Promise<string> => {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
};

/**
 * A file picked or dropped. A wrong extension or size is refused before anything is read: as a line for a drop, as
 * the returned reason for a pick (its sentence then stands at the button). The same content twice is named.
 */
export async function addBankFile(
  file: File,
  opts: { refuseAsLine?: boolean } = {},
): Promise<{ refused?: 'unknown' | 'tooLarge' }> {
  const check = checkBankFile(file);
  if (check !== 'ok' && !opts.refuseAsLine) return { refused: check };
  closeFinished();
  const id = newBatchId();
  const base: HeldFile = {
    id,
    name: file.name,
    hash: '',
    text: '',
    batchId: newBatchId(),
    state: { kind: 'busy' },
  };
  if (check !== 'ok') {
    store().add(base);
    to(id, { state: { kind: 'refused', reason: check } });
    return {};
  }
  store().add(base);
  const bytes = await file.arrayBuffer();
  const hash = await hexOf(bytes);
  const twice =
    (await knownHash(hash)) ||
    store().files.some((f) => f.id !== id && f.hash === hash && f.state.kind !== 'undone');
  if (twice) {
    to(id, { hash, state: { kind: 'refused', reason: 'twice' } });
    return {};
  }
  store().patch(id, { hash, text: decodeTextBytes(bytes) });
  await advance(id);
  return {};
}

const held = (id: string) => store().files.find((f) => f.id === id);

/** Reads the held file and moves its line on as far as it goes without a question. */
export async function advance(id: string, accountId?: string): Promise<void> {
  try {
    await exclusive(id, () => advanceUnsafe(id, accountId));
  } catch (e) {
    // A file the readers choke on is refused with the unknown-file sentence, never left without a word.
    console.error('[finance] import read failed', e instanceof Error ? e.name : 'error');
    to(id, { state: { kind: 'refused', reason: 'unknown' } });
  }
}

async function advanceUnsafe(id: string, accountId?: string): Promise<void> {
  const file = held(id);
  if (!file) return;
  // The line stays as it is while it reads (no jump); the next state replaces it. The user's own answer moves the
  // focus to the line's title once it is ready.
  if (accountId) useImportLines.setState({ focus: id });
  const read = await readBank(file.text, file.extras);
  if (read.kind === 'unknown-format')
    return to(id, { state: { kind: 'refused', reason: 'unknown' } });
  if (read.kind === 'needs-mapping')
    return to(id, { state: { kind: 'mapping', slot: mappingSlot(read) } });
  if (checkBankRows(bankRowCount(read)) === 'tooMany')
    return to(id, { state: { kind: 'refused', reason: 'tooMany' } });
  const format = read.parsed.format;
  // The bank as people say it: "Sparkasse", not the layout's variant "Sparkasse (CSV-CAMT)".
  if ('preset' in read.source)
    store().patch(id, { bank: read.source.preset.replace(/\s*\(.*\)$/, '') });
  const accountKey = await accountKeyOf(
    file.text,
    format,
    read.parsed.transactions[0]?.accountIban,
  );
  await ensureDefaults();
  const accounts = sortAccounts(await accountRepo.active().toArray());
  const remembered = accountId ?? (await loadBankAccount(accountKey));
  const account = accounts.find((a) => a.id === remembered);
  if (!account) {
    return to(id, {
      accountKey,
      state: { kind: 'account', choices: accounts.map((a) => ({ id: a.id, name: a.name })) },
    });
  }
  const plan = await planBank(read, account.id, currencyOf(account));
  const rows = await buildPreview(manifest, runtime, plan.result.candidates);
  to(id, {
    accountKey,
    state: {
      kind: 'ready',
      accountId: account.id,
      rows,
      counts: plan.counts,
      notes: plan.result.notes,
      ...(plan.bank ? { bank: plan.bank } : {}),
      ...(plan.result.slot ? { slot: plan.result.slot } : {}),
    },
  });
}

/** The column dialog's answer: the same file is read again with it. */
export async function submitMapping(id: string, extras: Record<string, string>): Promise<void> {
  store().patch(id, { extras });
  await advance(id);
}

/** "Ansehen" changed the ticks or answered a question. */
export function setRows(id: string, rows: PreviewRow[]): void {
  const file = held(id);
  if (file?.state.kind === 'ready') store().patch(id, { state: { ...file.state, rows } });
}

/** "Übernehmen": writes the ticked rows, then settles, the hash and the remembered account. */
export const takeLine = (id: string): Promise<void> => exclusive(id, () => take(id));

async function take(id: string): Promise<void> {
  const file = held(id);
  if (!file || file.state.kind !== 'ready') return;
  const { rows, accountId, slot } = file.state;
  // Nothing ticked: "Übernehmen" is disabled; a call anyway writes nothing and keeps the line.
  if (!rows.some((r) => r.selected && !r.invalid)) return;
  let batch;
  try {
    batch = await commitImport(manifest, {
      batchId: file.batchId,
      importerId: 'bank',
      source: file.name,
      rows,
      base: {
        report: {
          found: rows.length,
          imported: 0,
          duplicates: rows.filter((r) => r.duplicate && !r.selected).length,
          invalid: rows.filter((r) => r.invalid).length,
          deselected: rows.filter((r) => !r.selected && !r.duplicate && !r.invalid).length,
          skipped: {},
        },
      },
    });
  } catch (e) {
    // commitImport takes back what it wrote: nothing half written stays, the line keeps waiting.
    store().patch(id, { state: file.state });
    throw e;
  }
  // Written: from here the line never waits again (a second commit of the same batch could not be undone). A failing
  // follow-up is logged; what it did is recorded step by step (effects.ts), so "Rückgängig" still takes it back.
  // Each follow-up on its own: one failing never skips the others.
  const step = async <T>(job: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await job();
    } catch (e) {
      console.error('[finance] import follow-up failed', e instanceof Error ? e.name : 'error');
      return fallback;
    }
  };
  await step(() => rememberHash(file.hash, batch.id), undefined);
  if (file.accountKey) await step(() => saveBankAccount(file.accountKey!, accountId), undefined);
  const settled = await step(() => afterBankCommit(batch, rows), 0);
  if (slot?.placement === 'preview')
    await step(() => Promise.resolve(slot.onCommitted?.(rows)), undefined);
  const w = batch.written;
  const written = (w ? w.created + w.updated + w.restored : 0) + settled;
  to(id, { state: { kind: 'done', batch, written } });
}

/** "Rückgängig": the whole import goes back – new rows, joins, restores, settles, invoices, the hash. */
export const undoLine = (id: string): Promise<void> => exclusive(id, () => undo(id));

async function undo(id: string): Promise<void> {
  const file = held(id);
  if (!file || file.state.kind !== 'done') return;
  const batchId = file.state.batch.id;
  await undoImport(manifest, batchId);
  // The batch as the undo left it (`undoneIds` lists what it really took back).
  const batch = (await listBatches(manifest.id)).find((b) => b.id === batchId);
  if (batch) await afterBankUndo(batch);
  to(id, { state: { kind: 'undone' } });
}

export const dismissLine = (id: string): void => store().remove(id);

/** A new file closes finished lines: "Rückgängig" stays until the next import. */
function closeFinished(): void {
  for (const f of store().files)
    if (
      !f.working &&
      (f.state.kind === 'done' || f.state.kind === 'undone' || f.state.kind === 'refused')
    )
      store().remove(f.id);
}

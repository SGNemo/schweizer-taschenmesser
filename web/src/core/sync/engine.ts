import { isHlcTooFarAhead } from '@/core/db/hlc';
import type { OutboxEntry, StorageAdapter } from '@/core/storage/types';
import { decryptOps, encryptOps, isEncrypted, type EncFormat } from './crypto';
import { opWithinLimits } from './limits';
import { EncFormatRequired, SyncError, type FieldOp, type SyncAdapter } from './types';

export interface EngineDeps {
  storage: StorageAdapter;
  adapter: SyncAdapter;
  /** Present when end-to-end encryption is on. */
  key?: CryptoKey;
  /**
   * Op format of the remote (`crypto.ts`): 1 (default) writes `enc:v1:` and reads both, 2 only v2.
   * Only a decrypted v2 op in a pull (which only a key holder can write) switches a run to format 2,
   * and only with `onFormat2` given (the service stores the latch, never to go back on this
   * connection, or on this data key version for the home network): it pulls again from 0, then
   * calls `onFormat2`. A push refused with `enc-v2-required` (unauthenticated: the server says so)
   * does not switch; it only makes the run pull again from 0 once, to find such an op.
   */
  format?: EncFormat;
  onFormat2?: () => Promise<void>;
  /** Ops per pull request. */
  pullLimit?: number;
  /** Records per push request. */
  pushRecords?: number;
}

export interface SyncResult {
  /** Ops received. */
  pulled: number;
  /** Fields that changed locally. */
  applied: number;
  /** Records sent. */
  pushed: number;
  /** Ops dropped because they were not valid ciphertext or stamped too far in the future. */
  rejected: number;
  /**
   * Records set aside (again) in this run because the store refuses them (see
   * `StorageAdapter.quarantine`); a released record that is refused again counts too.
   */
  quarantined: number;
  /** The remote was new, reset or replaced: everything local was queued for upload. */
  fullUpload: boolean;
  /** The pull started again at 0 because this app version syncs a table the last pull did not know. */
  restarted?: boolean;
}

/** Raised internally when the remote epoch changed between pull and push. */
class EpochChanged extends Error {}

/** Raised internally after a push refused with `enc-v2-required`: the run starts over from 0. */
class FormatChanged extends Error {}

/** The engine deps of one run, with the format that may change during it. */
type RunDeps = EngineDeps & { format: EncFormat; probed?: boolean };

/**
 * Pull from 0 again (replay mark kept). The pages below the cursor may hold v2 ops that an app version
 * before enc:v2 skipped as "not encrypted" while its cursor moved on; they are read now. Re-reading
 * does not undo anything already applied.
 */
async function restartPull(deps: RunDeps): Promise<void> {
  if (deps.storage.restartPull) await deps.storage.restartPull();
  else await deps.storage.setCursor(0);
}

/** The cursor first: a crash before `onFormat2` leaves format 1, which re-reads and latches again. */
async function switchToFormat2(deps: RunDeps, onFormat2: () => Promise<void>): Promise<void> {
  deps.format = 2;
  await restartPull(deps);
  await onFormat2();
}

const MAX_ROUNDS = 1000;
/**
 * Pull pages per run. Well above a healthy pull (the hub shrinks its pages to fit one frame): reaching it
 * means a store that keeps reporting more; the run ends as an error and the next one goes on.
 */
const MAX_PULL_ROUNDS = 10_000;
/** Server limit is 5000 ops and 8 MB per request; stay well below both. */
export const MAX_OPS_PER_REQUEST = 2000;
export const MAX_BYTES_PER_REQUEST = 3_000_000;

const encoder = new TextEncoder();

/** An op's share of a request: its JSON in UTF-8 bytes (what the server's body limit counts). */
const opBytes = (op: FieldOp): number =>
  encoder.encode(JSON.stringify({ ...op, value: op.value ?? null })).length + 1;

/**
 * Splits ops into requests of bounded count and size. Ops are independent (one field each), so a
 * record may span requests; the outbox entry is only cleared after every chunk was accepted.
 * Called with the ops as they are sent (ciphertext when encrypted): the size is the op's JSON in
 * UTF-8 bytes, what the server's body limit counts.
 */
export function chunkOps(
  ops: FieldOp[],
  maxOps: number = MAX_OPS_PER_REQUEST,
  maxBytes: number = MAX_BYTES_PER_REQUEST,
): FieldOp[][] {
  const chunks: FieldOp[][] = [];
  let current: FieldOp[] = [];
  let bytes = 0;
  for (const op of ops) {
    const size = opBytes(op);
    if (current.length > 0 && (current.length >= maxOps || bytes + size > maxBytes)) {
      chunks.push(current);
      current = [];
      bytes = 0;
    }
    current.push(op);
    bytes += size;
  }
  if (current.length > 0) chunks.push(current);
  return chunks;
}

/**
 * One sync cycle: pull everything new, then push local changes.
 *
 *  - Pull first, so a changed remote (new server, reset, restored backup) is detected before
 *    anything is pushed. When the epoch differs the cursor restarts at 0 and every local record
 *    is queued for upload; ops the remote already has are simply not "greater" and get ignored.
 *  - The cursor only advances after a page was applied; re-applying is idempotent.
 *  - Local outbox entries are cleared only if the record was not written again while pushing.
 *  - Before the pull the store is asked whether this app version syncs a table the last pull did not
 *    know (`restartForNewTables`): the ops of that table were dropped then, so the cursor restarts once.
 */
export async function runSync(deps: EngineDeps): Promise<SyncResult> {
  const result: SyncResult = {
    pulled: 0,
    applied: 0,
    pushed: 0,
    rejected: 0,
    quarantined: 0,
    fullUpload: false,
  };
  if (await deps.storage.restartForNewTables?.()) result.restarted = true;
  const run: RunDeps = { ...deps, format: deps.format ?? 1 };
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await pullAll(run, result);
      await pushAll(run, result);
      return result;
    } catch (e) {
      // The 409 probe runs once per run (`probed`) and does not use up an attempt.
      if (e instanceof FormatChanged) attempt--;
      else if (!(e instanceof EpochChanged)) throw e;
    }
  }
  throw new SyncError('server', 'remote data set keeps changing');
}

async function adoptEpoch(deps: EngineDeps, epoch: string, result: SyncResult): Promise<void> {
  await deps.storage.setEpoch(epoch);
  await deps.storage.setCursor(0);
  await deps.storage.markAllDirty();
  result.fullUpload = true;
}

async function pullAll(deps: RunDeps, result: SyncResult): Promise<void> {
  const { storage, adapter, key } = deps;
  const limit = deps.pullLimit ?? 1000;
  // Until the last page is applied, the field ops of one record may be split across pages.
  await storage.setPullComplete?.(false);
  for (let round = 0; round < MAX_PULL_ROUNDS; round++) {
    const cursor = await storage.getCursor();
    const page = await adapter.pull(cursor, limit);

    if ((await storage.getEpoch()) !== page.epoch) {
      await adoptEpoch(deps, page.epoch, result);
      // The page was requested with a cursor of the old data set; start over unless it was a fresh start.
      if (cursor !== 0) continue;
    }

    // A store that reports more but does not move the cursor would be asked for the same page until
    // MAX_PULL_ROUNDS ran out – and the sync would end as if complete. Nothing is applied from it.
    if (page.more && page.cursor <= cursor) throw new SyncError('server', 'pull cursor stuck');

    // Asked of the whole page, before the drift filter below: a device whose clock is far behind
    // would drop every encrypted op as "too far ahead", see nothing encrypted and upload plain data.
    if (!key && page.ops.some((op) => isEncrypted(op.value))) throw new SyncError('no-key');

    // A stamp far beyond the local clock would be adopted for good (see MAX_HLC_DRIFT_MS): drop it
    // before merging. The cursor still advances, so the page is not fetched again and again.
    let ops = page.ops.filter((op) => !isHlcTooFarAhead(op.hlc));
    result.rejected += page.ops.length - ops.length;
    if (key) {
      const decrypted = await decryptOps(key, ops, deps.format);
      // A v2 op that decrypts was written by a key holder on a format-2 remote: switch and read the
      // remote again from 0 under format 2. Nothing of this page is applied.
      // Only where the caller keeps the latch (`onFormat2`; the service gives it to server runs).
      if (deps.format === 1 && decrypted.sawV2 && deps.onFormat2) {
        await switchToFormat2(deps, deps.onFormat2);
        continue;
      }
      result.rejected += decrypted.rejected;
      // Ciphertext in the page and none of it decryptable: wrong key, or a server that is not ours –
      // in format 2 also a page of v1 ciphertext only (stale key or foreign store). Plain ops (left by
      // a keyless device before the server refused them) and, beside v2 ops that decrypt, v1 ops in
      // format 2 are never applied, but they do not stop the pull: the cursor moves past them.
      if (decrypted.ops.length === 0 && decrypted.sawCipher) {
        throw new SyncError('decrypt');
      }
      ops = decrypted.ops;
    }

    // A page that starts below the cursor a restart replaced holds ops pulled before: merged, never a
    // conflict. The one page that crosses the mark may also hold new ops (ops carry no sequence number):
    // it counts as a replay too – a missed conflict note there, never a false one.
    const replay = cursor < ((await storage.getReplayUntil?.()) ?? 0);
    const applied = await storage.applyRemote(ops, replay ? { replay } : undefined);
    result.pulled += page.ops.length;
    result.applied += applied.applied;
    await storage.setCursor(page.cursor);
    if (!page.more) {
      await storage.setPullComplete?.(true);
      return;
    }
  }
  // Still more after MAX_PULL_ROUNDS pages: not complete. The cursor is stored, so the next run goes
  // on from here; nothing is pushed on a pull that did not finish.
  throw new SyncError('server', 'pull did not finish');
}

export interface PendingRecord {
  entry: OutboxEntry;
  ops: FieldOp[];
}

interface Refusal {
  entry: OutboxEntry;
  /** What the store said (`value-too-large`, `body-too-large`, `HTTP 400` …). */
  reason: string;
  /** The refused record's size as sent. */
  bytes: number;
}

/**
 * A request body this large is no proxy's honest limit (nginx's default is 1 MB): a `body-too-large`
 * for a record above it is the record's size, below it a proxy or filter that refuses everything.
 */
const BODY_LIMIT_FLOOR = 64 * 1024;

/** The refusal is about the record itself, whatever else went through. */
const recordAtFault = (r: Refusal): boolean =>
  r.reason === 'value-too-large' || (r.reason === 'body-too-large' && r.bytes > BODY_LIMIT_FLOOR);

const recordBytes = (record: PendingRecord): number =>
  record.ops.reduce((sum, op) => sum + opBytes(op), 0);

const recordKey = (r: { collection: string; id: string }) => `${r.collection}\u0000${r.id}`;

/**
 * Pushes the outbox. A record the store refuses for good (an op over its limits: a value too large,
 * an id too long) would otherwise fail the whole request on every run and hold back everything queued
 * after it. Such a record is set aside (`quarantine`, until it is written again) and the rest goes on:
 *  - Checked before sending, against `core/sync/limits.ts` and the transport's value bound. A record
 *    is held back whole (another device must not get a new record without a field it needs) – except
 *    a deleted one: it needs nothing but its tombstone, so its fields within the limits go up and it
 *    is done (a later restore elsewhere meets this device's unsent value only when it is edited).
 *  - A refusal the check did not foresee (`refused`: a server or proxy with lower limits) halves the
 *    request's records until the refused one stands alone (a deleted one then tries its tombstone
 *    alone). Ops sent twice on the way are ignored by the store (not greater), so nothing is
 *    duplicated. Only a refusal about the record (`value-too-large`, or a body over a proxy's size
 *    limit from a record above `BODY_LIMIT_FLOOR`) or one beside a request that went through is the
 *    record's: when the store took nothing at all (a filter in front of it, an older server, a proxy
 *    with an absurd limit) the push fails as `refused` and nothing is set aside. A hub that took some
 *    slices of a request and refused a later one counts as having taken nothing: the conservative side.
 *  - Set-aside records get one more try at every app start (`releaseQuarantine`, entries marked
 *    `retry`), one request each, so a limit raised meanwhile lets them through; refused again, they
 *    go back aside without an error, even from a store that now refuses everything (the next fresh
 *    write shows it).
 *  - Known gaps, kept on purpose: a record too large for one request alone is split (`chunkOps`); if
 *    an early part goes through and a later one is refused, the store keeps the fields it got. A
 *    record over a proxy's lower body limit is not split further, so it stays aside until it is
 *    smaller. In the browser app a proxy's own 413 usually lacks CORS headers, so it arrives as
 *    `network`, not `refused`: nothing is narrowed down (docs/user/sync.md asks for an 8 MB limit). A
 *    deleted record whose own tombstone breaks the limits (an id over 128, which neither
 *    `createRepo` nor a backup writes) keeps its outbox row, so trash and tombstone compaction wait.
 */
async function pushAll(deps: RunDeps, result: SyncResult): Promise<void> {
  const { storage, adapter, key } = deps;
  const records = deps.pushRecords ?? 250;
  const run = { accepted: false };
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const batch = await storage.readOutbox(records);
    if (batch.entries.length === 0) return;
    const deleted = new Set(
      batch.ops
        .filter((op) => op.field === 'deletedAt' && typeof op.value === 'number')
        .map(recordKey),
    );
    // Encrypted first: the limits and the request size apply to what is sent.
    const ops = key ? await encryptOps(key, batch.ops, deps.format) : batch.ops;
    /** The tombstone op (as sent) of each deleted record that fits the limits. */
    const tombstones = new Map(
      ops
        .filter(
          (op) =>
            op.field === 'deletedAt' &&
            deleted.has(recordKey(op)) &&
            opWithinLimits(op, adapter.maxValueLength),
        )
        .map((op) => [recordKey(op), op]),
    );
    const setAside = new Set<OutboxEntry>();
    const sendable: PendingRecord[] = [];
    for (const record of groupByRecord(batch.entries, ops)) {
      const fits = record.ops.filter((op) => opWithinLimits(op, adapter.maxValueLength));
      if (fits.length === record.ops.length) sendable.push(record);
      else if (tombstones.has(recordKey(record.entry)))
        sendable.push({ entry: record.entry, ops: fits });
      else setAside.add(record.entry);
    }
    const refused: Refusal[] = [];
    await pushRecords(
      deps,
      result,
      sendable.filter((r) => !r.entry.retry),
      refused,
      run,
    );
    // A retry was refused before: alone per request, so it costs one upload, not a halving.
    for (const record of sendable.filter((r) => r.entry.retry))
      await pushRecords(deps, result, [record], refused, run);
    const refusals: Refusal[] = [];
    for (const r of refused) {
      const tombstone = tombstones.get(recordKey(r.entry));
      const left: Refusal[] = [];
      if (tombstone)
        await pushRecords(deps, result, [{ entry: r.entry, ops: [tombstone] }], left, run);
      if (!tombstone || left.length > 0) refusals.push(r);
    }
    if (refusals.length > 0) {
      // A record that was set aside before and is refused again on its retry goes back aside: it
      // is often alone in the outbox then, so "nothing went through" says nothing about the store.
      const fresh = refusals.filter((r) => !r.entry.retry);
      if (fresh.length > 0 && !run.accepted && !fresh.every(recordAtFault))
        throw new SyncError('refused', fresh[0]!.reason);
      for (const r of refusals) setAside.add(r.entry);
    }
    if (setAside.size > 0) {
      await storage.quarantine([...setAside]);
      result.quarantined += setAside.size;
    }
    // Only now: an interruption above leaves the entries queued and the next run pushes them again
    // (the server ignores ops it already has, so nothing is duplicated).
    const sent = batch.entries.filter((e) => !setAside.has(e));
    await storage.acknowledge(sent);
    result.pushed += sent.length;
  }
}

/** The batch's ops per outbox entry, in outbox order. */
function groupByRecord(entries: OutboxEntry[], ops: FieldOp[]): PendingRecord[] {
  const byKey = new Map<string, PendingRecord>();
  for (const entry of entries) byKey.set(recordKey(entry), { entry, ops: [] });
  for (const op of ops) byKey.get(recordKey(op))?.ops.push(op);
  return [...byKey.values()];
}

/**
 * Requests of whole records, so a record that is refused and set aside has no fields on the store
 * yet; only a record larger than one request on its own is split (`chunkOps`).
 */
export function chunkRecords(records: PendingRecord[]): FieldOp[][] {
  const chunks: FieldOp[][] = [];
  let current: FieldOp[] = [];
  let bytes = 0;
  const flush = () => {
    if (current.length > 0) chunks.push(current);
    current = [];
    bytes = 0;
  };
  for (const record of records) {
    const size = recordBytes(record);
    if (record.ops.length > MAX_OPS_PER_REQUEST || size > MAX_BYTES_PER_REQUEST) {
      flush();
      chunks.push(...chunkOps(record.ops));
      continue;
    }
    if (
      current.length + record.ops.length > MAX_OPS_PER_REQUEST ||
      bytes + size > MAX_BYTES_PER_REQUEST
    )
      flush();
    current.push(...record.ops);
    bytes += size;
  }
  flush();
  return chunks;
}

/** Sends the records' ops; on `refused` halves the records until each refused one stands alone. */
async function pushRecords(
  deps: RunDeps,
  result: SyncResult,
  records: PendingRecord[],
  refusals: Refusal[],
  run: { accepted: boolean },
): Promise<void> {
  if (records.length === 0) return;
  try {
    for (const chunk of chunkRecords(records)) {
      const { epoch } = await deps.adapter.push(chunk);
      run.accepted = true;
      if (epoch !== (await deps.storage.getEpoch())) {
        await adoptEpoch(deps, epoch, result);
        throw new EpochChanged();
      }
    }
  } catch (e) {
    // The server says it holds v2 only and stored nothing. Not proof (a server can say anything):
    // read it again from 0 once – a v2 op that decrypts there switches the run (`pullAll`). Refused
    // again, it stays a retryable `server` error and the data stays queued.
    if (e instanceof EncFormatRequired && deps.format === 1 && !deps.probed) {
      deps.probed = true;
      await restartPull(deps);
      throw new FormatChanged();
    }
    if (!(e instanceof SyncError) || e.code !== 'refused') throw e;
    if (records.length === 1) {
      refusals.push({
        entry: records[0]!.entry,
        reason: e.message,
        bytes: recordBytes(records[0]!),
      });
      return;
    }
    const half = Math.ceil(records.length / 2);
    await pushRecords(deps, result, records.slice(0, half), refusals, run);
    await pushRecords(deps, result, records.slice(half), refusals, run);
  }
}

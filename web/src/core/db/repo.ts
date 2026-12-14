/**
 * The only sanctioned write path for synchronised records. Every write
 *  - validates against the collection's Zod schema,
 *  - stamps changed fields with an HLC (field-level last-write-wins),
 *  - keeps soft-delete tombstones instead of removing rows,
 *  - queues the record in the outbox for the sync layer.
 */
import type { Collection, Table } from 'dexie';
import type { z } from 'zod';
import { now } from '@/core/time/now';
import type { ModuleManifest } from '@/core/modules/types';
import { db as defaultDb, type TaschenmesserDB } from './db';
import { tableName } from './schema';
import { getDeviceContext, type DeviceContext } from './device';
import { recordWrite, type UndoStep } from './recorder';
import { hasWriteListener, signalWrite, type WriteSignal } from './writeHook';
import { maxHlc, parseHlc } from './hlc';
import { ENVELOPE_KEYS, type Stored } from './types';
import { deepEqual, randomId } from './util';

type ReadTable<T> = Pick<
  Table<T, string>,
  'get' | 'where' | 'orderBy' | 'toCollection' | 'count' | 'filter' | 'toArray' | 'bulkGet'
>;

export interface Repo<T> {
  readonly name: string;
  /** Read-only view of the underlying table. Includes tombstones – prefer `active()`. */
  readonly table: ReadTable<Stored<T>>;
  /** All live (non-deleted) records. */
  active(): Collection<Stored<T>, string>;
  /** A live record, or undefined if missing / deleted. */
  get(id: string): Promise<Stored<T> | undefined>;
  create(data: T, opts?: { id?: string }): Promise<Stored<T>>;
  /**
   * Creates many records in ONE transaction (bulk imports). Each item may carry a fixed id; an id that
   * already exists (also as a tombstone) is skipped – the call is idempotent. Validation happens
   * before anything is written, so one invalid item rejects the whole batch.
   */
  createMany(items: { data: T; id?: string; at?: ImportDates }[]): Promise<Stored<T>[]>;
  update(id: string, patch: Partial<T>): Promise<Stored<T>>;
  /**
   * Like `update`, but the patch is computed from the record as stored inside the write transaction
   * (`fn` is pure, no awaits): read-modify-write such as counters, so two quick taps never both start
   * from the same stale value.
   */
  updateWith(id: string, fn: (current: Stored<T>) => Partial<T>): Promise<Stored<T>>;
  /** Create with a fixed id, or replace all data fields of the existing record. */
  upsert(id: string, data: T): Promise<Stored<T>>;
  /** Soft delete (tombstone). */
  remove(id: string): Promise<void>;
  removeMany(ids: string[]): Promise<void>;
  restore(id: string): Promise<void>;
  /** Really deletes rows (caches). Only allowed for local repos; synced data needs tombstones. */
  purge(ids: string[]): Promise<void>;
}

/** Reports a write to `core/automation`; builds the signal (a row copy) only when someone listens. */
const notify = (make: () => WriteSignal): void => {
  if (hasWriteListener()) signalWrite(make());
};

export const notDeleted = (r: { deletedAt: number | null }): boolean => r.deletedAt === null;

const envelope = new Set<string>(ENVELOPE_KEYS);

function dataOf(record: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(record).filter(([k]) => !envelope.has(k)));
}

/**
 * Dates an import brings along (a note's `created:` / `modified:`): only the local envelope
 * `createdAt` / `updatedAt` take them. Field stamps (`_f`, HLC) stay "now", so sync and
 * last-write-wins see a fresh write. Out-of-range values fall back to now (never in the future,
 * `updatedAt` never before `createdAt`; a missing `updatedAt` = `createdAt`). Other devices derive both from the stamps (`mergeOps`).
 */
export interface ImportDates {
  createdAt: number;
  updatedAt?: number;
}

/** The envelope times for a new row: `at` within (0, ts], `updatedAt` within [createdAt, ts]. */
function envelopeTimes(ts: number, at?: ImportDates): { createdAt: number; updatedAt: number } {
  const ok = (v: number | undefined): v is number =>
    typeof v === 'number' && Number.isFinite(v) && v > 0 && v <= ts;
  if (!at || !ok(at.createdAt)) return { createdAt: ts, updatedAt: ts };
  const createdAt = Math.floor(at.createdAt);
  // Missing = never changed since created. An imported change date stays below the creation
  // stamp's wall time (≤ now − 1 ms), else import undo would read the row as edited
  // (`untouchedSinceCreated`); out of range (future, clock skew) = just before now.
  const latest = Math.max(createdAt, ts - 1);
  const updatedAt =
    at.updatedAt === undefined
      ? createdAt
      : ok(at.updatedAt)
        ? Math.min(latest, Math.max(createdAt, Math.floor(at.updatedAt)))
        : latest;
  return { createdAt, updatedAt };
}

/**
 * Nobody touched the record since it was created: every field still carries the one creation stamp,
 * and `updatedAt` is either `createdAt` (a plain create) or older than that stamp (imported dates).
 * An edit, delete or restore stamps again; a remote change or a replace-mode backup restore sets
 * `updatedAt` to the stamp's own wall time while `createdAt` stays – so all of them count as touched.
 * Doubtful cases count as touched: import undo then keeps the record.
 */
export function untouchedSinceCreated(row: {
  createdAt: number;
  updatedAt: number;
  _f: Record<string, string>;
}): boolean {
  const stamps = [...new Set(Object.values(row._f))];
  if (stamps.length !== 1) return false;
  if (row.updatedAt === row.createdAt) return true;
  try {
    return row.updatedAt < parseHlc(stamps[0]!).wall;
  } catch {
    return false; // a malformed stamp: doubtful, so the record is kept
  }
}

export interface RepoOptions {
  /** Device-local collection: same envelope, but nothing is queued for sync. */
  local?: boolean;
}

/** Repo for a manifest collection; honours `CollectionDef.local`. */
export function createCollectionRepo(
  manifest: ModuleManifest,
  collection: string,
  database: TaschenmesserDB = defaultDb,
): Repo<Record<string, unknown>> {
  const def = manifest.dataSchema.collections[collection];
  if (!def) throw new Error(`${manifest.id}: unknown collection "${collection}"`);
  return createRepo(
    tableName(manifest.id, collection),
    def.schema as unknown as z.ZodType<Record<string, unknown>>,
    database,
    { local: def.local },
  );
}

export function createRepo<T extends Record<string, unknown>>(
  name: string,
  schema: z.ZodType<T>,
  database: TaschenmesserDB = defaultDb,
  options: RepoOptions = {},
): Repo<T> {
  type Row = Stored<T>;
  const table = () => database.table<Row, string>(name);
  const outbox = () => database.table('_outbox');

  function parse(data: unknown): Record<string, unknown> {
    const parsed = schema.parse(data) as Record<string, unknown>;
    // Optional fields set to undefined are treated as absent.
    return Object.fromEntries(Object.entries(parsed).filter(([, v]) => v !== undefined));
  }

  /** Pure row builders: no I/O, so they can never break a Dexie transaction. */
  function buildCreated(ctx: DeviceContext, data: T, id: string, at?: ImportDates): Row {
    const values = parse(data);
    const { createdAt, updatedAt } = envelopeTimes(now(), at);
    const stamp = ctx.clock.tick();
    const _f: Record<string, string> = { deletedAt: stamp };
    for (const k of Object.keys(values)) _f[k] = stamp;
    return {
      ...values,
      id,
      createdAt,
      updatedAt,
      deviceId: ctx.deviceId,
      deletedAt: null,
      _f,
    } as unknown as Row;
  }

  /** Observe every stamp already on the record so the new stamp sorts after them. */
  function observe(ctx: DeviceContext, existing: Row): void {
    const newest = maxHlc(Object.values(existing._f));
    if (newest) ctx.clock.receive(newest);
  }

  /** Returns the updated row, or undefined when nothing changed. */
  function buildUpdated(
    ctx: DeviceContext,
    existing: Row,
    next: Record<string, unknown>,
  ): Row | undefined {
    const current = dataOf(existing as unknown as Record<string, unknown>);
    const keys = new Set([...Object.keys(current), ...Object.keys(next)]);
    const changed = [...keys].filter((k) => !deepEqual(current[k], next[k]));
    if (changed.length === 0) return undefined;
    observe(ctx, existing);
    const stamp = ctx.clock.tick();
    const _f = { ...existing._f };
    for (const k of changed) _f[k] = stamp;
    return {
      ...next,
      id: existing.id,
      createdAt: existing.createdAt,
      updatedAt: now(),
      deviceId: ctx.deviceId,
      deletedAt: existing.deletedAt,
      _f,
    } as unknown as Row;
  }

  function buildTombstoned(
    ctx: DeviceContext,
    existing: Row | undefined,
    deleted: boolean,
  ): Row | undefined {
    if (!existing || (existing.deletedAt !== null) === deleted) return undefined;
    observe(ctx, existing);
    const ts = now();
    return {
      ...existing,
      deletedAt: deleted ? ts : null,
      updatedAt: ts,
      deviceId: ctx.deviceId,
      _f: { ...existing._f, deletedAt: ctx.clock.tick() },
    };
  }

  async function saveAll(rows: Row[]): Promise<void> {
    if (rows.length === 0) return;
    await table().bulkPut(rows);
    if (options.local) return; // caches stay on this device
    // `rev` counts writes per record, so the sync engine can tell whether a record changed
    // again while it was being pushed (it only clears entries whose rev it has seen).
    const previous = await outbox().bulkGet(rows.map((r) => [name, r.id]));
    const queuedAt = now();
    await outbox().bulkPut(
      rows.map((r, i) => ({
        collection: name,
        id: r.id,
        queuedAt,
        rev: (previous[i]?.rev ?? 0) + 1,
      })),
    );
  }

  /** Loads the device context first: nothing foreign may be awaited inside a Dexie transaction. */
  async function write<R>(fn: (ctx: DeviceContext) => Promise<R>): Promise<R> {
    const ctx = await getDeviceContext(database);
    // Erased generics: Dexie's transaction() overloads make TS inference explode on a generic R.
    const run = (
      database as unknown as {
        transaction(mode: 'rw', tables: unknown[], scope: () => Promise<R>): Promise<R>;
      }
    ).transaction.bind(database);
    return run('rw', [table(), outbox()], () => fn(ctx));
  }

  const setDeletedMany = async (ids: string[], deleted: boolean): Promise<void> => {
    let changed: string[] = [];
    await write(async (ctx) => {
      const existing = await table().bulkGet(ids);
      const rows = existing
        .map((e) => buildTombstoned(ctx, e, deleted))
        .filter((r): r is Row => r !== undefined);
      await saveAll(rows);
      changed = rows.map((r) => r.id);
    });
    if (changed.length > 0) recordWrite(() => setDeletedMany(changed, !deleted));
    for (const id of changed)
      notify(() => ({ table: name, kind: deleted ? 'deleted' : 'restored', id }));
  };

  /** Data fields of `existing` that `next` changes, with their previous values (for undo). */
  function previousValues(
    existing: Row,
    next: Record<string, unknown>,
  ): Record<string, unknown> | undefined {
    const current = dataOf(existing as unknown as Record<string, unknown>);
    const keys = new Set([...Object.keys(current), ...Object.keys(next)]);
    const prev: Record<string, unknown> = {};
    for (const k of keys) if (!deepEqual(current[k], next[k])) prev[k] = current[k];
    return Object.keys(prev).length > 0 ? prev : undefined;
  }

  /** `update` and `updateWith`: the patch is computed inside the write transaction. */
  async function patchRecord(
    id: string,
    fn: (current: Stored<T>) => Partial<T>,
  ): Promise<Stored<T>> {
    let undo: UndoStep | undefined;
    let changedBefore: Record<string, unknown> | undefined;
    const row = await write(async (ctx) => {
      const existing = await table().get(id);
      if (!existing || !notDeleted(existing)) throw new Error(`${name}: record "${id}" not found`);
      const changes = fn(existing as unknown as Stored<T>);
      const next = parse({
        ...dataOf(existing as unknown as Record<string, unknown>),
        ...changes,
      });
      const updated = buildUpdated(ctx, existing, next);
      if (!updated) return existing;
      const prev = previousValues(existing, next);
      if (prev) undo = () => repo.update(id, prev as Partial<T>).then(() => undefined);
      changedBefore = prev;
      await saveAll([updated]);
      return updated;
    });
    if (undo) recordWrite(undo);
    if (changedBefore)
      notify(() => ({
        table: name,
        kind: 'updated',
        id,
        data: dataOf(row),
        before: changedBefore,
      }));
    return row;
  }

  const repo: Repo<T> = {
    name,
    get table() {
      return table();
    },
    active: () => table().toCollection().filter(notDeleted),
    async get(id) {
      const r = await table().get(id);
      return r && notDeleted(r) ? r : undefined;
    },
    async create(data, opts) {
      const row = await write(async (ctx) => {
        const created = buildCreated(ctx, data, opts?.id ?? randomId());
        await saveAll([created]);
        return created;
      });
      recordWrite(() => setDeletedMany([row.id], true));
      notify(() => ({ table: name, kind: 'created', id: row.id, data: dataOf(row) }));
      return row;
    },
    async createMany(items) {
      const rows = await write(async (ctx) => {
        const ids = items.map((item) => item.id ?? randomId());
        const existing = await table().bulkGet(ids);
        const created: Row[] = [];
        items.forEach((item, i) => {
          if (existing[i]) return;
          created.push(buildCreated(ctx, item.data, ids[i]!, item.at));
        });
        await saveAll(created);
        return created;
      });
      if (rows.length > 0)
        recordWrite(() =>
          setDeletedMany(
            rows.map((r) => r.id),
            true,
          ),
        );
      for (const r of rows)
        notify(() => ({ table: name, kind: 'created', id: r.id, data: dataOf(r) }));
      return rows;
    },
    update(id, patch) {
      return patchRecord(id, () => patch);
    },
    updateWith(id, fn) {
      return patchRecord(id, fn);
    },
    async upsert(id, data) {
      let undo: UndoStep | undefined;
      let signal: WriteSignal | undefined;
      const row = await write(async (ctx) => {
        const existing = await table().get(id);
        if (!existing) {
          undo = () => setDeletedMany([id], true);
          signal = { table: name, kind: 'created', id };
          const created = buildCreated(ctx, data, id);
          await saveAll([created]);
          return created;
        }
        const next = parse(data);
        const updated = buildUpdated(ctx, existing, next);
        if (!updated) return existing;
        const before = dataOf(existing as unknown as Record<string, unknown>) as T;
        undo = () => repo.upsert(id, before).then(() => undefined);
        signal = {
          table: name,
          kind: 'updated',
          id,
          before: previousValues(existing, next),
        };
        await saveAll([updated]);
        return updated;
      });
      if (undo) recordWrite(undo);
      if (signal) notify(() => ({ ...signal!, data: dataOf(row) }));
      return row;
    },
    remove: (id) => setDeletedMany([id], true),
    removeMany: (ids) => setDeletedMany(ids, true),
    restore: (id) => setDeletedMany([id], false),
    async purge(ids) {
      if (!options.local) throw new Error(`${name}: only local collections can be purged`);
      await table().bulkDelete(ids);
    },
  };
  return repo;
}

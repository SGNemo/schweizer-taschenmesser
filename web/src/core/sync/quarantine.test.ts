import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { TaschenmesserDB } from '@/core/db/db';
import { createRepo, type Repo } from '@/core/db/repo';
import { syncedTableNames } from '@/core/db/schema';
import { allManifests } from '@/core/modules/registry';
import { DexieStorageAdapter } from '@/core/storage/dexie';
import { setNow } from '@/core/time/now';
import { createTestDb } from '@/test-utils';
import { restoreConflict } from './conflicts';
import type { ConflictRow } from './conflictLog';
import { deriveKey, newSalt } from './crypto';
import { chunkOps, chunkRecords, runSync } from './engine';
import { MAX_FIELD_LENGTH, MAX_ID_LENGTH, MAX_VALUE_LENGTH, opWithinLimits } from './limits';
import { syncNow, type SyncServiceDeps } from './service';
import { useSyncStatus } from './status';
import { MemoryServer } from './testing';
import { SyncError, type FieldOp, type PullPage, type SyncAdapter } from './types';

const schema = allManifests.find((m) => m.id === 'example')!.dataSchema.collections.entry!.schema;
type Entry = { title: string; done: boolean; note?: string };
const HLC = '1800000000000-0000-aaaa0001';
const op = (over: Partial<FieldOp> = {}): FieldOp => ({
  collection: 'example_entry',
  id: 'r1',
  field: 'title',
  hlc: HLC,
  value: 'x',
  ...over,
});

interface Dev {
  db: TaschenmesserDB;
  repo: Repo<Entry>;
  storage: DexieStorageAdapter;
}

let server: MemoryServer;
const dbs: TaschenmesserDB[] = [];
let clock = 1_800_000_000_000;

function dev(): Dev {
  const db = createTestDb();
  dbs.push(db);
  return {
    db,
    storage: new DexieStorageAdapter(db),
    repo: createRepo('example_entry', schema, db) as unknown as Repo<Entry>,
  };
}
const serverTitles = () =>
  server
    .dump()
    .filter((o) => o.field === 'title')
    .map((o) => o.value)
    .sort();

beforeEach(() => {
  clock = 1_800_000_000_000;
  setNow(() => (clock += 10));
  server = new MemoryServer();
});
afterEach(async () => {
  setNow();
  for (const d of dbs.splice(0)) {
    d.close();
    await d.delete();
  }
});

describe('shared store limits', () => {
  it('match the server: id 128, field 64, value 1 000 000, a valid stamp and table name', () => {
    expect(opWithinLimits(op())).toBe(true);
    expect(opWithinLimits(op({ id: 'i'.repeat(MAX_ID_LENGTH) }))).toBe(true);
    expect(opWithinLimits(op({ id: 'i'.repeat(MAX_ID_LENGTH + 1) }))).toBe(false);
    expect(opWithinLimits(op({ id: '' }))).toBe(false);
    expect(opWithinLimits(op({ field: 'f'.repeat(MAX_FIELD_LENGTH + 1) }))).toBe(false);
    expect(opWithinLimits(op({ hlc: 'not-a-stamp' }))).toBe(false);
    expect(opWithinLimits(op({ collection: 'bad name' }))).toBe(false);
    // the value's JSON: two quotes plus the text
    expect(opWithinLimits(op({ value: 'v'.repeat(MAX_VALUE_LENGTH - 2) }))).toBe(true);
    expect(opWithinLimits(op({ value: 'v'.repeat(MAX_VALUE_LENGTH - 1) }))).toBe(false);
    // counted in characters, as the server does (`JSON.stringify(value).length`)
    expect(opWithinLimits(op({ value: 'ä'.repeat(600_000) }))).toBe(true);
    expect(opWithinLimits(op({ value: 'x'.repeat(100) }), 50)).toBe(false);
  });

  it('the memory server refuses what the real one refuses, as a whole push', async () => {
    const adapter = server.adapter();
    await expect(adapter.push([op(), op({ id: 'i'.repeat(129) })])).rejects.toMatchObject({
      code: 'refused',
    });
    await expect(
      adapter.push([op(), op({ id: 'r2', value: 'v'.repeat(1_000_000) })]),
    ).rejects.toMatchObject({ code: 'refused' });
    await expect(adapter.pull(0, 5001)).rejects.toMatchObject({ code: 'refused' });
    expect(server.dump()).toEqual([]);
    expect(server.refusedPushes).toBe(2);
  });
});

describe('a record the server refuses does not block the rest', () => {
  it('an oversized record is set aside whole before sending; shrinking it sends it', async () => {
    const a = dev();
    await a.repo.create({ title: 'before', done: false });
    const big = await a.repo.create({ title: 'big', done: false, note: 'n'.repeat(1_000_000) });
    await a.repo.create({ title: 'after', done: false });

    const first = await runSync({ storage: a.storage, adapter: server.adapter() });
    expect(first).toMatchObject({ pushed: 2, quarantined: 1 });
    // nothing of it went up: another device must not get the record without its note
    expect(serverTitles()).toEqual(['after', 'before']);
    expect(server.refusedPushes).toBe(0); // checked before sending
    expect(await a.storage.pendingCount()).toBe(0);
    expect(await a.storage.quarantinedCount()).toBe(1);

    // a later sync neither sends it nor reports it again; new edits go through
    await a.repo.create({ title: 'later', done: false });
    const second = await runSync({ storage: a.storage, adapter: server.adapter() });
    expect(second).toMatchObject({ pushed: 1, quarantined: 0 });
    expect(await a.storage.quarantinedCount()).toBe(1);

    // the person shortens the note: the record is queued again and goes up
    await a.repo.update(big.id, { note: 'short' });
    expect(await a.storage.quarantinedCount()).toBe(0);
    const third = await runSync({ storage: a.storage, adapter: server.adapter() });
    expect(third).toMatchObject({ pushed: 1, quarantined: 0 });
    expect(serverTitles()).toEqual(['after', 'before', 'big', 'later']);
    expect(server.dump().find((o) => o.id === big.id && o.field === 'note')?.value).toBe('short');
  });

  it('deleting an oversized record sends the delete and sets nothing aside', async () => {
    const a = dev();
    const b = dev();
    const big = await a.repo.create({ title: 'big', done: false, note: 'short' });
    await runSync({ storage: a.storage, adapter: server.adapter() });
    await runSync({ storage: b.storage, adapter: server.adapter() });
    expect((await b.repo.get(big.id))?.title).toBe('big');
    await a.repo.update(big.id, { note: 'n'.repeat(1_000_000) });
    await runSync({ storage: a.storage, adapter: server.adapter() });
    expect(await a.storage.quarantinedCount()).toBe(1);

    await a.repo.remove(big.id);
    const result = await runSync({ storage: a.storage, adapter: server.adapter() });
    expect(result).toMatchObject({ pushed: 1, quarantined: 0 });
    expect(await a.storage.quarantinedCount()).toBe(0);
    expect(await a.storage.pendingCount()).toBe(0);
    await runSync({ storage: b.storage, adapter: server.adapter() });
    const onB = await b.db.table<{ deletedAt: number | null }, string>('example_entry').get(big.id);
    expect(typeof onB?.deletedAt).toBe('number');
  });

  it('a refusal the check did not foresee is narrowed down to the record by halving', async () => {
    const a = dev();
    // a server (or proxy) with a lower limit than the client knows
    server.maxValueChars = 2_000;
    const titles = Array.from({ length: 9 }, (_, i) => `t${i}`);
    for (const title of titles)
      await a.repo.create({ title, done: false, note: title === 't5' ? 'n'.repeat(5_000) : '' });

    const result = await runSync({ storage: a.storage, adapter: server.adapter() });
    expect(result).toMatchObject({ pushed: 8, quarantined: 1 });
    expect(serverTitles()).toEqual(titles.filter((t) => t !== 't5'));
    expect(server.refusedPushes).toBeGreaterThan(0);
    expect(server.refusedPushes).toBeLessThanOrEqual(5); // log2 of the batch, not one per record
    expect(await a.storage.pendingCount()).toBe(0);
    expect(await a.storage.quarantinedCount()).toBe(1);
  });

  it('a value the server names as too large is set aside even when it is alone', async () => {
    const a = dev();
    server.maxValueChars = 2_000;
    await a.repo.create({ title: 'big', done: false, note: 'n'.repeat(5_000) });
    const result = await runSync({ storage: a.storage, adapter: server.adapter() });
    expect(result).toMatchObject({ pushed: 0, quarantined: 1 });
    expect(server.refusedPushes).toBe(1);
  });

  it('records retried at start go one per request', async () => {
    const a = dev();
    server.maxValueChars = 2_000;
    for (const title of ['x', 'y'])
      await a.repo.create({ title, done: false, note: 'n'.repeat(5_000) });
    await a.repo.create({ title: 'small', done: false });
    await runSync({ storage: a.storage, adapter: server.adapter() });
    expect(await a.storage.quarantinedCount()).toBe(2);

    await a.storage.releaseQuarantine();
    const refusedBefore = server.refusedPushes;
    const result = await runSync({ storage: a.storage, adapter: server.adapter() });
    expect(result).toMatchObject({ pushed: 0, quarantined: 2 });
    expect(server.refusedPushes - refusedBefore).toBe(2); // one each, no halving round
  });

  it('a store that takes nothing fails a mixed batch; the retries stay released', async () => {
    const a = dev();
    server.maxValueChars = 2_000;
    await a.repo.create({ title: 'big', done: false, note: 'n'.repeat(5_000) });
    await a.repo.create({ title: 'small', done: false });
    await runSync({ storage: a.storage, adapter: server.adapter() });
    await a.storage.releaseQuarantine();
    await a.repo.create({ title: 'fresh', done: false });
    const adapter: SyncAdapter = {
      ...server.adapter(),
      push: async () => {
        throw new SyncError('refused', 'HTTP 400');
      },
    };
    await expect(runSync({ storage: a.storage, adapter })).rejects.toMatchObject({
      code: 'refused',
    });
    // nothing new set aside; the released record keeps its retry for the next run
    expect(await a.storage.pendingCount()).toBe(1);
    expect(await a.storage.quarantinedCount()).toBe(1);
    expect((await a.storage.readOutbox(10)).entries.filter((e) => e.retry)).toHaveLength(1);
  });

  it('a deleted record the server refuses still sends its tombstone alone', async () => {
    const a = dev();
    const b = dev();
    const r = await a.repo.create({ title: 'x', done: false, note: 'short' });
    await runSync({ storage: a.storage, adapter: server.adapter() });
    await runSync({ storage: b.storage, adapter: server.adapter() });
    // a lower limit the client does not know; then the record grows and is deleted
    server.maxValueChars = 2_000;
    await a.repo.update(r.id, { note: 'n'.repeat(5_000) });
    await a.repo.remove(r.id);
    await a.repo.create({ title: 'other', done: false });
    const result = await runSync({ storage: a.storage, adapter: server.adapter() });
    expect(result).toMatchObject({ pushed: 2, quarantined: 0 });
    await runSync({ storage: b.storage, adapter: server.adapter() });
    const onB = await b.db
      .table<{ deletedAt: number | null; note?: string }, string>('example_entry')
      .get(r.id);
    expect(typeof onB?.deletedAt).toBe('number');
    // only the tombstone went up: the oversized note stayed on A
    expect(onB?.note).toBe('short');
  });

  it('set-aside records get one more try per app start (a raised limit lets them through)', async () => {
    const a = dev();
    server.maxValueChars = 2_000;
    await a.repo.create({ title: 'big', done: false, note: 'n'.repeat(5_000) });
    await a.repo.create({ title: 'small', done: false });
    await runSync({ storage: a.storage, adapter: server.adapter() });
    expect(await a.storage.quarantinedCount()).toBe(1);
    server.maxValueChars = 1_000_000; // the admin raised the proxy limit
    await a.storage.releaseQuarantine();
    // still counted as set aside until it went through: no flicker in the settings
    expect(await a.storage.quarantinedCount()).toBe(1);
    expect(await a.storage.pendingCount()).toBe(0);
    const result = await runSync({ storage: a.storage, adapter: server.adapter() });
    expect(result).toMatchObject({ pushed: 1, quarantined: 0 });
    expect(serverTitles()).toEqual(['big', 'small']);
    expect(await a.storage.quarantinedCount()).toBe(0);
  });

  it('a released record refused again alone goes back aside, without an error', async () => {
    const a = dev();
    const base = server.adapter();
    let proxyLimit = true;
    // a proxy in front of the server: 413 without a body for large requests
    const adapter: SyncAdapter = {
      ...base,
      push: async (ops) => {
        if (proxyLimit && JSON.stringify(ops).length > 3_000)
          throw new SyncError('refused', 'body-too-large');
        return base.push(ops);
      },
    };
    await a.repo.create({ title: 'big', done: false, note: 'n'.repeat(5_000) });
    await a.repo.create({ title: 'small', done: false });
    await runSync({ storage: a.storage, adapter });
    expect(await a.storage.quarantinedCount()).toBe(1);

    // next app start: the record is alone in the outbox, and the proxy still refuses it
    await a.storage.releaseQuarantine();
    const result = await runSync({ storage: a.storage, adapter });
    expect(result).toMatchObject({ pushed: 0, quarantined: 1 });
    expect(await a.storage.quarantinedCount()).toBe(1);
    expect(await a.storage.pendingCount()).toBe(0);

    // the admin raises the limit: the next start lets it through
    proxyLimit = false;
    await a.storage.releaseQuarantine();
    await runSync({ storage: a.storage, adapter });
    expect(serverTitles()).toEqual(['big', 'small']);
  });

  it('a refusal beside records that went through belongs to the record', async () => {
    const a = dev();
    const base = server.adapter();
    // an op the server's schema refuses for a reason the client cannot see (plain 400)
    const adapter: SyncAdapter = {
      ...base,
      push: async (ops) => {
        if (ops.some((o) => o.value === 'poison')) throw new SyncError('refused', 'HTTP 400');
        return base.push(ops);
      },
    };
    for (const title of ['a', 'poison', 'c']) await a.repo.create({ title, done: false });
    const result = await runSync({ storage: a.storage, adapter });
    expect(result).toMatchObject({ pushed: 2, quarantined: 1 });
    expect(serverTitles()).toEqual(['a', 'c']);
  });

  it('a store that takes nothing at all fails the push and sets nothing aside', async () => {
    const a = dev();
    // a filter in front of the server, or an older server that refuses every request
    const adapter: SyncAdapter = {
      ...server.adapter(),
      push: async () => {
        throw new SyncError('refused', 'HTTP 400');
      },
    };
    for (const title of ['a', 'b', 'c']) await a.repo.create({ title, done: false });
    await expect(runSync({ storage: a.storage, adapter })).rejects.toMatchObject({
      code: 'refused',
    });
    expect(await a.storage.quarantinedCount()).toBe(0);
    expect(await a.storage.pendingCount()).toBe(3);
  });

  it('a proxy refusing one large record alone sets it aside without an error', async () => {
    const a = dev();
    const base = server.adapter();
    // nginx's default 1 MB, scaled down: 413 without our JSON for bodies over 100 000 chars
    const adapter: SyncAdapter = {
      ...base,
      push: async (ops) => {
        if (JSON.stringify(ops).length > 100_000) throw new SyncError('refused', 'body-too-large');
        return base.push(ops);
      },
    };
    await a.repo.create({ title: 'big', done: false, note: 'n'.repeat(120_000) });
    const result = await runSync({ storage: a.storage, adapter });
    expect(result).toMatchObject({ pushed: 0, quarantined: 1 });
    expect(await a.storage.pendingCount()).toBe(0);
  });

  it('a proxy refusing every request, small ones too, fails the push and sets nothing aside', async () => {
    const a = dev();
    const adapter: SyncAdapter = {
      ...server.adapter(),
      push: async () => {
        throw new SyncError('refused', 'body-too-large');
      },
    };
    for (const title of ['a', 'b']) await a.repo.create({ title, done: false });
    await expect(runSync({ storage: a.storage, adapter })).rejects.toMatchObject({
      code: 'refused',
    });
    expect(await a.storage.quarantinedCount()).toBe(0);
    expect(await a.storage.pendingCount()).toBe(2);
  });

  it('with encryption the limit applies to the ciphertext that is sent', async () => {
    const a = dev();
    const key = await deriveKey('a long passphrase', newSalt(), 1_000);
    // a transport with a small value bound (like the home-network hub): 1 500 characters of note
    // fit as plain text, but not once encrypted and base64-encoded
    const adapter: SyncAdapter = { ...server.adapter(), maxValueLength: 1_800 };
    await a.repo.create({ title: 'small', done: false });
    await a.repo.create({ title: 'near the limit', done: false, note: 'n'.repeat(1_500) });

    const result = await runSync({ storage: a.storage, adapter, key });
    expect(result).toMatchObject({ pushed: 1, quarantined: 1 });
    expect(server.refusedPushes).toBe(0);
    expect(server.dump().every((o) => String(o.value).startsWith('enc:'))).toBe(true);
  });

  it('a record written again while it was being refused is not set aside: it goes up next', async () => {
    const a = dev();
    const big = await a.repo.create({ title: 'big', done: false, note: 'n'.repeat(1_000_000) });
    server.onPush = async () => {
      server.onPush = undefined;
      await a.repo.update(big.id, { note: 'fixed meanwhile' });
    };
    await a.repo.create({ title: 'other', done: false });
    await runSync({ storage: a.storage, adapter: server.adapter() });
    // the newer write stayed queued, and the next round of the same run sent it
    expect(await a.storage.quarantinedCount()).toBe(0);
    expect(await a.storage.pendingCount()).toBe(0);
    expect(serverTitles()).toEqual(['big', 'other']);
  });
});

describe('requests keep a record whole', () => {
  const record = (id: string, fields: number) => ({
    entry: { collection: 'example_entry', id, rev: 1 },
    ops: Array.from({ length: fields }, (_, i) => op({ id, field: `f${i}` })),
  });

  it('a record that does not fit the rest of a request starts the next one', () => {
    // op by op, B would span both requests (1 998 + 2 | 2): refused later, half of it would be stored
    const chunks = chunkRecords([record('a', 1_998), record('b', 4)]);
    expect(chunks.map((c) => c.length)).toEqual([1_998, 4]);
    expect(chunks[1]!.every((o) => o.id === 'b')).toBe(true);
  });

  it('only a record larger than one request on its own is split', () => {
    const chunks = chunkRecords([record('a', 3), record('big', 4_500), record('c', 3)]);
    expect(chunks.map((c) => c.length)).toEqual([3, 2_000, 2_000, 500, 3]);
  });
});

describe('requests are sized after encryption, in bytes', () => {
  it('counts multi-byte text by its UTF-8 size', () => {
    // 1 000 characters, 2 000 bytes each
    const ops = Array.from({ length: 4 }, (_, i) => op({ id: `r${i}`, value: 'ä'.repeat(1_000) }));
    expect(chunkOps(ops, 100, 4_500).map((c) => c.length)).toEqual([2, 2]);
    expect(chunkOps(ops, 100, 9_000).map((c) => c.length)).toEqual([4]);
  });
});

describe('the pull loop never reports a pull that did not finish', () => {
  const pullOnly = (pull: (since: number) => PullPage): SyncAdapter => ({
    kind: 'stub',
    push: async () => ({ epoch: 'e1' }),
    pull: async (since) => pull(since),
  });

  it('a store that reports more without moving the cursor is an error', async () => {
    const a = dev();
    await a.storage.setEpoch('e1');
    let pulls = 0;
    const adapter = pullOnly((since) => {
      pulls++;
      return { epoch: 'e1', ops: [], cursor: since, more: true };
    });
    await expect(runSync({ storage: a.storage, adapter })).rejects.toEqual(
      new SyncError('server', 'pull cursor stuck'),
    );
    expect(pulls).toBe(1);
  });

  it('a cursor that moves backwards is an error too', async () => {
    const a = dev();
    await a.storage.restartForNewTables(); // the table set is known: no restart at 0
    await a.storage.setEpoch('e1');
    await a.storage.setCursor(10);
    const adapter = pullOnly(() => ({ epoch: 'e1', ops: [], cursor: 3, more: true }));
    await expect(runSync({ storage: a.storage, adapter })).rejects.toMatchObject({
      code: 'server',
    });
    expect(await a.storage.getCursor()).toBe(10);
  });

  it('still more after the last round is an error; the cursor keeps the progress', async () => {
    const a = dev();
    await a.storage.setEpoch('e1');
    const adapter = pullOnly((since) => ({ epoch: 'e1', ops: [], cursor: since + 1, more: true }));
    await expect(runSync({ storage: a.storage, adapter })).rejects.toEqual(
      new SyncError('server', 'pull did not finish'),
    );
    expect(await a.storage.getCursor()).toBe(10_000);
  });
});

describe('sync service', () => {
  const deps = (d: Dev): SyncServiceDeps => ({
    database: d.db,
    storage: d.storage,
    remote: (_u, t) => server.remote(t),
    kdf: { m: 8, t: 1, p: 1 },
  });

  async function connected(d: Dev) {
    const { connect } = await import('./service');
    const params = { url: 'https://sync.example', token: 'right-token', encrypt: false };
    expect(await connect(params, deps(d))).toMatchObject({ ok: true });
  }

  it('reports set-aside records in the status', async () => {
    const a = dev();
    await connected(a);
    await a.repo.create({ title: 'big', done: false, note: 'n'.repeat(1_000_000) });
    await syncNow(deps(a));
    expect(useSyncStatus.getState()).toMatchObject({ phase: 'idle', pending: 0, quarantined: 1 });
  });

  it('a failing count in the error path still ends in the error state', async () => {
    const a = dev();
    await connected(a);
    server.online = false;
    const storage = Object.create(a.storage) as DexieStorageAdapter;
    storage.pendingCount = () => Promise.reject(new Error('database closed'));
    await syncNow({ ...deps(a), storage });
    expect(useSyncStatus.getState()).toMatchObject({ phase: 'error', error: 'network' });
  });
});

describe('conflict restore', () => {
  it('reports a value that could not be written as not restorable and keeps the entry open', async () => {
    const a = dev();
    const r = await a.repo.create({ title: 'x', done: false });
    const row: ConflictRow = {
      at: 1,
      collection: 'example_entry',
      recordId: r.id,
      // `mergeOps` ignores a deletedAt that is no number
      field: 'deletedAt',
      kept: 'remote',
      keptValue: null,
      lostValue: 'not a time',
      lostHlc: HLC,
      keptHlc: HLC,
      remoteDevice: 'aaaa0001',
      status: 'open',
    };
    const id = (await a.db.table('_conflicts').add(row)) as number;
    expect(await restoreConflict(id, a.db, syncedTableNames(allManifests))).toBe('not-restorable');
    expect((await a.db.table<ConflictRow, number>('_conflicts').get(id))?.status).toBe('open');
    expect(await a.storage.pendingCount()).toBe(1); // only the create, nothing new queued
  });
});

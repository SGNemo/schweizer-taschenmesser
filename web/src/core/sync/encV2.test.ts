/**
 * enc:v2 end to end through the service: new vaults on an `enc-v2` server are `v: 3`, a format-1
 * connection switches when it meets the server's format 2 (push refusal or a v2 op in a pull), and a
 * format-2 connection never applies a v1 op again – the rollback a v1 ciphertext allowed.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { TaschenmesserDB } from '@/core/db/db';
import { createRepo, type Repo } from '@/core/db/repo';
import { allManifests } from '@/core/modules/registry';
import { DexieStorageAdapter } from '@/core/storage/dexie';
import { setNow } from '@/core/time/now';
import { createTestDb } from '@/test-utils';
import { encryptOps } from './crypto';
import { connect, loadSyncConfig, syncNow, type SyncServiceDeps } from './service';
import { useSyncStatus } from './status';
import { MemoryServer } from './testing';
import type { FieldOp } from './types';

const schema = allManifests.find((m) => m.id === 'example')!.dataSchema.collections.entry!.schema;
type Entry = { title: string; done: boolean };

interface Dev {
  db: TaschenmesserDB;
  repo: Repo<Entry>;
  deps: SyncServiceDeps;
}

let server: MemoryServer;
const dbs: TaschenmesserDB[] = [];
let clock = 1_800_000_000_000;
const passphrase = 'long enough phrase';
const params = { url: 'https://sync.example', token: 'right-token', encrypt: true, passphrase };

function dev(): Dev {
  const db = createTestDb();
  dbs.push(db);
  const storage = new DexieStorageAdapter(db);
  return {
    db,
    repo: createRepo('example_entry', schema, db) as unknown as Repo<Entry>,
    deps: { database: db, storage, remote: (_u, t) => server.remote(t), kdf: { m: 8, t: 1, p: 1 } },
  };
}

const titles = async (d: Dev) => (await d.repo.active().toArray()).map((e) => e.title).sort();
const prefixes = () => new Set(server.dump().map((op) => String(op.value).slice(0, 7)));
const format = async (d: Dev) => {
  const c = await loadSyncConfig(d.db);
  return c?.kind === 'selfHosted' ? (c.encFormat ?? 1) : undefined;
};

beforeEach(() => {
  clock = 1_800_000_000_000;
  setNow(() => (clock += 10));
  server = new MemoryServer();
  useSyncStatus.getState().set({ phase: 'off', error: undefined, failures: 0 });
});

afterEach(async () => {
  setNow();
  await Promise.all(dbs.splice(0).map((db) => db.delete()));
});

describe('new vaults', () => {
  it('are v: 3 on an enc-v2 server: every value is enc:v2 and a second device reads it', async () => {
    server.supportsDevices = true;
    const a = dev();
    const b = dev();
    expect((await connect(params, a.deps)).ok).toBe(true);
    expect(server.vault?.v).toBe(3);
    expect(await format(a)).toBe(2);
    await a.repo.create({ title: 'geheim', done: false });
    await syncNow(a.deps);
    expect(useSyncStatus.getState().error).toBeUndefined();
    expect(prefixes()).toEqual(new Set(['enc:v2:']));

    expect((await connect(params, b.deps)).ok).toBe(true);
    expect(await format(b)).toBe(2);
    expect(await titles(b)).toEqual(['geheim']);
  });

  it('stay v: 2 (format 1) on a server without enc-v2', async () => {
    const a = dev();
    expect((await connect(params, a.deps)).ok).toBe(true);
    expect(server.vault?.v).toBe(2);
    expect(await format(a)).toBe(1);
    await a.repo.create({ title: 'alt', done: false });
    await syncNow(a.deps);
    expect(prefixes()).toEqual(new Set(['enc:v1:']));
  });
});

describe('switching a format-1 connection to format 2', () => {
  it('switches when the server holds v: 3 and refuses a v1 push', async () => {
    const a = dev();
    expect((await connect(params, a.deps)).ok).toBe(true);
    expect(await format(a)).toBe(1);
    // Same vault (salt, check), now marked v: 3: the server refuses v1 values from here on.
    server.vault = { ...server.vault!, v: 3 };
    await a.repo.create({ title: 'neu', done: false });
    await syncNow(a.deps);
    expect(useSyncStatus.getState().error).toBeUndefined();
    expect(await format(a)).toBe(2);
    expect(prefixes()).toEqual(new Set(['enc:v2:']));
  });

  it('switches on a v2 op in a pull and reads the remote again from 0', async () => {
    const a = dev();
    const b = dev();
    expect((await connect(params, a.deps)).ok).toBe(true);
    expect((await connect(params, b.deps)).ok).toBe(true);
    server.vault = { ...server.vault!, v: 3 };
    // b learns format 2 through its push and writes v2 from then on.
    await b.repo.create({ title: 'von b', done: false });
    await syncNow(b.deps);
    expect(await format(b)).toBe(2);

    await syncNow(a.deps);
    expect(useSyncStatus.getState().error).toBeUndefined();
    expect(await format(a)).toBe(2);
    expect(await titles(a)).toEqual(['von b']);
  });
});

describe('format 2 refuses v1 for good', () => {
  it('never applies a v1 op, even a validly encrypted one with a newer stamp (rollback)', async () => {
    server.supportsDevices = true;
    const a = dev();
    expect((await connect(params, a.deps)).ok).toBe(true);
    await a.repo.create({ title: 'aktuell', done: false });
    await syncNow(a.deps);

    // A hostile server that kept an old v1 ciphertext of the title serves it with a fresh stamp.
    // Made here with the real key, which the server never has: the strongest form of the attack.
    const config = await loadSyncConfig(a.db);
    const key = config?.kind === 'selfHosted' ? config.key! : undefined;
    const title = server.dump().find((op) => op.field === 'title')!;
    const [old] = await encryptOps(key!, [{ ...title, value: 'alt' } satisfies FieldOp], 1);
    const restamped = { ...old!, hlc: `${String(clock + 1000).padStart(13, '0')}-0000-evil` };
    server.vault = { ...server.vault!, v: 2 }; // the server also claims format 1 again
    server.pushOps([restamped]);

    await syncNow(a.deps);
    expect(await titles(a)).toEqual(['aktuell']);
    expect(await format(a)).toBe(2);
  });
});

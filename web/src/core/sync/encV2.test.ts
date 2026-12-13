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
  it('does not switch on a refused push alone (the server is not proof); the data stays queued', async () => {
    const a = dev();
    expect((await connect(params, a.deps)).ok).toBe(true);
    await a.repo.create({ title: 'eins', done: false });
    await syncNow(a.deps);
    // The server claims v: 3 but holds no v2 op a key holder wrote.
    server.vault = { ...server.vault!, v: 3 };
    await a.repo.create({ title: 'zwei', done: false });
    await syncNow(a.deps);
    expect(useSyncStatus.getState().error).toBe('server');
    expect(await format(a)).toBe(1);
    expect(await a.deps.storage.pendingCount()).toBe(1);
  });

  it('switches on a v2 op in a pull (after the server was switched with the same key)', async () => {
    const a = dev();
    const b = dev();
    expect((await connect(params, a.deps)).ok).toBe(true);
    expect((await connect(params, b.deps)).ok).toBe(true);
    await a.repo.create({ title: 'von a', done: false });
    await syncNow(a.deps);
    await syncNow(b.deps);
    // What "Verschlüsselung erneuern" does (package A2): reset, same key as a v: 3 vault, b uploads.
    const vault = server.vault!;
    server.reset();
    server.vault = { ...vault, v: 3 };
    expect((await connect(params, b.deps)).ok).toBe(true);
    expect(await format(b)).toBe(2);
    expect(prefixes()).toEqual(new Set(['enc:v2:']));

    await syncNow(a.deps);
    expect(useSyncStatus.getState().error).toBeUndefined();
    expect(await format(a)).toBe(2);
    expect(await titles(a)).toEqual(['von a']);
    expect(prefixes()).toEqual(new Set(['enc:v2:']));
  });

  it('a refused push reads the remote again from 0 and finds v2 ops an older app skipped', async () => {
    const a = dev();
    const b = dev();
    expect((await connect(params, a.deps)).ok).toBe(true);
    expect((await connect(params, b.deps)).ok).toBe(true);
    server.vault = { ...server.vault!, v: 3 };
    expect((await connect(params, b.deps)).ok).toBe(true);
    await b.repo.create({ title: 'von b', done: false });
    await syncNow(b.deps);
    expect(await format(b)).toBe(2);
    // a ran an app version before enc:v2: it skipped b's v2 op as "not encrypted" and moved on.
    await a.deps.storage.setCursor(server.dump().length + 10);
    await a.repo.create({ title: 'von a', done: false });

    await syncNow(a.deps);
    expect(useSyncStatus.getState().error).toBeUndefined();
    expect(await format(a)).toBe(2);
    expect(await titles(a)).toEqual(['von a', 'von b']);
    expect(prefixes()).toEqual(new Set(['enc:v2:']));
  });
});

describe('format 2 refuses v1 for good', () => {
  it('never applies a v1 op, even a validly encrypted one with a newer stamp (rollback)', async () => {
    server.supportsDevices = true;
    const a = dev();
    expect((await connect(params, a.deps)).ok).toBe(true);
    await a.repo.create({ title: 'aktuell', done: false });
    await syncNow(a.deps);
    await syncNow(a.deps); // the cursor now stands past a's own ops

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
    // A page of v1 ciphertext only on a format-2 connection: said, not skipped in silence.
    expect(useSyncStatus.getState().error).toBe('decrypt');
  });
});

/**
 * "Verschlüsselung erneuern" (enc:v2, package A2): a `v: 2` vault becomes the same vault as `v: 3`
 * in one server step, this device uploads everything again as `enc:v2:`, and the other devices keep
 * their key and follow on their next round. Never a v1 op on the `v: 3` vault.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { TaschenmesserDB } from '@/core/db/db';
import { createRepo, type Repo } from '@/core/db/repo';
import { allManifests } from '@/core/modules/registry';
import { DexieStorageAdapter } from '@/core/storage/dexie';
import { setNow } from '@/core/time/now';
import { createTestDb } from '@/test-utils';
import {
  connect,
  encryptionRenewable,
  loadSyncConfig,
  renewEncryption,
  syncNow,
  type SyncServiceDeps,
} from './service';
import { useSyncStatus } from './status';
import { MemoryServer } from './testing';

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
  return {
    db,
    repo: createRepo('example_entry', schema, db) as unknown as Repo<Entry>,
    deps: {
      database: db,
      storage: new DexieStorageAdapter(db),
      remote: (_u, t) => server.remote(t),
      kdf: { m: 8, t: 1, p: 1 },
    },
  };
}

const titles = async (d: Dev) => (await d.repo.active().toArray()).map((e) => e.title).sort();
const prefixes = () => new Set(server.dump().map((op) => String(op.value).slice(0, 7)));
const format = async (d: Dev) => {
  const c = await loadSyncConfig(d.db);
  return c?.kind === 'selfHosted' ? (c.encFormat ?? 1) : undefined;
};

/** Two devices on a `v: 2` vault (a server before enc-v2), then the server is updated. */
async function twoOnV2(): Promise<[Dev, Dev]> {
  const a = dev();
  const b = dev();
  expect((await connect(params, a.deps)).ok).toBe(true);
  expect((await connect(params, b.deps)).ok).toBe(true);
  expect(server.vault?.v).toBe(2);
  // The server now knows enc-v2 and reset-vault (`info`); the devices still hold the shared token.
  server.supportsDevices = true;
  return [a, b];
}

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

describe('Verschlüsselung erneuern', () => {
  it('re-creates the same vault as v: 3, uploads v2 only, and the other device follows with its key', async () => {
    const [a, b] = await twoOnV2();
    await a.repo.create({ title: 'von a', done: false });
    await syncNow(a.deps);
    // b's entry reaches the server, but a has not pulled it yet: the round before the wipe brings it.
    await b.repo.create({ title: 'von b', done: false });
    await syncNow(b.deps);
    const before = server.vault!;
    expect(await encryptionRenewable(a.deps)).toBe(true);

    expect(await renewEncryption('right-token', a.deps)).toBe('ok');
    expect(server.vault).toEqual({ ...before, v: 3 });
    expect(await format(a)).toBe(2);
    expect(await titles(a)).toEqual(['von a', 'von b']);
    expect(prefixes()).toEqual(new Set(['enc:v2:']));
    expect(useSyncStatus.getState().error).toBeUndefined();
    expect(await encryptionRenewable(a.deps)).toBe(false);

    // b keeps its connection (same key): the new epoch and the v2 ops move it to format 2.
    await b.repo.create({ title: 'danach von b', done: false });
    await syncNow(b.deps);
    expect(useSyncStatus.getState().error).toBeUndefined();
    expect(await format(b)).toBe(2);
    expect(await titles(b)).toEqual(['danach von b', 'von a', 'von b']);
    expect(prefixes()).toEqual(new Set(['enc:v2:']));
    await syncNow(a.deps);
    expect(await titles(a)).toEqual(['danach von b', 'von a', 'von b']);
  });

  it('needs the shared server token and changes nothing without it', async () => {
    const [a] = await twoOnV2();
    await a.repo.create({ title: 'bleibt', done: false });
    await syncNow(a.deps);
    const dump = server.dump();
    expect(await renewEncryption('not-the-token-at-all', a.deps)).toBe('wrong-token');
    expect(server.vault?.v).toBe(2);
    expect(server.dump()).toEqual(dump);
    expect(await format(a)).toBe(1);
  });

  it('changes nothing when the round before the wipe fails', async () => {
    const [a] = await twoOnV2();
    server.online = false;
    expect(await renewEncryption('right-token', a.deps)).toBe('sync-failed');
    server.online = true;
    expect(server.vault?.v).toBe(2);
    expect(await format(a)).toBe(1);
  });

  it('is not offered on a server without reset-vault, nor on v: 3 or unencrypted connections', async () => {
    const a = dev();
    expect((await connect(params, a.deps)).ok).toBe(true);
    expect(await encryptionRenewable(a.deps)).toBe(false); // no `info`: an older server
    expect(await renewEncryption('right-token', a.deps)).toBe('unsupported');
    expect(server.vault?.v).toBe(2);

    server.supportsDevices = true;
    const fresh = dev();
    server.reset();
    expect((await connect(params, fresh.deps)).ok).toBe(true);
    expect(server.vault?.v).toBe(3);
    expect(await encryptionRenewable(fresh.deps)).toBe(false);

    server.reset();
    const plain = dev();
    expect((await connect({ ...params, encrypt: false }, plain.deps)).ok).toBe(true);
    expect(await encryptionRenewable(plain.deps)).toBe(false);
  });

  it('only latches and uploads when another device renewed first', async () => {
    const [a, b] = await twoOnV2();
    await a.repo.create({ title: 'von a', done: false });
    expect(await renewEncryption('right-token', a.deps)).toBe('ok');
    const vault = server.vault;
    await b.repo.create({ title: 'von b', done: false });
    expect(await renewEncryption('right-token', b.deps)).toBe('ok');
    expect(server.vault).toEqual(vault);
    expect(await format(b)).toBe(2);
    expect(await titles(b)).toEqual(['von a', 'von b']);
    expect(prefixes()).toEqual(new Set(['enc:v2:']));
  });

  it('finishes a renewal whose answer was lost: the button stays, and the next try latches', async () => {
    const [a] = await twoOnV2();
    await a.repo.create({ title: 'von a', done: false });
    await syncNow(a.deps);
    // The server applies the wipe, but the answer never arrives – and the app is closed then.
    const vault = server.vault!;
    server.reset({ ...vault, v: 3 });
    expect(await format(a)).toBe(1);
    await a.repo.update((await a.repo.active().toArray())[0]!.id, { done: true });
    await syncNow(a.deps);
    expect(useSyncStatus.getState().error).toBe('server');
    expect(await encryptionRenewable(a.deps)).toBe(true);

    expect(await renewEncryption('right-token', a.deps)).toBe('ok');
    expect(server.vault).toEqual({ ...vault, v: 3 });
    expect(await format(a)).toBe(2);
    expect(prefixes()).toEqual(new Set(['enc:v2:']));
  });

  it('treats a lost answer of the wipe as done when the server shows the new vault', async () => {
    const [a] = await twoOnV2();
    await a.repo.create({ title: 'von a', done: false });
    const remote = a.deps.remote;
    a.deps.remote = (u, t) => {
      const r = remote(u, t);
      return {
        ...r,
        reset: async (v) => {
          await r.reset(v);
          throw new Error('answer lost');
        },
      };
    };
    expect(await renewEncryption('right-token', a.deps)).toBe('ok');
    expect(server.vault?.v).toBe(3);
    expect(await format(a)).toBe(2);
    expect(prefixes()).toEqual(new Set(['enc:v2:']));
  });

  it('says so when the upload after the wipe did not get through yet', async () => {
    const [a] = await twoOnV2();
    await a.repo.create({ title: 'von a', done: false });
    const remote = a.deps.remote;
    a.deps.remote = (u, t) => {
      const r = remote(u, t);
      return {
        ...r,
        reset: async (v) => {
          await r.reset(v);
          server.online = false;
        },
      };
    };
    expect(await renewEncryption('right-token', a.deps)).toBe('ok-upload-pending');
    expect(await format(a)).toBe(2);
    server.online = true;
    await syncNow(a.deps);
    expect(prefixes()).toEqual(new Set(['enc:v2:']));
  });
});

// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRepo, type Repo } from '@/core/db/repo';
import { allManifests } from '@/core/modules/registry';
import { DexieStorageAdapter } from '@/core/storage/dexie';
import { createTestDb } from '@/test-utils';
import type { TaschenmesserDB } from '@/core/db/db';
import { connect, startSync, type SyncServiceDeps } from './service';
import { useSyncStatus } from './status';
import { MemoryServer } from './testing';

const schema = allManifests.find((m) => m.id === 'example')!.dataSchema.collections.entry!.schema;
type Entry = { title: string; done: boolean };

const params = { url: 'https://sync.example', token: 'right-token', encrypt: false };

let server: MemoryServer;
let db: TaschenmesserDB;
let repo: Repo<Entry>;
let pulls: number;
let deps: SyncServiceDeps;

beforeEach(() => {
  server = new MemoryServer();
  db = createTestDb();
  repo = createRepo('example_entry', schema, db) as unknown as Repo<Entry>;
  pulls = 0;
  deps = {
    database: db,
    storage: new DexieStorageAdapter(db),
    remote: (_url, token) => {
      const r = server.remote(token);
      return {
        ...r,
        pull: (since, limit) => {
          pulls++;
          return r.pull(since, limit);
        },
      };
    },
    kdf: { m: 8, t: 1, p: 1 },
  };
  useSyncStatus.getState().set({
    phase: 'off',
    server: undefined,
    encrypted: false,
    error: undefined,
    pending: 0,
    lastSyncAt: undefined,
  });
});
afterEach(async () => {
  db.close();
  await db.delete();
});

describe('startSync', () => {
  it('does not run a redundant sync after the debounce once the outbox is already empty', async () => {
    // The first sync after connecting queues every record (pending > 0, debounce armed) and the
    // same sync pushes them. The armed timer must not fire another round afterwards: that late
    // round could land right after another device reset the server and re-upload plaintext.
    await repo.create({ title: 'Brot', done: false });
    const stop = startSync(deps);
    try {
      expect((await connect(params, deps)).ok).toBe(true);
      await vi.waitFor(async () => expect(await deps.storage.pendingCount()).toBe(0));
      const afterConnect = pulls;
      await new Promise((resolve) => setTimeout(resolve, 1800)); // longer than the 1.5 s debounce
      expect(pulls).toBe(afterConnect);
    } finally {
      stop();
    }
  });

  it('gives set-aside records one more try at start; a failing release still starts the round', async () => {
    expect((await connect(params, deps)).ok).toBe(true);
    const storage = deps.storage as DexieStorageAdapter;
    const release = vi.spyOn(storage, 'releaseQuarantine');
    let stop = startSync(deps);
    try {
      await vi.waitFor(() => expect(release).toHaveBeenCalledTimes(1));
    } finally {
      stop();
    }
    release.mockRejectedValueOnce(new Error('broken'));
    const before = pulls;
    stop = startSync(deps);
    try {
      await vi.waitFor(() => expect(pulls).toBeGreaterThan(before));
    } finally {
      stop();
    }
  });

  it('a round that meets a closed database after stop leaves no unhandled rejection', async () => {
    // The pull is held back until the database is closed: the round then fails inside its try block and
    // the status write in the catch block fails too. That rejection used to escape as an unhandled one
    // (it ended other test files of the shard with "Database has been closed").
    expect((await connect(params, deps)).ok).toBe(true);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const held: SyncServiceDeps = {
      ...deps,
      remote: (_url, token) => {
        const r = server.remote(token);
        return { ...r, pull: async (since, limit) => (await gate, r.pull(since, limit)) };
      },
    };
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => unhandled.push(reason);
    process.on('unhandledRejection', onUnhandled);
    try {
      const stop = startSync(held);
      await vi.waitFor(() => expect(useSyncStatus.getState().phase).toBe('syncing'));
      stop();
      db.close();
      release();
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(unhandled).toEqual([]);
    } finally {
      process.off('unhandledRejection', onUnhandled);
    }
  });

  it('does not start a round after stop (the first restore of the status may finish late)', async () => {
    expect((await connect(params, deps)).ok).toBe(true);
    const before = pulls;
    const stop = startSync(deps);
    stop(); // before restoreSyncStatus has resolved
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(pulls).toBe(before);
  });

  it('the set-aside count follows the outbox at once, without waiting for a round', async () => {
    expect((await connect(params, deps)).ok).toBe(true);
    const afterConnect = pulls;
    const stop = startSync(deps);
    try {
      // the start round has pulled and ended
      await vi.waitFor(() => expect(pulls).toBeGreaterThan(afterConnect));
      await vi.waitFor(() => expect(useSyncStatus.getState().phase).toBe('idle'));
      const before = pulls;
      await repo.create({ title: 'Großes Bild', done: false });
      const { entries } = await deps.storage.readOutbox(10);
      // as a refused push would, before the debounce fires
      await deps.storage.quarantine(entries.filter((e) => e.collection === 'example_entry'));
      await vi.waitFor(() =>
        expect(useSyncStatus.getState()).toMatchObject({ quarantined: 1, pending: 0 }),
      );
      expect(pulls).toBe(before); // no round in between: the live query set it
    } finally {
      stop();
    }
  });

  it('still syncs shortly after a local change', async () => {
    expect((await connect(params, deps)).ok).toBe(true);
    const stop = startSync(deps);
    try {
      await repo.create({ title: 'Milch', done: false });
      await vi.waitFor(async () => expect(await deps.storage.pendingCount()).toBe(0), {
        timeout: 5000,
      });
    } finally {
      stop();
    }
  });
});

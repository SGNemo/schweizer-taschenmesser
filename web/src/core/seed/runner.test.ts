// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createBackup } from '@/core/backup/backup';
import { db } from '@/core/db/db';
import { createCollectionRepo } from '@/core/db/repo';
import { enableModule } from '@/core/modules/activation';
import { allManifests } from '@/core/modules/registry';
import { setSettings } from '@/core/settings/settings';
import { DexieStorageAdapter } from '@/core/storage/dexie';
import { setNow } from '@/core/time/now';
import {
  applySeed,
  autoFillIfEmpty,
  isSeedSyncOn,
  readSeedState,
  removeSeed,
  setSeedSync,
} from './dev';

const TODAY = '2026-09-29';
const manifest = (id: string) => allManifests.find((m) => m.id === id)!;
const notes = () => createCollectionRepo(manifest('notes'), 'note', db);

beforeEach(async () => {
  setNow(() => new Date(`${TODAY}T10:00:00`).getTime());
  localStorage.clear();
  await Promise.all(db.tables.map((t) => t.clear()));
});

const opts = { scale: 'small', today: TODAY, afterSeed: false } as const;

describe('seed runner', () => {
  it('"Mittel" writes the same rows per table as one write per plan did (QA 8, Z8)', async () => {
    await applySeed({ ...opts, scale: 'medium' });
    const counts: Record<string, number> = {};
    for (const t of db.tables) {
      const n = await t.count();
      if (n > 0 && !['_meta', '_imports', '_settings'].includes(t.name)) counts[t.name] = n;
    }
    // Generated from the runner before Z8 (one transaction set per plan and chunk); the bulk writes keep them.
    expect(counts).toMatchInlineSnapshot(`
      {
        "_modules": 20,
        "_seeds": 1083,
        "bookmarks_item": 38,
        "budgets_budget": 6,
        "budgets_deposit": 22,
        "budgets_goal": 4,
        "calendar_calendar": 2,
        "calendar_event": 69,
        "chat_message": 2,
        "chat_thread": 1,
        "clock_place": 6,
        "example_entry": 6,
        "feeds_feed": 6,
        "finance_account": 3,
        "finance_category": 14,
        "finance_transaction": 78,
        "fitness_meal": 80,
        "fitness_session": 29,
        "fitness_template": 3,
        "habits_entry": 364,
        "habits_goal": 4,
        "invoices_invoice": 24,
        "lists_item": 30,
        "lists_list": 4,
        "maps_place": 8,
        "maps_route": 4,
        "notes_note": 13,
        "notes_notebook": 3,
        "pantry_item": 14,
        "people_gift": 12,
        "people_person": 28,
        "planner_assignment": 1,
        "planner_day": 5,
        "planner_item": 4,
        "routines_routine": 12,
        "subscriptions_subscription": 9,
        "timetrack_client": 2,
        "timetrack_job": 3,
        "timetrack_session": 55,
        "todos_list": 4,
        "todos_task": 55,
        "vault_category": 1,
        "vault_document": 34,
      }
    `);
    const batch = (await db.table('_imports').toArray())[0];
    expect(batch.records.reduce((n: number, r: { ids: string[] }) => n + r.ids.length, 0)).toBe(
      (await db.table('_seeds').count()) - (counts._modules ?? 0) - 1,
    );
  });

  it('removes only seed rows – real data stays', async () => {
    const real = await notes().create({ title: 'Meine echte Notiz', body: '', pinned: false });
    await applySeed(opts);
    expect((await notes().active().count()) > 1).toBe(true);
    await removeSeed();
    const left = await notes().active().toArray();
    expect(left.map((n) => n.id)).toEqual([real.id]);
    expect(await readSeedState()).toBeUndefined();
  });

  it('marks the seed batch in the import history as undone after removal', async () => {
    await applySeed(opts);
    expect((await db.table('_imports').toArray()).map((b) => b.status)).toEqual(['committed']);
    await removeSeed();
    const batches = await db.table('_imports').toArray();
    expect(batches.map((b) => b.status)).toEqual(['undone']);
    expect(typeof batches[0].undoneAt).toBe('number');
  });

  it('keeps seed rows out of the sync outbox and out of "upload everything"', async () => {
    await applySeed(opts);
    const storage = new DexieStorageAdapter(db);
    await notes().create({ title: 'Echt', body: '', pinned: false });
    await storage.markAllDirty();
    const batch = await storage.readOutbox(10_000);
    const ids = batch.entries.map((e) => e.id);
    expect(ids.some((id) => id.startsWith('seed-'))).toBe(false);
    expect(batch.entries.some((e) => e.collection === 'notes_note')).toBe(true);
  });

  it('seed sync is off by default and queues the rows once when switched on', async () => {
    await applySeed(opts);
    expect(await isSeedSyncOn(db)).toBe(false);
    await setSeedSync(true, db);
    const storage = new DexieStorageAdapter(db);
    const batch = await storage.readOutbox(100_000);
    expect(batch.entries.some((e) => e.id.startsWith('seed-notes-note'))).toBe(true);
    // Switched on once → removal now writes tombstones so the server forgets them too.
    await removeSeed();
    const row = await db.table('notes_note').get('seed-notes-note-0');
    expect(row?.deletedAt).not.toBeNull();
  });

  it('keeps seed rows out of backups', async () => {
    await applySeed(opts);
    await notes().create({ title: 'Echt', body: '', pinned: false });
    const backup = await createBackup(db);
    const rows = backup.tables['notes_note']!;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ title: 'Echt' });
  });
});

describe('auto fill', () => {
  it('fills a really empty database once and sets the banner', async () => {
    expect(await autoFillIfEmpty(db)).toBe(true);
    expect((await readSeedState())?.scale).toBe('medium');
    expect(await db.table('_meta').get('seed.banner')).toBeTruthy();
    // Second start: marker set, nothing happens even after removal.
    await removeSeed();
    expect(await autoFillIfEmpty(db)).toBe(false);
    expect(await notes().active().count()).toBe(0);
  }, 60_000);

  it('A10: a tap on "Mit Testdaten ansehen" fills again after a reset, never over real data', async () => {
    localStorage.setItem('tm-seed-autofilled', '1');
    expect(await autoFillIfEmpty(db)).toBe(false);
    expect(await autoFillIfEmpty(db, { asked: true })).toBe(true);
    await removeSeed();
    await notes().create({ title: 'Echt', body: '', pinned: false });
    expect(await autoFillIfEmpty(db, { asked: true })).toBe(false);
  }, 60_000);

  it('QA 8 (T5-F1): a tap fills an app that only holds settings and module switches', async () => {
    // The welcome card is shown for an app without entries (`appHasEntries`); the tap must not refuse silently
    // because of a changed setting or a switched module.
    await setSettings('module.subscriptions', { priceHint: false });
    await enableModule(manifest('notes'), db);
    expect(await autoFillIfEmpty(db)).toBe(false);
    expect(await autoFillIfEmpty(db, { asked: true })).toBe(true);
    expect(await notes().active().count()).toBeGreaterThan(0);
  }, 60_000);

  it('QA 8 (R2): counts the rows and sets the banner with the filled modules, before the hooks', async () => {
    const left: number[] = [];
    let atRowsWritten: Promise<[unknown, number, number]> | undefined;
    await autoFillIfEmpty(db, {
      asked: true,
      onProgress: (done, total) => left.push(total - done),
      // Read at once: the reads are queued before anything the hooks write afterwards.
      onRowsWritten: () => {
        atRowsWritten = Promise.all([
          db
            .table('_meta')
            .get('seed.banner')
            .then((r) => r?.value),
          notes().active().count(),
          db.table('accounts_vault').count(),
        ]);
      },
    });
    // Rows left to write only ever shrink, down to none.
    expect(left.at(-1)).toBe(0);
    expect([...left].sort((a, b) => b - a)).toEqual(left);
    const [banner, noteCount, vaults] = (await atRowsWritten)!;
    expect(banner).toBe(true);
    expect(noteCount).toBeGreaterThan(0);
    // The vault demo of the `afterSeed` hooks comes later.
    expect(vaults).toBe(0);
    expect(await db.table('accounts_vault').count()).toBe(1);
  }, 60_000);

  it('never touches an app that already has data', async () => {
    await notes().create({ title: 'Echt', body: '', pinned: false });
    expect(await autoFillIfEmpty(db)).toBe(false);
    expect(await notes().active().count()).toBe(1);
    expect(await readSeedState()).toBeUndefined();
  });

  it('creates the demo vault only when there is none', async () => {
    const spy = vi.fn();
    void spy;
    await autoFillIfEmpty(db);
    expect(await db.table('accounts_vault').count()).toBe(1);
  }, 60_000);
});

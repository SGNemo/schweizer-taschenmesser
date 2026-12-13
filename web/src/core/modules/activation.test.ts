import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bus } from '@/core/events';
import { createRepo } from '@/core/db/repo';
import { tableName } from '@/core/db/schema';
import { createTestDb } from '@/test-utils';
import type { TaschenmesserDB } from '@/core/db/db';
import example from '@/modules/example/manifest';
import {
  disableModule,
  enableModule,
  enableModuleIfUnset,
  enableModules,
  loadModuleStates,
  resolveStates,
  wipeModuleData,
} from './activation';
import { runMigrations } from './migrate';
import type { ModuleManifest } from './types';

let db: TaschenmesserDB;
beforeEach(() => {
  db = createTestDb();
});
afterEach(async () => {
  bus.clear();
  db.close();
  await db.delete();
});

const entries = (d: TaschenmesserDB) =>
  createRepo(tableName('example', 'entry'), example.dataSchema.collections.entry!.schema, d);

describe('module activation', () => {
  it('falls back to defaultEnabled without an explicit choice', () => {
    const states = resolveStates(
      [
        { ...example, id: 'a', defaultEnabled: true },
        { ...example, id: 'b', defaultEnabled: false },
      ],
      [],
    );
    expect(states).toEqual({ a: true, b: false });
  });

  it('enable → explicit state wins over default and emits an event', async () => {
    const seen = vi.fn();
    bus.on('module.enabled', seen);
    await enableModule(example, db);
    expect((await loadModuleStates([example], db)).example).toBe(true);
    expect(seen).toHaveBeenCalledWith({ moduleId: 'example' });
  });

  it('enableModules switches several on like enableModule each, new rows in one write (QA 8, Z8)', async () => {
    const a = { ...example, id: 'a', defaultEnabled: false };
    const b = { ...example, id: 'b', defaultEnabled: false };
    await disableModule(b, 'keep', db); // b has a row of its own: it is switched on through upsert
    const seen = vi.fn();
    bus.on('module.enabled', seen);
    await enableModules([a, b], db);
    expect(await loadModuleStates([a, b], db)).toEqual({ a: true, b: true });
    expect(seen.mock.calls).toEqual([[{ moduleId: 'a' }], [{ moduleId: 'b' }]]);
    expect(await db.table('_meta').get('moduleVersion.a')).toBeDefined();
  });

  it('disable with "keep" hides the module but retains its data', async () => {
    await enableModule(example, db);
    await entries(db).create({ title: 'keep me', done: false });
    await disableModule(example, 'keep', db);
    expect((await loadModuleStates([example], db)).example).toBe(false);
    expect(await entries(db).active().count()).toBe(1);
    await enableModule(example, db);
    expect(await entries(db).active().count()).toBe(1);
  });

  it('disable with "delete" writes tombstones and queues them for sync', async () => {
    await enableModule(example, db);
    const r = await entries(db).create({ title: 'bye', done: false });
    await db.table('_outbox').clear();
    await disableModule(example, 'delete', db);
    expect(await entries(db).active().count()).toBe(0);
    expect((await entries(db).table.get(r.id))?.deletedAt).not.toBeNull();
    expect(await db.table('_outbox').where('collection').equals('example_entry').count()).toBe(1);
  });

  it('enableModuleIfUnset switches a module on once and never against an explicit choice', async () => {
    const off = { ...example, defaultEnabled: false } as ModuleManifest;
    expect(await enableModuleIfUnset(off, db)).toBe(true);
    expect((await loadModuleStates([off], db))[off.id]).toBe(true);
    // The user switches it off: a later connection must not switch it on again.
    await disableModule(off, 'keep', db);
    expect(await enableModuleIfUnset(off, db)).toBe(false);
    expect((await loadModuleStates([off], db))[off.id]).toBe(false);
  });

  it('emits and awaits module.disabling before the state is written and before the wipe', async () => {
    await enableModule(example, db);
    await entries(db).create({ title: 'still here', done: false });
    const seen: string[] = [];
    bus.on('module.disabling', async ({ moduleId, policy }) => {
      await new Promise((r) => setTimeout(r, 5));
      seen.push(`disabling:${moduleId}:${policy}`);
      // Nothing has happened yet: the module is still on and its data untouched.
      expect((await loadModuleStates([example], db)).example).toBe(true);
      expect(await entries(db).active().count()).toBe(1);
    });
    bus.on('module.disabled', ({ moduleId }) => void seen.push(`disabled:${moduleId}`));
    await disableModule(example, 'delete', db);
    expect(seen).toEqual(['disabling:example:delete', 'disabled:example']);
    expect((await loadModuleStates([example], db)).example).toBe(false);
    expect(await entries(db).active().count()).toBe(0);
  });

  it('a throwing module.disabling listener never stops the state write or the wipe', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    await enableModule(example, db);
    await entries(db).create({ title: 'bye', done: false });
    bus.on('module.disabling', () => {
      throw new Error('listener bug');
    });
    await disableModule(example, 'delete', db);
    expect((await loadModuleStates([example], db)).example).toBe(false);
    expect(await entries(db).active().count()).toBe(0);
    expect(err).toHaveBeenCalled();
    err.mockRestore();
  });

  it('wipeModuleData is safe on empty modules', async () => {
    await expect(wipeModuleData(example, db)).resolves.toBeUndefined();
  });
});

describe('module migrations', () => {
  const v2: ModuleManifest = {
    ...example,
    version: 2,
    migrations: {
      2: (ctx) => ctx.forEachRecord('entry', (r) => ({ note: `migrated:${String(r.title)}` })),
    },
  };

  it('treats a first-seen module as current and stores its version', async () => {
    await runMigrations(example, db);
    expect((await db.table('_meta').get('moduleVersion.example'))?.value).toBe(1);
  });

  it('runs pending migrations once and records the new version', async () => {
    await runMigrations(example, db); // installed = 1
    await entries(db).create({ title: 'a', done: false });
    await runMigrations(v2, db);
    const rows = await entries(db).active().toArray();
    expect(rows[0]?.note).toBe('migrated:a');
    // Second run must not re-apply.
    await entries(db).update(rows[0]!.id, { note: 'edited' });
    await runMigrations(v2, db);
    expect((await entries(db).active().toArray())[0]?.note).toBe('edited');
  });

  it('skips a record the steps cannot migrate, migrates the rest and runs once', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await runMigrations(example, db);
    await entries(db).create({ title: 'good', done: false });
    const bad = await entries(db).create({ title: 'bad', done: false });
    const third = vi.fn((r: Record<string, unknown>) => ({ note: `${String(r.note)}+3` }));
    // Step 2 turns "bad" into an invalid row (title must not be empty): the repo refuses it.
    const strict: ModuleManifest = {
      ...example,
      version: 3,
      migrations: {
        2: (ctx) =>
          ctx.forEachRecord('entry', (r) =>
            r.title === 'bad' ? { title: '' } : { note: `migrated:${String(r.title)}` },
          ),
        3: (ctx) => ctx.forEachRecord('entry', third),
      },
    };
    await expect(runMigrations(strict, db)).resolves.toEqual({ skipped: 1 });
    const rows = await entries(db).active().toArray();
    expect(rows.find((r) => r.title === 'good')?.note).toBe('migrated:good+3');
    expect(rows.find((r) => r.id === bad.id)?.title).toBe('bad');
    // The later step never sees the skipped row; the version is recorded (steps run once).
    expect(third).toHaveBeenCalledTimes(1);
    expect((await db.table('_meta').get('moduleVersion.example'))?.value).toBe(3);
    // The log names module, collection and id, never a value.
    expect(String(warn.mock.calls[0]?.[0])).toContain(`example/entry ${bad.id}`);
    expect(JSON.stringify(warn.mock.calls)).not.toContain('bad"');
    warn.mockRestore();
  });

  it('a storage failure fails the whole run and keeps the version (no row is marked done)', async () => {
    await runMigrations(example, db);
    await entries(db).create({ title: 'a', done: false });
    const full: ModuleManifest = {
      ...v2,
      migrations: {
        2: (ctx) =>
          ctx.forEachRecord('entry', () => {
            throw new DOMException('full', 'QuotaExceededError');
          }),
      },
    };
    await expect(runMigrations(full, db)).rejects.toThrow('full');
    expect((await db.table('_meta').get('moduleVersion.example'))?.value).toBe(1);
  });
});

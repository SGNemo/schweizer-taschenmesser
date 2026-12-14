import { afterEach, describe, expect, it } from 'vitest';
import type { TaschenmesserDB } from '@/core/db/db';
import { syncedTableNames } from '@/core/db/schema';
import { allManifests } from '@/core/modules/registry';
import { createTestDb } from '@/test-utils';
import { createBackup, parseBackup, serializeBackup, BACKUP_VERSION } from './backup';
import { serializeSealedBackup } from './encrypted';
import { isFromNewerApp, readOrigin } from './origin';
import { preview, restoreBackup } from './restore';
import { verifyBackup } from './verify';

const dbs: TaschenmesserDB[] = [];
const newDb = () => {
  const db = createTestDb();
  dbs.push(db);
  return db;
};
afterEach(async () => {
  for (const d of dbs.splice(0)) {
    d.close();
    await d.delete();
  }
});

const notes = allManifests.find((m) => m.id === 'notes')!;
const base = { format: 'taschenmesser-backup', version: 1, exportedAt: 'x', tables: {} };

describe('backup origin header', () => {
  it('a new backup names its schema and module versions, format version stays 1', async () => {
    const db = newDb();
    const backup = await createBackup(db);
    expect(backup.version).toBe(BACKUP_VERSION);
    expect(BACKUP_VERSION).toBe(1);
    expect(backup.schemaVersion).toBe(db.verno);
    expect(backup.moduleVersions).toMatchObject({ notes: notes.version });
    expect(Object.keys(backup.moduleVersions!).sort()).toEqual(
      allManifests.map((m) => m.id).sort(),
    );

    const parsed = parseBackup(await serializeSealedBackup(backup, { readable: true }));
    expect(parsed.ok && parsed.backup.moduleVersions).toEqual(backup.moduleVersions);
    expect(parsed.ok && parsed.backup.schemaVersion).toBe(db.verno);
  });

  it('a file without origin fields (older app) parses as before', () => {
    const parsed = parseBackup(JSON.stringify(base));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.backup).not.toHaveProperty('schemaVersion');
    expect(parsed.backup).not.toHaveProperty('moduleVersions');
    expect(isFromNewerApp(parsed.backup)).toBe(false);
  });

  it('origin fields that do not fit are left out, never refuse the file', () => {
    const odd = { ...base, appVersion: 7, schemaVersion: 'x', moduleVersions: { notes: -1 } };
    const parsed = parseBackup(JSON.stringify(odd));
    expect(parsed.ok).toBe(true);
    expect(readOrigin(odd)).toEqual({});
    expect(readOrigin({ appVersion: '9.0.0', schemaVersion: 3 })).toEqual({
      appVersion: '9.0.0',
      schemaVersion: 3,
    });
  });
});

describe('isFromNewerApp', () => {
  const manifests = [{ id: 'notes', version: 2 }];
  it('is newer when the schema or one module version is above this app', () => {
    expect(isFromNewerApp({ schemaVersion: 11 }, 10, manifests)).toBe(true);
    expect(isFromNewerApp({ moduleVersions: { notes: 3 } }, 10, manifests)).toBe(true);
  });
  it('is not newer for equal or older versions, or for modules this app does not have', () => {
    expect(isFromNewerApp({ schemaVersion: 10, moduleVersions: { notes: 2 } }, 10, manifests)).toBe(
      false,
    );
    expect(isFromNewerApp({ schemaVersion: 4, moduleVersions: { notes: 1 } }, 10, manifests)).toBe(
      false,
    );
    expect(isFromNewerApp({ moduleVersions: { future: 9 } }, 10, manifests)).toBe(false);
  });
});

describe('newer backup: warn and allow (decision 2)', () => {
  const newer = async () => {
    const backup = await createBackup(newDb());
    return { ...backup, moduleVersions: { ...backup.moduleVersions, notes: notes.version + 1 } };
  };

  it('the restore preview says so', async () => {
    const plan = await preview(await newer(), 'merge', newDb());
    expect(plan.newerApp).toBe(true);
    const same = await preview(await createBackup(newDb()), 'merge', newDb());
    expect(same.newerApp).toBe(false);
  });

  it('the backup check says so and still passes', async () => {
    const report = await verifyBackup(serializeBackup(await newer()), undefined, {
      tableNames: syncedTableNames(allManifests),
      createTempDb: newDb,
    });
    expect(report.ok).toBe(true);
    expect(report.newerApp).toBe(true);
  });
});

describe('device version rows in a replace restore', () => {
  it('are neither deleted nor reset with winning stamps; they merge', async () => {
    const db = newDb();
    const old = {
      id: 'device.other',
      deletedAt: null,
      modules: { notes: [[1, '1700000000000-0000-other']] },
    };
    const file = await createBackup(newDb());
    file.tables._settings = [
      {
        ...old,
        _f: { modules: '1700000000000-0000-other', deletedAt: '1700000000000-0000-other' },
      },
    ] as never;
    const newer = { notes: [[2, '1800000000000-0000-other']] };
    await db.table('_settings').bulkPut([
      {
        id: 'device.other',
        deletedAt: null,
        modules: newer,
        _f: { modules: '1800000000000-0000-other', deletedAt: '1800000000000-0000-other' },
      },
      {
        id: 'device.mine',
        deletedAt: null,
        modules: {},
        _f: { modules: '1800000000000-0000-mine' },
      },
    ]);
    const plan = await preview(file, 'replace', db);
    expect(plan.totals.removed).toBe(0);
    expect(plan.modules.find((m) => m.module === 'core')).toMatchObject({
      unchanged: 1,
      replaced: 0,
    });
    const { summary } = await restoreBackup(file, 'replace', {
      database: db,
      safety: async () => 'safety',
    });
    expect(summary.removed).toBe(0);
    expect((await db.table('_settings').get('device.other')).modules).toEqual(newer);
    expect((await db.table('_settings').get('device.mine')).deletedAt).toBeNull();
  });
});

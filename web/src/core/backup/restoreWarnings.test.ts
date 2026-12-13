import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRepo } from '@/core/db/repo';
import { allManifests } from '@/core/modules/registry';
import { createTestDb } from '@/test-utils';
import { createBackup } from './backup';
import { restoreBackup } from './restore';

// A follow-up step after the commit fails: the restore itself is done and must say so.
vi.mock('@/core/db/appMigrations', () => ({
  runAppMigrations: vi.fn(async () => {
    throw new Error('copy failed');
  }),
}));

const schema = allManifests.find((m) => m.id === 'example')!.dataSchema.collections.entry!.schema;
const db = createTestDb();
afterEach(async () => {
  vi.restoreAllMocks();
});

describe('restoreBackup: steps after the commit', () => {
  it('turns a failing follow-up step into a warning, the data stays restored', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const repo = createRepo('example_entry', schema, db);
    await repo.create({ title: 'im Backup', done: false });
    const backup = await createBackup(db);
    await repo.create({ title: 'danach', done: false });

    const result = await restoreBackup(backup, 'replace', {
      database: db,
      safety: async () => 'copy',
    });
    expect(result.warnings).toContain('app-migrations');
    expect(result.summary.records).toBeGreaterThan(0);
    const titles = (await repo.active().toArray()).map((r) => r.title);
    expect(titles).toEqual(['im Backup']);
    expect(warn).toHaveBeenCalledWith('[restore] app-migrations failed after commit:', 'Error');
    db.close();
    await db.delete();
  });
});

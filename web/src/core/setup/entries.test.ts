import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { allManifests } from '@/core/modules/registry';
import { appHasEntries } from './detect';

const tables = ['finance_account', 'finance_category', 'todos_task', '_settings'];
beforeEach(async () => {
  for (const name of tables) await db.table(name).clear();
});

describe('appHasEntries (QA round 7, Ü3: the setup line goes away with the first entries)', () => {
  it('is false for defaults the app makes itself (the finance account and categories)', async () => {
    const { ensureDefaults } = await import('@/modules/finance/repo');
    await ensureDefaults();
    expect(await db.table('finance_category').count()).toBeGreaterThan(0);
    expect(await appHasEntries(db, allManifests)).toBe(false);
  });

  it('is true for a row the person made, also for test data, and false for a deleted one', async () => {
    await db.table('todos_task').put({ id: 'seed-todos-task-1', title: 'x' });
    expect(await appHasEntries(db, allManifests)).toBe(true);
    await db.table('todos_task').clear();
    await db.table('todos_task').put({ id: crypto.randomUUID(), title: 'x', deletedAt: 5 });
    expect(await appHasEntries(db, allManifests)).toBe(false);
    await db.table('todos_task').put({ id: crypto.randomUUID(), title: 'y' });
    expect(await appHasEntries(db, allManifests)).toBe(true);
  });
});

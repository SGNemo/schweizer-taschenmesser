import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { tableName } from '@/core/db/schema';
import { allManifests } from '@/core/modules/registry';
import {
  appHasData,
  appHasEntries,
  decideFreshStart,
  entriesByModule,
  FRESH_START_KEY,
} from './detect';

// Brave on the PC ended these wide transactions early (2026-12): every one of them fails like that here.
vi.mock('@/core/db/tx', () => {
  const early = () => {
    const e = new Error('Transaction committed too early');
    e.name = 'PrematureCommitError';
    return Promise.reject(e);
  };
  return { readTransaction: early, rwTransaction: early };
});

const first = allManifests.find((m) =>
  Object.values(m.dataSchema.collections).some((c) => !c.local),
)!;
const [collection] = Object.entries(first.dataSchema.collections).find(([, c]) => !c.local)!;
const dataTable = tableName(first.id, collection);

beforeEach(async () => {
  for (const name of ['_meta', '_modules', '_settings', '_imports', '_secrets', dataTable])
    await db.table(name).clear();
});

describe('start checks when the transaction commits too early', () => {
  it('a fresh app still starts fresh and notes the answer', async () => {
    expect(await decideFreshStart()).toBe(true);
    expect((await db.table('_meta').get(FRESH_START_KEY))?.value).toBe(true);
  });

  it('an app with data is still no fresh installation', async () => {
    await db.table(dataTable).put({ id: 'seed-1' });
    expect(await decideFreshStart()).toBe(false);
    expect(await appHasData()).toBe(true);
    expect(await appHasEntries()).toBe(true);
    expect(await entriesByModule()).toEqual({ [first.id]: 1 });
  });
});

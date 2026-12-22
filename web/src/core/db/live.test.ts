import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { createTestDb } from '@/test-utils';
import type { TaschenmesserDB } from './db';
import { live, notDeleted } from './live';
import { rwTransaction } from './tx';
import { createRepo, type Repo } from './repo';

const schema = z.object({ title: z.string(), done: z.boolean().default(false) });

let db: TaschenmesserDB;
let repo: Repo<z.output<typeof schema>>;

beforeEach(async () => {
  db = createTestDb();
  repo = createRepo('example_entry', schema, db);
  await repo.createMany(
    ['c', 'a', 'gone', 'b'].map((title) => ({ data: { title, done: title === 'a' }, id: title })),
  );
  await repo.remove('gone');
});
afterEach(async () => {
  vi.restoreAllMocks();
  db.close();
  await db.delete();
});

const titles = (rows: { title: string }[]) => rows.map((r) => r.title);

describe('live rows', () => {
  it('reads and counts without a cursor and without the tombstones', async () => {
    const cursor = vi.spyOn(IDBObjectStore.prototype, 'openCursor');
    expect(titles(await repo.active().toArray())).toEqual(['a', 'b', 'c']);
    expect(await repo.active().count()).toBe(3);
    expect(titles(await repo.active().sortBy('title'))).toEqual(['a', 'b', 'c']);
    expect(
      titles(
        await repo
          .active()
          .filter((r) => r.done)
          .toArray(),
      ),
    ).toEqual(['a']);
    const open = (r: { done: boolean }) => !r.done;
    expect(
      await live(repo.table.toCollection(), open)
        .and((r) => r.title > 'b')
        .count(),
    ).toBe(1);
    expect(cursor).not.toHaveBeenCalled();
  });

  it('gives what Dexie gives for every way to go on', async () => {
    const slow = () => repo.table.toCollection().filter(notDeleted);
    const ways: Record<string, (c: ReturnType<typeof slow>) => PromiseLike<unknown>> = {
      toArray: (c) => c.toArray(),
      'toArray(then)': (c) => c.toArray((l) => l.length),
      count: (c) => c.count(),
      'count(then)': (c) => c.count((n) => n + 1),
      sortBy: (c) => c.sortBy('title'),
      first: (c) => c.first(),
      last: (c) => c.last(),
      primaryKeys: (c) => c.primaryKeys(),
      filter: (c) => c.filter((r) => r.done).toArray(),
      and: (c) => c.and((r) => !r.done).count(),
      limit: (c) => c.limit(2).toArray(),
      offset: (c) => c.offset(1).toArray(),
      'offset + limit + filter': (c) =>
        c
          .offset(1)
          .limit(1)
          .filter((r) => !r.done)
          .toArray(),
      reverse: (c) => c.reverse().toArray(),
      'reverse + sortBy': (c) => c.reverse().sortBy('title'),
      until: (c) => c.until((r) => r.title === 'b').toArray(),
      distinct: (c) => c.distinct().toArray(),
      'filter + first': (c) => c.filter((r) => !r.done).first(),
      'filter + sortBy': (c) => c.filter((r) => !r.done).sortBy('title'),
      'filter + limit': (c) =>
        c
          .filter((r) => !r.done)
          .limit(1)
          .toArray(),
      clone: (c) => c.clone().toArray(),
    };
    for (const [name, way] of Object.entries(ways))
      expect(await way(repo.active()), name).toEqual(await way(slow()));
  });

  it('keeps the range and order of an index', async () => {
    const range = () => repo.table.where('id').between('a', 'c', true, true);
    expect(titles(await live(range()).toArray())).toEqual(['a', 'b', 'c']);
    expect(await live(range()).count()).toBe(3);
    expect(titles(await live(range()).limit(2).toArray())).toEqual(['a', 'b']);
  });

  it('works inside a transaction', async () => {
    await rwTransaction(db, ['example_entry'], async () => {
      expect(await repo.active().count()).toBe(3);
      expect(await repo.active().toArray()).toHaveLength(3);
    });
  });
});

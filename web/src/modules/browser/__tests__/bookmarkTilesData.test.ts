import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { bookmarkRepo } from '../repo';
import { loadBookmarkTiles } from '../widgets/data';

beforeEach(async () => {
  await db.table('browser_bookmark').clear();
});

describe('loadBookmarkTiles', () => {
  it('returns the first max marks and the total without tombstones', async () => {
    for (let i = 0; i < 5; i++) {
      await bookmarkRepo.create({ title: `Mark ${i}`, url: `https://m${i}.example.org/` });
    }
    const gone = await bookmarkRepo.create({ title: 'weg', url: 'https://gone.example.org/' });
    await bookmarkRepo.remove(gone.id);
    const { marks, total } = await loadBookmarkTiles(3);
    expect(marks).toHaveLength(3);
    expect(total).toBe(5);
    expect(marks.map((m) => m.title)).not.toContain('weg');
  });
});

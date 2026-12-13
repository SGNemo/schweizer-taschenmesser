import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { itemRepo } from '../repo';
import { itemSchema } from '../schema';
import { loadLinks } from '../widgets/data';

const item = (over: Record<string, unknown>) => itemSchema.parse({ title: 'x', ...over });

beforeEach(async () => {
  await db.table('bookmarks_item').clear();
});

describe('loadLinks', () => {
  it('returns only live links with a valid http(s) url', async () => {
    await itemRepo.create(item({ title: 'Gut', kind: 'link', url: 'https://example.org/' }));
    await itemRepo.create(item({ title: 'Kaputt', kind: 'link', url: 'javascript:alert(1)' }));
    await itemRepo.create(item({ title: 'Ohne', kind: 'link' }));
    await itemRepo.create(item({ title: 'Notiz', kind: 'read', url: 'https://example.org/n' }));
    const gone = await itemRepo.create(
      item({ title: 'Weg', kind: 'link', url: 'https://gone.example.org/' }),
    );
    await itemRepo.remove(gone.id);
    const { links } = await loadLinks();
    expect(links.map((l) => l.title)).toEqual(['Gut']);
  });
});

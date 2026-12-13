import { beforeEach, afterEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { setNow } from '@/core/time/now';
import { SCRATCH_ID } from '../logic';
import { noteRepo } from '../repo';
import { loadRecentNotes } from '../widgets/data';

const page = (title: string, id?: string) =>
  noteRepo.create({ title, body: '', pinned: false, notebookId: null, order: 0 }, id ? { id } : {});

let clock = 0;
beforeEach(async () => {
  clock = new Date(2026, 10, 3, 10, 0).getTime();
  setNow(() => (clock += 1000));
  await db.table('notes_note').clear();
});
afterEach(() => setNow());

describe('loadRecentNotes', () => {
  it('returns the scratch pad and the three newest live pages, scratch not among them', async () => {
    await page('Zettel', SCRATCH_ID);
    await page('eins');
    await page('zwei');
    const gone = await page('weg');
    await page('drei');
    await page('vier');
    await noteRepo.remove(gone.id);
    await noteRepo.update(SCRATCH_ID, { body: 'neu' }); // newest of all, still not in `recent`

    const { scratch, recent } = await loadRecentNotes();
    expect(scratch?.id).toBe(SCRATCH_ID);
    expect(recent.map((n) => n.title)).toEqual(['vier', 'drei', 'zwei']);
  });
});

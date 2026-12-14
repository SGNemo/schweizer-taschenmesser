import { beforeEach, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { resetUndoJournal, undoLast } from '@/core/undo';
import { changeWithUndo } from '@/core/undo/withToast';
import { noteRepo } from '../repo';
import { noteSchema } from '../schema';

beforeEach(async () => {
  await db.table('notes_note').clear();
  resetUndoJournal();
});

// NotesPage moves a page with exactly this call (the notebook picker's onPick).
it('moving a page to a notebook can be undone', async () => {
  const page = await noteRepo.create(noteSchema.parse({ title: 'Idee', notebookId: 'nb1' }));
  await changeWithUndo(() => noteRepo.update(page.id, { notebookId: 'nb2' }));
  expect((await noteRepo.get(page.id))?.notebookId).toBe('nb2');
  expect(await undoLast()).toBeDefined();
  expect((await noteRepo.get(page.id))?.notebookId).toBe('nb1');
});

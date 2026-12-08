// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { resetUndoJournal, undoLast } from '@/core/undo';
import { ListEditor } from '../components/ListEditor';
import { listRepo, taskRepo } from '../repo';

beforeEach(async () => {
  await db.table('todos_list').clear();
  await db.table('todos_task').clear();
  resetUndoJournal();
});

describe('deleting a list from its editor is undoable', () => {
  it('„Liste löschen“ then undo brings the list and its tasks back', async () => {
    const list = await listRepo.create({ name: 'Garten', order: 1 });
    await taskRepo.create({ listId: list.id, title: 'Rasen', done: false, priority: 1, order: 0 });
    const onClose = vi.fn();
    render(<ListEditor target={list} nextOrder={2} onClose={onClose} />);
    await userEvent.setup().click(screen.getByRole('button', { name: /löschen/i }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(await listRepo.active().count()).toBe(0);
    expect(await taskRepo.active().count()).toBe(0);

    expect(await undoLast()).toBeDefined();
    expect((await listRepo.active().toArray()).map((l) => l.name)).toEqual(['Garten']);
    expect((await taskRepo.active().toArray()).map((x) => x.title)).toEqual(['Rasen']);
  });
});

// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { tNotes } from '@/strings.notes';
import { NotePane, type NotePaneProps } from '../components/NotePane';
import { loadDraft } from '../editor/draft';
import { noteRepo } from '../repo';

// The save line never says „Gespeichert“ for a write that failed or for a page that was emptied
// (an empty page is never stored: the last text stays). Invented data only.
const props = (existing: NotePaneProps['existing']): NotePaneProps => ({
  existing,
  scratch: false,
  prefs: { width: 'narrow', wordCount: false, view: 'list' },
  focusMode: false,
  notebookId: null,
  linkTitles: () => [],
  onOpenLink: vi.fn(),
  onTodo: vi.fn(),
  backlinks: [],
  onOpenPage: vi.fn(),
  onCreated: vi.fn(),
  onDeleted: vi.fn(),
  focusOnOpen: false,
});

const footer = () => screen.getByText((_, el) => el?.tagName === 'FOOTER');

beforeEach(async () => {
  localStorage.clear();
  await db.table('notes_note').clear();
});
afterEach(() => vi.restoreAllMocks());

async function page(title: string, body: string) {
  const note = await noteRepo.create({ title, body, pinned: false, notebookId: null, order: 0 });
  render(
    <MemoryRouter>
      <NotePane {...props(note)} />
    </MemoryRouter>,
  );
  return note;
}

describe('notes: the save line', () => {
  it('says a failed write was not saved and keeps the draft', async () => {
    const note = await page('Einkauf', '');
    vi.spyOn(noteRepo, 'update').mockRejectedValue(new Error('disk full'));
    fireEvent.change(screen.getByLabelText(tNotes.titleLabel), {
      target: { value: 'Einkauf Samstag' },
    });
    await waitFor(() => expect(footer()).toHaveTextContent(tNotes.saveFailed), { timeout: 3000 });
    expect(footer()).not.toHaveTextContent(tNotes.saved);
    expect(loadDraft(note.id)?.title).toBe('Einkauf Samstag');
  });

  it('says an emptied page is not stored instead of „Gespeichert“', async () => {
    const note = await page('Einkauf', '');
    const update = vi.spyOn(noteRepo, 'update');
    fireEvent.change(screen.getByLabelText(tNotes.titleLabel), { target: { value: '' } });
    await waitFor(() => expect(footer()).toHaveTextContent(tNotes.emptyKept), { timeout: 3000 });
    expect(update).not.toHaveBeenCalled();
    expect((await noteRepo.get(note.id))?.title).toBe('Einkauf');
  });

  it('a new page typed and cleared before it was stored says so, and nothing is created', async () => {
    render(
      <MemoryRouter>
        <NotePane {...props(null)} />
      </MemoryRouter>,
    );
    const create = vi.spyOn(noteRepo, 'create');
    const title = screen.getByLabelText(tNotes.titleLabel);
    fireEvent.change(title, { target: { value: 'Einkauf' } });
    fireEvent.change(title, { target: { value: '' } });
    await waitFor(() => expect(footer()).toHaveTextContent(tNotes.emptyNew), { timeout: 3000 });
    expect(footer()).not.toHaveTextContent(tNotes.saved);
    expect(create).not.toHaveBeenCalled();
  });
});

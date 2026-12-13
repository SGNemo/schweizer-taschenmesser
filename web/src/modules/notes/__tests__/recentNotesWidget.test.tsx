// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { setNow } from '@/core/time/now';
import { t } from '@/strings';
import { tNotes } from '@/strings.notes';
import { SCRATCH_ID } from '../logic';
import { noteRepo } from '../repo';
import RecentNotesWidget from '../widgets/RecentNotesWidget';

const draw = () =>
  render(
    <MemoryRouter>
      <RecentNotesWidget />
    </MemoryRouter>,
  );
const page = (title: string, body = '') =>
  noteRepo.create({ title, body, pinned: false, notebookId: null, order: 0 });

let clock = 0;
beforeEach(async () => {
  clock = new Date(2026, 10, 3, 10, 0).getTime();
  // A strictly later stamp for every write, so "changed last" is deterministic.
  setNow(() => (clock += 1000));
  await db.table('notes_note').clear();
});
afterEach(() => {
  cleanup();
  setNow();
});

describe('notes widget (scratch pad and last pages)', () => {
  it('shows the empty state with one action that opens a new page', async () => {
    draw();
    expect(await screen.findByText(tNotes.widgetEmpty)).toBeVisible();
    expect(screen.getByRole('link', { name: t.homeEmpty.notes })).toHaveAttribute(
      'href',
      '/notes?new=1',
    );
  });

  it('shows the scratch pad as a sheet that links to the notes page', async () => {
    await noteRepo.create(
      { title: '', body: 'Milch und Brot', pinned: false, notebookId: null, order: 0 },
      { id: SCRATCH_ID },
    );
    draw();
    const link = await screen.findByRole('link', { name: new RegExp(tNotes.scratch) });
    expect(link).toHaveAttribute('href', '/notes');
    expect(within(link).getByText('Milch und Brot')).toBeVisible();
    expect(screen.queryByText(tNotes.widgetEmpty)).toBeNull();
  });

  it('does not show an emptied scratch pad as a sheet', async () => {
    // A pad without text (a note needs a title or a body to be stored) is no sheet.
    await noteRepo.create(
      { title: 'Zettel', body: '', pinned: false, notebookId: null, order: 0 },
      { id: SCRATCH_ID },
    );
    await page('Reise');
    draw();
    expect(await screen.findByText('Reise')).toBeVisible();
    expect(screen.queryByRole('link', { name: new RegExp(tNotes.scratch) })).toBeNull();
  });

  it('lists the three pages changed last, newest first, without the scratch pad among them', async () => {
    await page('Eins');
    await page('Zwei');
    await page('Drei');
    await page('Vier');
    await noteRepo.create(
      { title: '', body: 'Zettel', pinned: false, notebookId: null, order: 0 },
      { id: SCRATCH_ID },
    );
    draw();
    await screen.findByText('Vier');
    const items = screen.getAllByRole('listitem').map((li) => li.textContent);
    expect(items).toEqual(['Vier', 'Drei', 'Zwei']);
  });

  it('names an untitled page by the first line of its text', async () => {
    await page('', 'Erste Zeile\nzweite');
    draw();
    expect(await screen.findByText('Erste Zeile')).toBeVisible();
  });

  it('leaves deleted pages out', async () => {
    const gone = await page('Weg');
    await page('Da');
    await noteRepo.remove(gone.id);
    draw();
    expect(await screen.findByText('Da')).toBeVisible();
    expect(screen.queryByText('Weg')).toBeNull();
  });
});

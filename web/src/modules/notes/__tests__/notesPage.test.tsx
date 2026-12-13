// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { setNow } from '@/core/time/now';
import { tNotes } from '@/strings.notes';
import { noteRepo } from '../repo';
import NotesPage from '../routes/NotesPage';

/** A window that is wide enough for the list beside the page (the page asks `(min-width: 900px)`). */
function stubWindow(wide: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: wide && query.includes('min-width'),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
  }));
}

const draw = (url = '/notes') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <NotesPage />
    </MemoryRouter>,
  );
const page = (title: string, body = 'Text') =>
  noteRepo.create({ title, body, pinned: false, notebookId: null, order: 0 });

// The page remembers its last choice for a minute (module scope): every test starts ten minutes after the last.
let clock = new Date(2026, 10, 3, 10, 0).getTime();
beforeEach(async () => {
  clock += 10 * 60_000;
  setNow(() => clock);
  localStorage.clear();
  await db.table('notes_note').clear();
  await db.table('notes_notebook').clear();
  Element.prototype.scrollIntoView = () => undefined;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  setNow();
});

describe('notes page', () => {
  it('has the page title and an entry for a new page', async () => {
    stubWindow(true);
    draw();
    expect(await screen.findByRole('heading', { level: 1, name: tNotes.title })).toBeVisible();
    expect(screen.getAllByRole('button', { name: tNotes.newPage }).length).toBeGreaterThan(0);
  });

  it('lists the pages in a labelled navigation, with a way to search', async () => {
    stubWindow(true);
    await page('Einkauf');
    await page('Reise');
    draw();
    const nav = await screen.findByRole('navigation', { name: tNotes.pages });
    expect(await within(nav).findByText('Einkauf')).toBeVisible();
    expect(within(nav).getByText('Reise')).toBeVisible();
    // The search waits behind its icon button, which has a name.
    expect(within(nav).getByRole('button', { name: tNotes.search })).toBeVisible();
  });

  it('opens a page from the list in the editor', async () => {
    stubWindow(true);
    const p = await page('Einkauf', 'Milch und Brot');
    draw();
    const nav = await screen.findByRole('navigation', { name: tNotes.pages });
    await userEvent.click(await within(nav).findByText('Einkauf'));
    expect(await screen.findByRole('textbox', { name: 'Text der Seite' })).toBeInTheDocument();
    expect(await screen.findByDisplayValue('Einkauf')).toBeInTheDocument();
    expect(localStorage.getItem('tm-notes-last')).toBe(p.id);
  });

  it('filters the list while searching and says when nothing matches', async () => {
    stubWindow(true);
    await page('Einkauf');
    await page('Reise');
    draw();
    const nav = await screen.findByRole('navigation', { name: tNotes.pages });
    await within(nav).findByText('Einkauf');
    await userEvent.click(within(nav).getByRole('button', { name: tNotes.search }));
    const field = await within(nav).findByRole('searchbox', { name: tNotes.search });
    await userEvent.type(field, 'reis');
    await waitFor(() => expect(within(nav).queryByText('Einkauf')).toBeNull());
    expect(within(nav).getByText('Reise')).toBeVisible();
    await userEvent.clear(field);
    await userEvent.type(field, 'zzz');
    expect(await screen.findByTestId('notes-empty')).toHaveTextContent(tNotes.emptyFiltered);
  });

  it('opens an empty new page for ?new=1 and creates it with the typed title', async () => {
    stubWindow(true);
    draw('/notes?new=1');
    const title = await screen.findByRole('textbox', { name: /Titel/ });
    await userEvent.type(title, 'Frisch');
    await waitFor(
      async () => {
        const all = await noteRepo.active().toArray();
        expect(all.map((n) => n.title)).toContain('Frisch');
      },
      { timeout: 3000 },
    );
    await act(async () => undefined);
  });

  it('on a narrow screen the list comes first and no page is open', async () => {
    stubWindow(false);
    await page('Einkauf');
    draw();
    const nav = await screen.findByRole('navigation', { name: tNotes.pages });
    expect(await within(nav).findByText('Einkauf')).toBeVisible();
    expect(screen.queryByRole('textbox', { name: 'Text der Seite' })).toBeNull();
  });
});

// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { FolderTabs } from '@/ui/FolderTabs';
import { PageList, type PageListProps } from '../components/PageList';
import { headMenuItems } from '../components/pageMenu';

const props = (over: Partial<PageListProps> = {}): PageListProps => ({
  pages: [],
  books: [],
  filter: 'all',
  onFilter: vi.fn(),
  sort: 'recent',
  query: '',
  onQuery: vi.fn(),
  activeId: null,
  openIds: [],
  showOpenList: false,
  onOpen: vi.fn(),
  onCloseTab: vi.fn(),
  onNewPage: vi.fn(),
  onClearScratch: vi.fn(),
  view: 'list',
  onView: vi.fn(),
  onNewNotebook: vi.fn(),
  onEditNotebook: vi.fn(),
  onTogglePin: vi.fn(),
  onMove: vi.fn(),
  onDelete: vi.fn(),
  onReorder: vi.fn(),
  onOpenTrash: vi.fn(),
  onExport: vi.fn(),
  onImport: vi.fn(),
  ...over,
});

describe('PageList controls (U22: fewer rows before the first note)', () => {
  it('keeps the search behind an icon until it is opened, then focuses the field', async () => {
    render(<PageList {...props()} />);
    expect(screen.queryByRole('searchbox')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Notizen durchsuchen' }));
    expect(screen.getByRole('searchbox')).toHaveFocus();
  });

  it('shows the field right away while a search is active', () => {
    render(<PageList {...props({ query: 'gurken' })} />);
    expect(screen.getByRole('searchbox')).toHaveValue('gurken');
  });

  it('keeps the field while it has the focus, also when a returning search is cleared', async () => {
    const { rerender } = render(<PageList {...props({ query: 'gurken' })} />);
    const box = screen.getByRole('searchbox');
    await userEvent.click(box);
    rerender(<PageList {...props({ query: '' })} />);
    expect(screen.getByRole('searchbox')).toHaveFocus();
  });

  it('holds no ⋯ of its own: templates and sort order are in the head’s ⋯ (QA 7 M8)', () => {
    render(<PageList {...props()} />);
    expect(screen.queryByRole('combobox', { name: 'Sortierung' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Vorlagen und Sortierung' })).toBeNull();
  });

  it('gives the scratch pad’s row its ⋯ with „Schmierzettel leeren“ (QA 7 M9)', async () => {
    const onClearScratch = vi.fn();
    const scratch = {
      id: 'scratch',
      title: 'Schmierzettel',
      body: 'Paket abholen',
      pinned: true,
      notebookId: null,
      order: 0,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      deviceId: 'd',
      deletedAt: null,
      _f: {},
    } as unknown as NonNullable<PageListProps['pages']>[number];
    render(<PageList {...props({ pages: [scratch], onClearScratch })} />);
    await userEvent.click(screen.getByRole('button', { name: 'Schmierzettel: weitere Aktionen' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Schmierzettel leeren' }));
    expect(onClearScratch).toHaveBeenCalledOnce();
  });

  it('the head’s ⋯: page tools first, then templates and the sort order (QA 7 M8)', () => {
    const onSort = vi.fn();
    const items = headMenuItems({
      onHistory: vi.fn(),
      writing: { on: true, toggle: vi.fn(), fullscreen: vi.fn() },
      onClearScratch: vi.fn(),
      onNewPage: vi.fn(),
      onTemplate: vi.fn(),
      sort: 'recent',
      onSort,
    });
    expect(items.slice(0, 4).map((i) => i.label)).toEqual([
      'Verlauf',
      'Schreibmodus',
      'Vollbild',
      'Schmierzettel leeren',
    ]);
    expect(items.find((i) => i.id === 'writing')?.checked).toBe(true);
    expect(items.find((i) => i.id === 'sort-recent')?.checked).toBe(true);
    items.find((i) => i.id === 'sort-title')!.onSelect();
    expect(onSort).toHaveBeenCalledWith('title');
    // Without an open page, on a narrow page: only templates and sort order.
    const bare = headMenuItems({ onNewPage: vi.fn(), onTemplate: vi.fn(), sort: 'title', onSort });
    expect(bare.some((i) => ['history', 'writing', 'fullscreen', 'clear'].includes(i.id))).toBe(
      false,
    );
  });
});

describe('PageList notebook tabs', () => {
  const book = {
    id: 'nb1',
    name: 'Arbeit',
    tone: 1,
    icon: 'note',
    order: 0,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    deviceId: 'd',
  } as unknown as PageListProps['books'][number];

  it('shows each count as the tab count (0 included), not inside the name, on one scrolling line', () => {
    render(<PageList {...props({ books: [book] })} />);
    const group = screen.getByRole('group', { name: 'Notizbücher' });
    expect(group).not.toHaveTextContent('·');
    expect(screen.getByRole('button', { name: /^Arbeit\s*0$/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Allgemein\s*0$/ })).toBeInTheDocument();
    const { container } = render(
      <FolderTabs label="x" tabs={[]} value="" onChange={() => undefined} nowrap />,
    );
    const nowrapRow = (container.querySelector('[role="group"] > div') as HTMLElement).className;
    expect((group.firstElementChild as HTMLElement).className).toBe(nowrapRow);
  });
});

describe('PageList rows: right-click, long press and the Delete key', () => {
  const page = (id: string, title: string, order = 0) =>
    ({
      id,
      title,
      body: '',
      pinned: false,
      notebookId: null,
      order,
      createdAt: 1,
      updatedAt: 1,
      deviceId: 'd',
      deletedAt: null,
      _f: {},
    }) as unknown as NonNullable<PageListProps['pages']>[number];

  const rowOf = (title: string) =>
    screen.getAllByTestId('note-row').find((r) => r.textContent?.includes(title)) as HTMLElement;

  it('a right-click (contextmenu) on a row opens its ⋯', () => {
    render(<PageList {...props({ pages: [page('a', 'Alpha')] })} />);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(fireEvent.contextMenu(rowOf('Alpha'))).toBe(false);
    expect(screen.getByRole('menu')).toBeInTheDocument();
  });

  it('a contextmenu from the sort handle (long press to drag) does not open it', () => {
    render(<PageList {...props({ sort: 'manual', pages: [page('a', 'Alpha')] })} />);
    const handle = rowOf('Alpha').querySelector('[data-sort-handle]') as HTMLElement;
    expect(handle).not.toBeNull();
    fireEvent.contextMenu(handle);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('the Delete key on a focused row deletes that page and focuses the next row', async () => {
    const onDelete = vi.fn();
    const pages = [page('a', 'Alpha'), page('b', 'Beta')];
    render(<PageList {...props({ pages, sort: 'title', onDelete })} />);
    const first = rowOf('Alpha').querySelector('button') as HTMLElement;
    first.focus();
    await userEvent.setup().keyboard('{Delete}');
    expect(onDelete).toHaveBeenCalledOnce();
    expect(onDelete.mock.calls[0]?.[0]).toMatchObject({ id: 'a' });
    await waitFor(() => expect(rowOf('Beta').querySelector('button')).toHaveFocus());
  });

  it('in a long list (blocks) Delete keeps the focus when the next row moves into the previous block', async () => {
    const pages = Array.from({ length: 41 }, (_, i) =>
      page(`p${i}`, `Seite ${String(i).padStart(2, '0')}`),
    );
    const onDelete = vi.fn();
    const { rerender } = render(<PageList {...props({ pages, sort: 'title', onDelete })} />);
    // The last row of the first block of ten: after the delete its neighbour moves into that block (remounted).
    (rowOf('Seite 09').querySelector('button') as HTMLElement).focus();
    onDelete.mockImplementation(() =>
      rerender(
        <PageList
          {...props({ pages: pages.filter((p) => p.id !== 'p9'), sort: 'title', onDelete })}
        />,
      ),
    );
    await userEvent.setup().keyboard('{Delete}');
    expect(onDelete).toHaveBeenCalledOnce();
    await waitFor(() => expect(rowOf('Seite 10').querySelector('button')).toHaveFocus());
  });

  it('Delete with a modifier or while the ⋯ is open does nothing', async () => {
    const onDelete = vi.fn();
    render(<PageList {...props({ pages: [page('a', 'Alpha')], onDelete })} />);
    const btn = rowOf('Alpha').querySelector('button') as HTMLElement;
    fireEvent.keyDown(btn, { key: 'Delete', ctrlKey: true });
    fireEvent.keyDown(btn, { key: 'Delete', repeat: true });
    fireEvent.contextMenu(rowOf('Alpha'));
    fireEvent.keyDown(btn, { key: 'Delete' });
    expect(onDelete).not.toHaveBeenCalled();
  });
});

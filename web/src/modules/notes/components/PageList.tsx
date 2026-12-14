import { useEffect, useRef, useState } from 'react';
import type { Stored } from '@/core/db/types';
import { isTypingTarget } from '@/core/keyboard/typing';
import { compareText } from '@/core/i18n/format';
import { PlanMarkLink, usePlanMarks } from '@/core/entitylinks/PlanMark';
import type { PlanMarkState } from '@/core/entitylinks/planMarkRead';
import { t } from '@/strings';
import {
  Button,
  categoryColor,
  EmptyState,
  FolderTabs,
  Icon,
  IconButton,
  RowMenu,
  Segmented,
  TextField,
} from '@/ui';
import { SortableList } from '@/ui/SortableList';
import type { IconName } from '@/ui/icons';
import {
  countByNotebook,
  displayTitle,
  excerpt,
  filterByNotebook,
  isScratch,
  matchSnippet,
  type NotebookFilter,
  orderPatches,
  searchNotes,
  type SortMode,
  sortPages,
} from '../logic';
import type { Note, Notebook } from '../schema';
import { useDeviceTargets } from '@/core/exchange/send';
import { pageMenuItems } from './pageMenu';
import { SignatureMark } from '@/ui/identity';
import styles from './PageList.module.css';
import { tNotes } from '@/strings.notes';

/**
 * Z16: a long list (from `BLOCK_FROM` pages, list view only) lies in blocks of `BLOCK` rows; a block off the screen is
 * not laid out or painted (`.block`). Per block, not per row, like the Listen blocks; shorter lists stay one part.
 */
const BLOCK = 10;
const BLOCK_FROM = 40;
function inBlocks<T>(items: T[], allowed: boolean): T[][] {
  if (!allowed || items.length < BLOCK_FROM) return [items];
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += BLOCK) out.push(items.slice(i, i + BLOCK));
  return out;
}

type Page = Stored<Note>;
type Book = Stored<Notebook>;

export interface PageListProps {
  pages: Page[] | undefined;
  books: Book[];
  filter: NotebookFilter;
  onFilter: (f: NotebookFilter) => void;
  sort: SortMode;
  query: string;
  onQuery: (q: string) => void;
  activeId: string | null;
  /** Ids of the open pages (phone: listed on top, desktop: shown as tabs). */
  openIds: string[];
  showOpenList: boolean;
  onOpen: (page: Page) => void;
  onCloseTab: (id: string) => void;
  onNewPage: () => void;
  /** „Schmierzettel leeren“ from the scratch pad's row (QA 7 M9: every row has its ⋯). */
  onClearScratch: () => void;
  view: 'list' | 'cards';
  onView: (v: 'list' | 'cards') => void;
  onNewNotebook: () => void;
  onEditNotebook: (book: Book) => void;
  onTogglePin: (page: Page) => void;
  onMove: (page: Page) => void;
  onDelete: (page: Page) => void;
  /** „In den Plan“ in the page menu; absent while the planner is off. */
  onPlan?: (page: Page) => void;
  onReorder: (patches: { id: string; order: number }[]) => void;
  onOpenTrash: () => void;
  onExport: () => void;
  onImport: () => void;
}

const titleOf = (n: Page) => (isScratch(n) ? tNotes.scratch : displayTitle(n) || tNotes.untitled);

export function PageList(p: PageListProps) {
  const { pages, books, filter, sort, query } = p;
  // The search waits behind its icon until it is wanted; an active search keeps the field open.
  const [searchOpen, setSearchOpen] = useState(false);
  const showSearch = searchOpen || query !== '';
  const searchRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (searchOpen) searchRef.current?.focus();
  }, [searchOpen]);
  const counts = countByNotebook(pages ?? []);
  const bookOf = new Map(books.map((b) => [b.id, b]));
  const shown = sortPages(
    searchNotes(filterByNotebook(pages ?? [], filter), query),
    sort,
    compareText,
  );
  const scratch = shown.find(isScratch);
  const rest = shown.filter((n) => !isScratch(n));
  // „Im Plan · Mi“ (planner hub 2, 10b): the day of a ToDo that points to the page; one read for the list.
  const marks = usePlanMarks(
    'notes',
    rest.map((n) => ({ id: n.id })),
  );
  const total = (pages ?? []).filter((n) => !isScratch(n)).length;
  const manual = sort === 'manual' && !query.trim();
  const openPages = p.openIds
    .map((id) => (pages ?? []).find((n) => n.id === id))
    .filter((n): n is Page => !!n);
  const activeBook = bookOf.get(filter);

  return (
    <nav className={styles.list} aria-label={tNotes.pages}>
      <div className={styles.head}>
        {/* The page's entry ("Neue Seite") is the head's action and the plus of the phone, templates and sort order are in
            the head's ⋯ (QA 7 M8); this row holds only the view and the search. */}
        <div className={styles.viewSwitch}>
          <Segmented
            label={t.notes.view.label}
            value={p.view}
            options={[
              { value: 'list', label: t.notes.view.list },
              { value: 'cards', label: t.notes.view.cards },
            ]}
            onChange={(v) => p.onView(v === 'cards' ? 'cards' : 'list')}
          />
        </div>
        {showSearch ? null : (
          <IconButton label={tNotes.search} onClick={() => setSearchOpen(true)}>
            <Icon name="search" size={18} />
          </IconButton>
        )}
      </div>
      {showSearch ? (
        <TextField
          label={tNotes.search}
          labelHidden
          placeholder={tNotes.search}
          type="search"
          value={query}
          ref={searchRef}
          onChange={(e) => p.onQuery(e.target.value)}
          onFocus={() => setSearchOpen(true)}
          onBlur={() => setSearchOpen(false)}
        />
      ) : null}

      {p.showOpenList && openPages.length > 0 ? (
        <section aria-label={tNotes.openPages} className={styles.open}>
          <h2 className={styles.heading}>{tNotes.openPages}</h2>
          <ul className={styles.plain}>
            {openPages.map((n) => (
              <li key={n.id} className={styles.openRow}>
                <button
                  type="button"
                  className={styles.main}
                  aria-current={n.id === p.activeId ? 'page' : undefined}
                  onClick={() => p.onOpen(n)}
                >
                  {titleOf(n)}
                </button>
                <IconButton label={tNotes.closeTab(titleOf(n))} onClick={() => p.onCloseTab(n.id)}>
                  <Icon name="close" size={18} />
                </IconButton>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <div className={styles.tabsRow}>
        <FolderTabs
          label={tNotes.notebooks}
          value={filter}
          onChange={p.onFilter}
          nowrap
          tabs={[
            { id: 'all', label: tNotes.allPages, count: total },
            { id: 'none', label: tNotes.general, count: counts.get(null) ?? 0 },
            ...books.map((b) => ({
              id: b.id,
              label: b.name,
              count: counts.get(b.id) ?? 0,
              color: categoryColor(b.tone),
              icon: <Icon name={b.icon as IconName} size={14} />,
            })),
          ]}
        >
          <IconButton label={tNotes.newNotebook} onClick={p.onNewNotebook}>
            <Icon name="plus" size={18} />
          </IconButton>
          {activeBook ? (
            <IconButton label={tNotes.editNotebook} onClick={() => p.onEditNotebook(activeBook)}>
              <Icon name="edit" size={18} />
            </IconButton>
          ) : null}
        </FolderTabs>
      </div>

      {pages && rest.length === 0 && (query.trim() || filter !== 'all') ? (
        <EmptyState
          title={tNotes.emptyFiltered}
          testId="notes-empty"
          motif={<SignatureMark id="notePaper" size={64} />}
        />
      ) : null}
      {pages && total === 0 && !query.trim() && filter === 'all' ? (
        <EmptyState
          title={tNotes.empty}
          testId="notes-empty"
          motif={<SignatureMark id="notePaper" size={64} />}
        >
          <Button variant="primary" onClick={p.onNewPage}>
            {tNotes.newPage}
          </Button>
        </EmptyState>
      ) : null}

      <div
        role="group"
        aria-label={tNotes.title}
        className={p.view === 'cards' ? `${styles.rows} ${styles.cards}` : styles.rows}
      >
        {!query.trim() && !scratch && pages ? (
          <Row
            id="scratch-new"
            title={tNotes.scratch}
            meta={tNotes.scratchHint}
            pinned
            active={p.activeId === 'scratch'}
            onOpen={() => p.onOpen({ id: 'scratch' } as Page)}
            menu={<ScratchMenu empty onClear={p.onClearScratch} />}
          />
        ) : null}
        {scratch ? (
          <Row
            id={scratch.id}
            title={tNotes.scratch}
            meta={excerpt(scratch)}
            pinned
            active={p.activeId === scratch.id}
            onOpen={() => p.onOpen(scratch)}
            menu={<ScratchMenu empty={!scratch.body?.trim()} onClear={p.onClearScratch} />}
          />
        ) : null}
        {manual ? (
          <SortableList
            items={rest}
            getId={(n) => n.id}
            getLabel={titleOf}
            onReorder={(ids) => p.onReorder(orderPatches(ids, rest))}
            renderItem={(n, _i, handle) => (
              <PageRow
                page={n}
                handle={handle}
                book={bookOf.get(n.notebookId ?? '')}
                mark={marks?.get(n.id)}
                {...p}
              />
            )}
          />
        ) : (
          inBlocks(rest, p.view !== 'cards').map((part, b) => {
            const rows = part.map((n) => (
              <PageRow
                key={n.id}
                page={n}
                book={bookOf.get(n.notebookId ?? '')}
                mark={marks?.get(n.id)}
                {...p}
              />
            ));
            return part === rest ? (
              rows
            ) : (
              <div
                key={b}
                className={styles.block}
                style={{ '--block-rows': part.length } as React.CSSProperties}
              >
                {rows}
              </div>
            );
          })
        )}
      </div>

      <div className={styles.foot}>
        <Button variant="ghost" onClick={p.onOpenTrash}>
          <Icon name="trash" size={16} />
          {tNotes.trash}
        </Button>
        <Button variant="ghost" onClick={p.onExport} data-testid="notes-export">
          <Icon name="download" size={16} />
          {tNotes.exportMenu.button}
        </Button>
        <Button variant="ghost" onClick={p.onImport} data-testid="notes-import">
          <Icon name="upload" size={16} />
          {tNotes.importMenu.button}
        </Button>
      </div>
    </nav>
  );
}

/** The scratch pad's ⋯ (QA 7 M9): the one thing to do with it from the list, said but not offered while it is empty. */
function ScratchMenu({ empty, onClear }: { empty: boolean; onClear: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <RowMenu
      label={tNotes.scratchMenu}
      items={[{ id: 'clear', label: tNotes.scratchClear, onSelect: onClear, disabled: empty }]}
      open={open}
      onOpenChange={setOpen}
    />
  );
}

function PageRow({
  page,
  book,
  handle,
  mark,
  ...p
}: PageListProps & {
  page: Page;
  book: Book | undefined;
  handle?: React.ReactNode;
  mark?: PlanMarkState | undefined;
}) {
  const [open, setOpen] = useState(false);
  // „An dein Handy senden“ appears once a device may take it (device exchange, package 3)
  useDeviceTargets((s) => s.targets);
  const items = pageMenuItems(page, p);
  return (
    <Row
      id={page.id}
      title={titleOf(page)}
      meta={(p.query.trim() && matchSnippet(page, p.query)) || excerpt(page)}
      pinned={page.pinned}
      book={book}
      active={p.activeId === page.id}
      handle={handle}
      mark={mark}
      onOpen={() => p.onOpen(page)}
      menu={<RowMenu label={tNotes.pageMenu} items={items} open={open} onOpenChange={setOpen} />}
      menuOpen={open}
      onMenu={() => setOpen(true)}
      onDelete={() => p.onDelete(page)}
    />
  );
}

function Row({
  id,
  title,
  meta,
  pinned,
  book,
  active,
  handle,
  menu,
  menuOpen,
  onMenu,
  onDelete,
  mark,
  onOpen,
}: {
  id: string;
  /** „Im Plan · Mi“: a link of its own under the row's button (never inside it). */
  mark?: PlanMarkState | undefined;
  title: string;
  meta: string;
  pinned?: boolean;
  book?: Book;
  active: boolean;
  handle?: React.ReactNode;
  menu?: React.ReactNode;
  /** The row's ⋯ is open: the `Delete` key leaves the menu alone. */
  menuOpen?: boolean;
  /** Opens the row's ⋯ from a right-click or a long press (the browser's `contextmenu`). */
  onMenu?: () => void;
  /** The row's delete (the menu's „Löschen“, undoable) for the `Delete` key on the focused row. */
  onDelete?: () => void;
  onOpen: () => void;
}) {
  const main = (
    <RowMain
      title={title}
      meta={meta}
      {...(pinned ? { pinned } : {})}
      {...(book ? { book } : {})}
      active={active}
      onOpen={onOpen}
    />
  );
  return (
    <div
      className={active ? `${styles.row} ${styles.rowActive}` : styles.row}
      data-testid="note-row"
      data-page-id={id}
      style={book ? ({ '--strip': categoryColor(book.tone) } as React.CSSProperties) : undefined}
      onContextMenu={
        onMenu
          ? (e) => {
              // A long press on the grip of the manual order starts the drag, never the menu.
              if ((e.target as Element).closest('[data-sort-handle]')) return;
              e.preventDefault();
              onMenu();
            }
          : undefined
      }
      onKeyDown={
        onDelete
          ? (e) => {
              if (e.key !== 'Delete' || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
              if (e.repeat || e.defaultPrevented || menuOpen || isTypingTarget(e.target)) return;
              // The plan mark's link and the grip are controls of their own, not the page.
              if ((e.target as Element).closest(`.${styles.markLine}, [data-sort-handle]`)) return;
              e.preventDefault();
              deleteKeepingFocus(e.currentTarget, onDelete);
            }
          : undefined
      }
    >
      {handle}
      {mark ? (
        <div className={styles.stack}>
          {main}
          <div className={styles.markLine}>
            <PlanMarkLink state={mark} />
          </div>
        </div>
      ) : (
        main
      )}
      {menu}
    </div>
  );
}

/**
 * Deletes a page from the keyboard and keeps the place: the next page row's button (the previous one at the end) gets
 * the focus, unless the delete moved the focus elsewhere itself. The neighbour is found again by its page id after the
 * delete: a long list's blocks (`inBlocks`) can move a row into another block, which remounts it.
 */
function deleteKeepingFocus(row: HTMLElement, run: () => void): void {
  const scope = row.closest('nav') ?? document;
  const rows = [...scope.querySelectorAll<HTMLElement>(`.${styles.row}`)];
  const at = rows.indexOf(row);
  const neighbourId = (at < 0 ? undefined : (rows[at + 1] ?? rows[at - 1]))?.dataset.pageId;
  run();
  if (!neighbourId) return;
  requestAnimationFrame(() => {
    const active = document.activeElement;
    const kept = !active || active === document.body || !active.isConnected || row.contains(active);
    const target = scope.querySelector<HTMLElement>(
      `.${styles.row}[data-page-id="${CSS.escape(neighbourId)}"] .${styles.main}`,
    );
    if (kept && target) target.focus();
  });
}

function RowMain({
  title,
  meta,
  pinned,
  book,
  active,
  onOpen,
}: {
  title: string;
  meta: string;
  pinned?: boolean;
  book?: Book;
  active: boolean;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      className={styles.main}
      aria-current={active ? 'page' : undefined}
      onClick={onOpen}
    >
      <span className={styles.title} title={title}>
        {pinned ? <Icon name="pin" size={14} /> : null}
        <span className={styles.titleText}>{title}</span>
      </span>
      {book ? (
        <span className={styles.bookTag}>
          <span
            className={styles.dot}
            style={{ background: categoryColor(book.tone) }}
            aria-hidden="true"
          />
          {book.name}
        </span>
      ) : null}
      {meta ? <span className={styles.meta}>{meta}</span> : null}
    </button>
  );
}

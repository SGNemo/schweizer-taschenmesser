import { useState } from 'react';
import type { Stored } from '@/core/db/types';
import { Badge, Dialog, Icon, IconButton, ItemList, ItemRow } from '@/ui';
import { pickShoppingTarget, splitArchived } from '../logic';
import { moveList } from '../repo';
import type { Item, List } from '../schema';
import { archiveWithUndo, deleteListWithUndo, ListMark } from './ListEditor';
import styles from './ListManage.module.css';
import { tLists } from '@/strings.lists';

/**
 * "Listen verwalten": every list in tab order with its icon, kind and size. Arrows reorder, the row menu archives,
 * brings back, edits or deletes (always with "Rückgängig"). The first shopping list is marked: it receives what the
 * pantry, quick capture and the assistant want to buy.
 */
export function ManageLists({
  open,
  lists,
  items,
  onClose,
  onEdit,
  onOpenList,
  onArchived,
}: {
  open: boolean;
  lists: readonly Stored<List>[];
  items: readonly Pick<Item, 'listId'>[];
  onClose: () => void;
  onEdit: (list: Stored<List>) => void;
  onOpenList: (id: string) => void;
  /** Called with the id of a list that was just archived (the page leaves it). */
  onArchived: (id: string) => void;
}) {
  const { active, archived } = splitArchived(lists);
  const target = pickShoppingTarget(lists);
  // Said after a move (polite live region): the row moves, the reader hears where it went.
  const [said, setSaid] = useState('');
  async function move(l: Stored<List>, index: number, step: -1 | 1) {
    const to = index + step;
    if (to < 0 || to >= active.length) return;
    await moveList(l.id, step);
    setSaid(tLists.movedTo(l.name, to + 1, active.length));
    // The row was moved in the DOM: keep the focus on the arrow that was pressed.
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(`[data-move="${l.id}:${step}"]`)?.focus(),
    );
  }
  const count = (id: string) => items.filter((i) => i.listId === id).length;
  const detail = (l: Stored<List>) =>
    [tLists.kinds[l.kind], tLists.itemCount(count(l.id))].join(' · ');

  const row = (l: Stored<List>, index: number, inUse: boolean) => (
    <ItemRow
      key={l.id}
      title={l.name}
      lead={<ListMark list={l} />}
      meta={
        <>
          {detail(l)}
          {l.id === target?.id ? (
            <>
              {' '}
              <Badge tone="info">{tLists.shoppingTarget}</Badge>
            </>
          ) : null}
        </>
      }
      onOpen={() => {
        onOpenList(l.id);
        onClose();
      }}
      // Always visible (not on hover only): moving is what this dialog is for.
      end={
        inUse ? (
          <span className={styles.rowActions}>
            {/* aria-disabled, not disabled: a pressed arrow at the edge keeps the focus. */}
            <IconButton
              label={tLists.moveUp(l.name)}
              aria-disabled={index === 0}
              data-move={`${l.id}:-1`}
              onClick={() => void move(l, index, -1)}
            >
              <Icon name="chevronUp" />
            </IconButton>
            <IconButton
              label={tLists.moveDown(l.name)}
              aria-disabled={index === active.length - 1}
              data-move={`${l.id}:1`}
              onClick={() => void move(l, index, 1)}
            >
              <Icon name="chevronDown" />
            </IconButton>
          </span>
        ) : undefined
      }
      onSwipeLeft={() => deleteListWithUndo(l.id)}
      swipeLeftLabel={tLists.deleteList}
      menuLabel={tLists.editListNamed(l.name)}
      menu={[
        { id: 'edit', label: tLists.editList, onSelect: () => onEdit(l) },
        inUse
          ? {
              id: 'archive',
              label: tLists.archive,
              onSelect: () => {
                archiveWithUndo(l, true);
                onArchived(l.id);
              },
            }
          : {
              id: 'unarchive',
              label: tLists.unarchive,
              onSelect: () => archiveWithUndo(l, false),
            },
        {
          id: 'delete',
          label: tLists.deleteList,
          danger: true,
          onSelect: () => deleteListWithUndo(l.id),
        },
      ]}
    />
  );

  return (
    <Dialog open={open} onClose={onClose} title={tLists.manage}>
      <p className={styles.hint}>{tLists.manageHint}</p>
      <p className={styles.srOnly} role="status" aria-live="polite">
        {said}
      </p>
      <div data-testid="lists-manage">
        <ItemList label={tLists.tabsLabel}>{active.map((l, i) => row(l, i, true))}</ItemList>
      </div>
      {archived.length > 0 ? (
        <section className={styles.section} aria-label={tLists.archivedTitle}>
          <h3>{tLists.archivedTitle}</h3>
          <p className={styles.hint}>{tLists.archiveHint}</p>
          <div data-testid="lists-archived">
            <ItemList label={tLists.archivedTitle}>
              {archived.map((l, i) => row(l, i, false))}
            </ItemList>
          </div>
        </section>
      ) : null}
    </Dialog>
  );
}

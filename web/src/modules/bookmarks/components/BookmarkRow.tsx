import type { Stored } from '@/core/db/types';
import { PlanMarkLink } from '@/core/entitylinks/PlanMark';
import type { PlanMarkState } from '@/core/entitylinks/planMarkRead';
import { copyData } from '@/core/db/copy';
import { bus } from '@/core/events';
import { sendToDeviceItems } from '@/core/exchange/send';
import { loadModuleStates, useModuleStates } from '@/core/modules/activation';
import { offerEnableModule } from '@/core/modules/offerEnable';
import { whenServicesSettled } from '@/core/modules/servicesReady';
import { getPlatform } from '@/core/platform';
import { changeWithUndo, deleteWithUndo, undoableWithToast } from '@/core/undo/withToast';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { DoneTick, ItemRow, type RowMenuItem } from '@/ui';
import { usePageWidthAtLeast } from '@/ui/pageWidth';
import { donePatch, hostOf, linkOf, statusOf } from '../logic';
import { fetchPreviewNow } from '../preview';
import { itemRepo } from '../repo';
import type { BookmarkItem } from '../schema';
import { tBookmarks } from '@/strings.bookmarks';

/**
 * The "⋯" entries of one saved item: edit, copy the link, filter by one of its tags (only where
 * the page has a tag filter: `filterTag`), duplicate, delete.
 */
export function bookmarkMenu(
  item: Stored<BookmarkItem>,
  on: {
    edit: (item: Stored<BookmarkItem>) => void;
    filterTag?: (tag: string) => void;
    read?: (item: Stored<BookmarkItem>) => void;
    /** Offer "Vorschau von der Seite holen" (list and pinboard; the link tiles show no preview). */
    preview?: boolean;
    /**
     * Offer "In den Plan" / "Aus dem Plan nehmen": only while the planner is switched on, and never for the
     * permanent links (kind "link", the tiles).
     */
    plan?: boolean;
  },
): RowMenuItem[] {
  const status = statusOf(item);
  return [
    { id: 'edit', label: t.actions.edit, onSelect: () => on.edit(item) },
    ...(on.read && item.url?.startsWith('https://')
      ? [{ id: 'read', label: t.bookmarks.reader.open, onSelect: () => on.read!(item) }]
      : []),
    ...(status !== 'started'
      ? [
          {
            id: 'started',
            label: tBookmarks.markStarted,
            onSelect: () => void itemRepo.update(item.id, { started: true, ...donePatch(false) }),
          },
        ]
      : []),
    ...(status !== 'done'
      ? [
          {
            id: 'done',
            label: tBookmarks.markDone,
            onSelect: () => setDone(item, true),
          },
        ]
      : [
          {
            id: 'reopen',
            label: tBookmarks.markOpen,
            onSelect: () => setDone(item, false, true),
          },
        ]),
    ...(on.plan && status !== 'done' && item.kind !== 'link'
      ? [
          item.inPlan
            ? {
                id: 'unplan',
                label: tBookmarks.planRemove,
                onSelect: () =>
                  void undoableWithToast(tBookmarks.planRemoved, tBookmarks.planRemoved, () =>
                    itemRepo.update(item.id, { inPlan: false }),
                  ),
              }
            : {
                id: 'plan',
                label: tBookmarks.planAdd,
                onSelect: () =>
                  void undoableWithToast(tBookmarks.planAdded, tBookmarks.planAdded, () =>
                    itemRepo.update(item.id, { inPlan: true }),
                  ),
              },
        ]
      : []),
    // One click = one fetch from the page itself; works whatever the "Linkvorschau laden" setting says.
    ...(on.preview && item.url && !item.preview
      ? [
          {
            id: 'preview',
            label: tBookmarks.previewFetch,
            onSelect: () =>
              void fetchPreviewNow(item.id, item.url!).then((result) =>
                useUiStore
                  .getState()
                  .toast(
                    result === 'ok'
                      ? tBookmarks.previewFetched
                      : result === 'unavailable'
                        ? tBookmarks.previewUnavailable
                        : tBookmarks.previewNone,
                  ),
              ),
          },
        ]
      : []),
    ...(item.url
      ? [
          {
            id: 'copy-link',
            label: tBookmarks.copyLink,
            onSelect: () =>
              void getPlatform()
                .clipboard.writeText(item.url!)
                .then(() => useUiStore.getState().toast(tBookmarks.linkCopied)),
          },
        ]
      : []),
    // „An dein Handy senden“ (device exchange, package 3): the link, or the title of an item without one
    ...sendToDeviceItems(
      () => item.url || item.title.trim() || null,
      (line) => useUiStore.getState().toast(line),
    ),
    ...(item.url
      ? [
          {
            id: 'gift-idea',
            label: tBookmarks.asGift,
            onSelect: () => {
              const send = async () => {
                await bus.emit('gift.requested', { title: item.title, url: item.url! });
                void useUiStore.getState().toast(tBookmarks.giftSent);
              };
              void loadModuleStates().then((states) =>
                states.people === true
                  ? whenServicesSettled().then(send)
                  : offerEnableModule('people', tBookmarks.giftOff, send),
              );
            },
          },
        ]
      : []),
    ...(on.filterTag
      ? item.tags.map((tag) => ({
          id: `tag-${tag}`,
          group: tBookmarks.filterTags,
          label: tag,
          onSelect: () => on.filterTag!(tag),
        }))
      : []),
    {
      id: 'duplicate',
      label: t.actions.duplicate,
      onSelect: () =>
        void undoableWithToast(t.actions.duplicated, t.actions.duplicated, () =>
          itemRepo.create({
            ...copyData(item),
            ...donePatch(false),
            started: false,
            inPlan: undefined,
          }),
        ),
    },
    {
      id: 'delete',
      label: t.actions.delete,
      danger: true,
      onSelect: () => removeBookmark(item),
    },
  ];
}

/**
 * Ticks an item off or reopens it, undoable (the done tick, the right swipe and the menu). Done ends „begonnen“; the
 * tick that reopens keeps it, the menu's „Wieder öffnen“ (`restart`) clears it as well.
 */
const setDone = (item: Stored<BookmarkItem>, done: boolean, restart = false) =>
  void changeWithUndo(() =>
    itemRepo.update(item.id, {
      ...donePatch(done),
      ...(done || restart ? { started: false } : {}),
    }),
  );

/** Deletes an item, undoable (menu „Löschen“ and the row's left swipe). */
const removeBookmark = (item: Stored<BookmarkItem>) =>
  void deleteWithUndo(() => itemRepo.remove(item.id));

/**
 * One saved item: the title is the one link (an item with an address opens it in a new tab, one
 * without opens the editor), one context line (type, domain, tags as text), the done box and a "⋯"
 * menu for everything else. On the phone the line leaves the tags out (0b-8 follow-up 15: they wrapped it to a
 * second line, rows 104 px); the "⋯" menu filters by them, the editor and the wide list show them.
 * Under the line: the shared mark „Im Plan · Mi“ (`mark`, read by the page for all rows from the planner, with
 * `inPlan` as its fallback) – in `below`, since the line is inside the row's link or button.
 */
export function BookmarkRow({
  item,
  onEdit,
  onFilterTag,
  onRead,
  mark,
}: {
  item: Stored<BookmarkItem>;
  /** The plan mark of this item (`usePlanMarks`); nothing while loading, off or not in the plan. */
  mark?: PlanMarkState | null;
  onEdit: (item: Stored<BookmarkItem>) => void;
  onFilterTag: (tag: string) => void;
  onRead?: (item: Stored<BookmarkItem>) => void;
}) {
  const narrow = usePageWidthAtLeast(48) === false;
  // „In den Plan“ in ⋯ only while there is a plan: the field stays stored when the planner is switched off.
  const planner = useModuleStates()?.planner === true;
  return (
    <ItemRow
      title={item.title}
      href={linkOf(item.url)}
      onOpen={() => onEdit(item)}
      done={item.done}
      onSwipeRight={() => setDone(item, !item.done)}
      swipeRightLabel={item.done ? tBookmarks.markOpen : tBookmarks.done}
      onSwipeLeft={() => removeBookmark(item)}
      swipeLeftLabel={t.actions.delete}
      lead={
        <DoneTick
          label={`${tBookmarks.done}: ${item.title}`}
          data-row-tick
          checked={item.done}
          onChange={(on) => setDone(item, on)}
        />
      }
      meta={[
        tBookmarks.kinds[item.kind],
        statusOf(item) === 'started' ? tBookmarks.statuses.started : undefined,
        hostOf(item.url),
        ...(narrow ? [] : item.tags.map((x) => `#${x}`)),
      ]
        .filter(Boolean)
        .join(' · ')}
      below={mark && item.kind !== 'link' && !item.done ? <PlanMarkLink state={mark} /> : undefined}
      menu={bookmarkMenu(item, {
        edit: onEdit,
        filterTag: onFilterTag,
        read: onRead,
        preview: true,
        plan: planner,
      })}
    />
  );
}

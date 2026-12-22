import { markAct } from '@/ui/scene/act';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { PlanMarkLink } from '@/core/entitylinks/PlanMark';
import { planMarkOf } from '@/core/entitylinks/planMarkRead';
import { usePlanRowEntries } from '@/core/entitylinks/planRow';
import { useSharedLiveQuery } from '@/core/modules/sharedQuery';
import { bus } from '@/core/events';
import { useModuleStates } from '@/core/modules/activation';
import { offerEnableModule } from '@/core/modules/offerEnable';
import { useSettled } from '@/core/status/settled';
import { useSettings } from '@/core/settings/settings';
import { SETTINGS_DEFAULTS, SETTINGS_SCOPE, settingsSchema } from '../settings';
import { StartDataMenu } from '@/core/importer/StartDataMenu';
import type { Stored } from '@/core/db/types';
import { useUiStore } from '@/stores/ui';
import { changeWithUndo, undoableWithToast } from '@/core/undo/withToast';
import { formatDay, today, daysBetween } from '@/core/time/dates';
import { formatMoney } from '@/core/money';
import { t } from '@/strings';
import {
  Badge,
  Button,
  EmptyState,
  DoneTick,
  Dialog,
  Icon,
  GroupedList,
  IconButton,
  ItemList,
  ItemRow,
  PageAction,
  PageHeader,
  PHONE_QUERY,
  Progress,
  Tabs,
  TextField,
  useMediaQuery,
  useOpenParam,
} from '@/ui';
import { ItemEditor } from '../components/ItemEditor';
import { SignatureMark } from '@/ui/identity';
import { archiveWithUndo, ListEditor, ListMark, type ListTarget } from '../components/ListEditor';
import { ManageLists } from '../components/ManageLists';
import { ShareToList } from '../components/ShareToList';
import { FillFromPantry } from '../components/FillFromPantry';
import {
  findOpen,
  groupItems,
  listAsText,
  namedSectionCount,
  parseEntry,
  pickWidgetList,
  sharedEntries,
  PACKING_TEMPLATES,
  progress,
  sortItems,
  splitArchived,
  suggestNames,
  tabLabel,
  totals,
} from '../logic';
import { TripWeather } from '../components/TripWeather';
import { ListFigure, ListSummary } from '../components/ListSignature';
import {
  addItem,
  clearDone,
  duplicateList,
  ensureShoppingList,
  historyOf,
  itemRepo,
  itemsOf,
  listRepo,
  resetList,
} from '../repo';
import type { Item } from '../schema';
import { addRequested, moveToPantry } from '../services';
import { createPackingFromTemplate, createRoutine, ROUTINES } from '../templates';
import styles from './lists.module.css';
import { tLists } from '@/strings.lists';

/** A ticked entry keeps its place this long (with "Rückgängig" in the notice) before it moves down. */
const HOLD_MS = 4000;
/**
 * Rows of a block of a long list (Z16): about half a phone screen, so a block that comes into view costs little (20
 * rows measured worse at 4×). From `BLOCK_FROM` rows on a list lies in blocks; shorter ones stay one list.
 */
const BLOCK = 10;
const BLOCK_FROM = 40;

function toggle(item: Stored<Item>, done: boolean) {
  // the user's own act: a tick that crosses a step of the camp may celebrate (living scenes)
  markAct('lists');
  const message = done ? tLists.tickedItem(item.name) : tLists.reopenedItem(item.name);
  void undoableWithToast(message, message, () => itemRepo.update(item.id, { done }));
}

export default function ListsPage() {
  const lists = useLiveQuery(() => listRepo.active().toArray(), []);
  const items = useLiveQuery(() => itemRepo.active().toArray(), []);
  const [params, setParams] = useSearchParams();
  const [text, setText] = useState('');
  const [editingItem, setEditingItem] = useState<Stored<Item> | null>(null);
  const [listTarget, setListTarget] = useState<ListTarget>(null);
  const [templates, setTemplates] = useState(false);
  const [category, setCategory] = useState('');
  const moduleStates = useModuleStates();
  const [showSuggestions, setShowSuggestions] = useState(false);
  const toast = useUiStore((x) => x.toast);
  const form = useRef<HTMLFormElement>(null);
  const phone = useMediaQuery(PHONE_QUERY);

  useEffect(() => {
    void ensureShoppingList();
  }, []);

  // `?new=1` (Quick-Add, the "+ Neu" menu) focuses the add field.
  /** The add field is the list's last row; the "⋯" entry and `?new=1` lead to it on a long list. */
  const focusAdd = () => {
    const input = form.current?.querySelector('input');
    input?.scrollIntoView({ block: 'nearest' });
    input?.focus({ preventScroll: true });
  };

  // A search hit links here with ?open=<id> of a list or an item: show that list.
  useOpenParam(
    async (id) => (await listRepo.get(id)) ?? (await itemRepo.get(id)),
    (r) => ({ list: 'listId' in r ? r.listId : r.id }),
  );
  // The tab row holds the lists in use; an archived list opens only by its address (search hit, "Listen
  // verwalten") and then shows as one more tab with a way back.
  const { active: inUse } = useMemo(() => splitArchived(lists ?? []), [lists]);
  const current =
    (lists ?? []).find((l) => l.id === params.get('list')) ??
    (inUse[0] as (typeof inUse)[0] | undefined);
  const sorted = current?.archived ? [...inUse, current] : inUse;
  const [manage, setManage] = useState(false);
  const [fill, setFill] = useState(false);
  // „In Vorräte übernehmen“ is running: the ref stops a second tap in the same moment, the state greys the button.
  const movingRef = useRef(false);
  const [moving, setMoving] = useState(false);
  // The entry just added, until its row is painted and scrolled into view.
  const [reveal, setReveal] = useState<string>();
  // `?share=<text>` (the share sheet's "Auf eine Liste"): each line becomes an entry of the list the reader picks.
  const shared = useMemo(() => sharedEntries(params.get('share') ?? ''), [params]);
  const closeShare = () => {
    const next = new URLSearchParams(params);
    next.delete('share');
    setParams(next, { replace: true });
  };
  const [prefs, setPrefs] = useSettings(SETTINGS_SCOPE, settingsSchema, SETTINGS_DEFAULTS);
  const widgetList = pickWidgetList(lists ?? [], prefs?.widgetList ?? '');
  // Own icon or colour: shown in front of the list's first line (the tabs carry names only).
  const mark =
    current && (current.icon || current.tone !== undefined) ? (
      <ListMark list={current} />
    ) : undefined;
  /** A list just archived leaves the tab row: the page goes to the first list in use. */
  const leaveArchived = (id: string) => {
    if (params.get('list') === id || current?.id === id) setParams({}, { replace: true });
  };
  // id -> `done` before the change: such an entry sorts as if nothing changed until HOLD_MS is over.
  const [held, setHeld] = useState<ReadonlyMap<string, boolean>>(new Map());
  const shown = useMemo(() => {
    const own = (items ?? []).filter((i) => i.listId === current?.id);
    const order = sortItems(own.map((i) => (held.has(i.id) ? { ...i, done: held.get(i.id)! } : i)));
    const byId = new Map(own.map((i) => [i.id, i]));
    return order.map((i) => byId.get(i.id)!);
  }, [items, current?.id, held]);
  const tick = (item: Stored<Item>, done: boolean) => {
    const id = item.id;
    setHeld((m) => (m.has(id) ? m : new Map(m).set(id, item.done)));
    setTimeout(
      () =>
        setHeld((m) => {
          const next = new Map(m);
          next.delete(id);
          return next;
        }),
      HOLD_MS,
    );
    toggle(item, done);
  };
  const doneCount = shown.filter((i) => i.done).length;
  const stats = progress(shown);
  const isShopping = current?.kind === 'shopping';
  const isPacking = current?.kind === 'packing';
  const sums = totals(shown);
  // Tagged with the list it was read for: a re-read keeps the last answer until the new one is there.
  const historyRead = useLiveQuery(
    async () => ({
      list: current?.id,
      names: current && isShopping ? await historyOf(current.id) : [],
    }),
    [current?.id, isShopping, items],
  );
  const history = historyRead?.names;
  // 0b-8: the list (rows, the add field as its last row, the suggestions) is painted once its items and, for a
  // shopping list, its history are read, so the rows never arrive above an add field that is already there. Once
  // shown it stays (a tab switch keeps the page while the new list is read).
  // Bounded like the status lines (`useSettled`, 1.5 s): a read that hangs still shows the field. It never turns back.
  const read = useSettled(!!current && items !== undefined && historyRead?.list === current.id);
  // `?new=1` (Quick-Add, the "+ Neu" menu) focuses the add field. The field is painted with the rows (`read`), so the
  // parameter waits for that, not only for the items.
  const loaded = read && (lists?.length ?? 0) > 0 && items !== undefined;
  useEffect(() => {
    if (params.get('new') && loaded && form.current) {
      focusAdd();
      const next = new URLSearchParams(params);
      next.delete('new');
      setParams(next, { replace: true });
    }
  }, [params, setParams, loaded]);
  const suggestions = useMemo(
    () =>
      isShopping
        ? suggestNames(
            history ?? [],
            shown.filter((i) => !i.done).map((i) => i.name),
          )
        : [],
    [history, shown, isShopping],
  );
  const toBuy = shown.filter((i) => i.toBuy && !i.done);
  const categories = useMemo(
    () => [...new Set(shown.map((i) => i.category).filter((c): c is string => !!c))],
    [shown],
  );
  const tripLine = (() => {
    if (!current || !isPacking) return undefined;
    const parts: string[] = [];
    if (current.place) parts.push(current.place);
    if (current.tripDate) {
      const d = daysBetween(today(), current.tripDate);
      parts.push(
        d < 0
          ? tLists.tripPast
          : d === 0
            ? tLists.tripToday
            : d === 1
              ? tLists.tripTomorrow
              : tLists.tripIn(d),
      );
      parts.push(formatDay(current.tripDate, 'dd.MM.yyyy'));
    }
    return parts.join(' · ') || undefined;
  })();

  async function share() {
    if (!current) return;
    const text = listAsText(current.name, shown);
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: current.name, text });
        return;
      } catch (e) {
        // Closing the share sheet is a choice, not a failure; anything else falls back to the clipboard.
        if (e instanceof DOMException && e.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(text);
      void toast(tLists.shareCopied);
    } catch {
      void toast(tLists.shareFailed);
    }
  }

  /**
   * Bought goods go to the pantry; only what it took leaves the list (`moveToPantry`). One run at a time: a second
   * tap while it runs would hand the same entries over again and the pantry would count them twice.
   */
  async function takeToPantry(bought: readonly Stored<Item>[]) {
    if (movingRef.current) return;
    movingRef.current = true;
    setMoving(true);
    try {
      // Read again: the page's copy can still hold entries a run that just ended has cleared or unticked.
      const ids = new Set(bought.map((i) => i.id));
      const listIds = new Set(bought.map((i) => i.listId));
      const still: Stored<Item>[] = [];
      for (const listId of listIds)
        for (const i of await itemsOf(listId)) if (i.done && ids.has(i.id)) still.push(i);
      const { moved, kept } = await moveToPantry(still);
      void toast(kept === 0 ? tLists.toPantryDone(moved) : tLists.toPantryKept(moved, kept));
    } finally {
      movingRef.current = false;
      setMoving(false);
    }
  }

  /** Without the pantry module nobody takes the goods: nothing is cleared, the module is offered instead. */
  function toPantry() {
    if (!current) return;
    const bought = shown.filter((i) => i.done);
    if (moduleStates?.pantry !== true)
      return offerEnableModule('pantry', tLists.pantryOff, () => takeToPantry(bought));
    void takeToPantry(bought);
  }

  async function sendToBuy() {
    for (const i of toBuy) {
      await addRequested({ name: i.name, ...(i.quantity ? { quantity: i.quantity } : {}) });
      await itemRepo.update(i.id, { toBuy: undefined });
    }
    void toast(tLists.buyMissingDone(toBuy.length));
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!current) return;
    const entry = text;
    // Empty at once, not after the write: whoever types on meanwhile would lose the next entry.
    setText('');
    const result = await addItem(current.id, entry, current.kind, {
      category: isPacking ? category.trim() : '',
    }).catch((err: unknown) => {
      setText((now) => now || entry); // not stored: the words come back
      throw err;
    });
    if (result === 'exists' || result === 'merged') {
      const { name } = parseEntry(entry);
      const open = findOpen(await itemsOf(current.id), name);
      void toast(
        result === 'merged' && open?.quantity
          ? tLists.mergedOnList(open.name, open.quantity)
          : tLists.alreadyOnList(open?.name ?? name),
      );
    }
    // The field stays at the foot while the entry may land far above or below: bring its row into view.
    const id = findOpen(await itemsOf(current.id), parseEntry(entry).name)?.id;
    if (id) setReveal(id);
  }

  useEffect(() => {
    if (!reveal) return;
    const row = form.current?.parentElement?.querySelector(`[data-row-tick="${reveal}"]`);
    if (!row) return; // not painted yet: the next read of the items brings it
    row.closest('li')?.scrollIntoView?.({ block: 'nearest' });
    setReveal(undefined);
  }, [reveal, shown]);

  const groups = groupItems(shown, isShopping ? 'section' : 'category');
  const groupLabel = (id: string) =>
    isShopping ? (id ? tLists.sections[id]! : tLists.noSection) : id || tLists.sections.other!;

  const renderRow = (i: Stored<Item>) => {
    const remove = () =>
      void undoableWithToast(tLists.removedItem(i.name), tLists.removedItem(i.name), () =>
        itemRepo.remove(i.id),
      );
    return (
      <ItemRow
        key={i.id}
        title={i.name}
        titleFull
        done={i.done}
        className={styles.itemRow}
        lead={
          // The shared done tick: tinted with the module hue once done, never the accent (the page's one action, B7).
          <DoneTick
            label={i.name}
            checked={i.done}
            onChange={(on) => tick(i, on)}
            data-row-tick={i.id}
          />
        }
        end={
          <span className={styles.meta}>
            {i.toBuy ? <Badge tone="info">{tLists.toBuyBadge}</Badge> : null}
            {i.recurring ? <Badge>{tLists.recurringBadge}</Badge> : null}
            {i.priceCents !== undefined ? (
              <span className={styles.quantity}>{formatMoney(i.priceCents)}</span>
            ) : null}
            {i.quantity ? <span className={styles.quantity}>{i.quantity}</span> : null}
          </span>
        }
        // The whole row ticks; the pencil (and the dialog behind it) edits and deletes.
        onOpen={() => tick(i, !i.done)}
        // F2 renames in the row; a double click would be two ticks, so it stays off here.
        onRename={(name) => void changeWithUndo(() => itemRepo.update(i.id, { name }))}
        renameOnDoubleClick={false}
        onSwipeRight={() => tick(i, !i.done)}
        swipeRightLabel={tLists.swipeDone}
        onSwipeLeft={remove}
        swipeLeftLabel={t.actions.delete}
        onDelete={remove}
        actions={
          <IconButton label={tLists.editItem} onClick={() => setEditingItem(i)}>
            <Icon name="edit" />
          </IconButton>
        }
      />
    );
  };

  /**
   * Z16 (QA 8): a long list lies in blocks of rows, each its own list on one surface (lists.module.css `.block`), so
   * the blocks off the screen are skipped while the page scrolls. Every row stays in the page: search, focus, the
   * keys and the gestures reach each one. A short list stays one list. A block starts at a remembered row (`seams`),
   * not at a place: when a row moves or goes, the other rows keep their block and are not built anew (their focus, a
   * rename or a swipe in progress stay). The seams mend where the list changed: a gone seam joins its rows to the block
   * before, a seam closer than half a block to the last one is passed over, a block of twice the size splits.
   * The first block carries the list's name; the others name the rows they hold.
   */
  const [seams] = useState(() => new Map<string, ReadonlySet<string>>());
  const rows = (key: string, label: string, list: readonly Stored<Item>[]) => {
    if (list.length < BLOCK_FROM) return <ItemList label={label}>{list.map(renderRow)}</ItemList>;
    const kept = seams.get(key);
    const most = kept ? 2 * BLOCK : BLOCK;
    const blocks: Stored<Item>[][] = [];
    for (const item of list) {
      const last = blocks.at(-1);
      if (!last || (kept?.has(item.id) && last.length >= BLOCK / 2) || last.length >= most)
        blocks.push([item]);
      else last.push(item);
    }
    seams.set(key, new Set(blocks.map((b) => b[0]!.id)));
    let from = 1;
    return blocks.map((part, n) => {
      const name = n === 0 ? label : `${label} ${from}–${from + part.length - 1}`;
      from += part.length;
      return (
        <div
          key={part[0]!.id}
          className={styles.block}
          style={{ '--block-rows': part.length } as CSSProperties}
        >
          <ItemList label={name}>{part.map(renderRow)}</ItemList>
        </div>
      );
    });
  };

  const openCount = shown.filter((i) => !i.done).length;
  // An empty list's next step is its first entry (follow-up (a) of 0b-8): the field's own button is the page's filled
  // action on the desktop and the head's action steps back; on the phone the plus is the filled one, so the field's
  // button is outlined there. No button in the empty state itself.
  // Only once the list is painted (`read`) and its items are in: before that the head keeps its usual emphasis.
  const isEmpty = !!current && read && items !== undefined && shown.length === 0;
  const submitVariant = !isEmpty ? 'ghost' : phone ? 'secondary' : 'primary';
  // The head's action adds to the open list; only without a list it starts one. While the lists load it already is the
  // usual one, so it does not change its name under the reader's finger.
  const noList = !!lists && !current;
  const addsArticle = !current || isShopping;
  const clearBought = () => {
    if (!current) return;
    const id = current.id;
    void undoableWithToast(tLists.cleared(doneCount), tLists.cleared(doneCount), () =>
      clearDone(id),
    );
  };
  // „In den Plan“ / „Im Plan · Di“ (planner hub S3): one plan row for the whole list, only for a shopping or a
  // packing list, and only while the planner is on (the helper reads that itself). A request has no end of its
  // own, so „Nicht mehr planen“ stays offered while it stands – also on an emptied list, which offers nothing else.
  const navigate = useNavigate();
  const planTarget = useMemo(
    () =>
      current && !current.archived && (isShopping || isPacking)
        ? { ref: { module: 'lists', id: current.id }, title: current.name }
        : undefined,
    [current, isShopping, isPacking],
  );
  const planEntries = usePlanRowEntries(
    planTarget,
    {
      add: tLists.plan.add,
      placed: tLists.plan.placed,
      waits: tLists.plan.waits,
      remove: tLists.plan.remove,
    },
    (to) => void navigate(to),
  ).filter((e) => openCount > 0 || e.id === 'not-in-plan');
  // „Im Plan · Mi“ (package 10b): the list's first line ends with the shared mark, read from the planner's rows (a
  // list placed from the planner's side shows it too); the ⋯ entries above stay.
  const planId = planTarget?.ref.id ?? '';
  const planState = useSharedLiveQuery(`planMark|lists:${planId}|00`, () =>
    planId ? planMarkOf('lists', { id: planId }) : undefined,
  );
  // P23 (planner ways W6): „In den Plan“ is a visible control in the list's first line, at the place of the mark – a
  // button while the list is not in the plan, the mark once it is, never both. „Nicht mehr planen“ stays in the ⋯.
  const toPlan = planEntries.find((e) => e.id === 'to-plan');
  const plan = planState ? (
    <PlanMarkLink state={planState} />
  ) : toPlan ? (
    <Button
      variant="ghost"
      size="sm"
      className={styles.planButton}
      onClick={toPlan.onSelect}
      data-testid="lists-to-plan"
    >
      {toPlan.label}
    </Button>
  ) : undefined;
  const pageMenu = current
    ? [
        { id: 'new-list', label: tLists.newList, onSelect: () => setListTarget('new') },
        ...(isShopping && doneCount > 0
          ? [{ id: 'clear-bought', label: tLists.clearBought(doneCount), onSelect: clearBought }]
          : []),
        ...planEntries.filter((e) => e.id !== 'to-plan'),
        { id: 'templates', label: tLists.routines.title, onSelect: () => setTemplates(true) },
        { id: 'edit-list', label: tLists.editList, onSelect: () => setListTarget(current) },
        { id: 'manage', label: tLists.manage, onSelect: () => setManage(true) },
        ...(!current.archived
          ? [
              {
                id: 'widget',
                label: tLists.showInWidget,
                checked: widgetList?.id === current.id,
                onSelect: () => {
                  void setPrefs({ widgetList: current.id }).then(() =>
                    toast(tLists.widgetShows(current.name)),
                  );
                },
              },
              {
                id: 'archive',
                label: tLists.archiveList,
                onSelect: () => {
                  archiveWithUndo(current, true);
                  leaveArchived(current.id);
                },
              },
            ]
          : []),
        ...(toBuy.length > 0
          ? [
              {
                id: 'buy-missing',
                label: tLists.buyMissing(toBuy.length),
                onSelect: () => void sendToBuy(),
              },
            ]
          : []),
        ...(isShopping && moduleStates?.pantry === true
          ? [{ id: 'fill-pantry', label: tLists.fillFromPantry, onSelect: () => setFill(true) }]
          : []),
        ...(isShopping && doneCount > 0 && moduleStates?.pantry === true
          ? [
              {
                id: 'to-pantry',
                label: tLists.toPantry(doneCount),
                onSelect: toPantry,
                disabled: moving,
              },
            ]
          : []),
        ...(!isShopping
          ? [
              ...(doneCount > 0
                ? [
                    {
                      id: 'reset',
                      label: tLists.reset,
                      onSelect: () =>
                        void undoableWithToast(tLists.resetDone, tLists.resetDone, () =>
                          resetList(current.id),
                        ),
                    },
                  ]
                : []),
              {
                id: 'duplicate',
                label: tLists.duplicate,
                onSelect: () =>
                  void undoableWithToast(tLists.duplicated, tLists.duplicated, async () => {
                    const id = await duplicateList(current.id);
                    setParams({ list: id }, { replace: true });
                  }),
              },
            ]
          : []),
        // A checklist can become a routine while that module is on (it keeps the name and its lines as steps).
        ...(current.kind === 'checklist' && moduleStates?.routines === true
          ? [
              {
                id: 'as-routine',
                label: tLists.asRoutine,
                // Navigate in the same tick: a later push would race the menu's own `history.back()` on close.
                onSelect: () => {
                  void bus.emit('routine.requested', {
                    name: current.name,
                    steps: shown.map((i) => i.name),
                  });
                  void navigate('/routines');
                },
              },
            ]
          : []),
        { id: 'share', label: tLists.share, onSelect: () => void share() },
      ]
    : // No list in use (all archived or deleted): the way back to the archive stays in the menu.
      lists && lists.length > 0
      ? [{ id: 'manage', label: tLists.manage, onSelect: () => setManage(true) }]
      : [];

  return (
    <>
      <PageHeader
        title={tLists.title}
        // While the items load the menu already sits where it will be (no jump on the phone).
        besideContent={!items || shown.length > 0 || !!tripLine}
        views={
          lists && current ? (
            <Tabs
              label={tLists.tabsLabel}
              items={sorted.map((l) => {
                const full = l.archived ? tLists.archivedTab(l.name) : l.name;
                const label = l.archived ? tLists.archivedTab(tabLabel(l.name)) : tabLabel(l.name);
                // A cut tab keeps the whole name for assistive tech; the page title below is never cut.
                return {
                  id: l.id,
                  label,
                  active: l.id === current.id,
                  ...(label !== full ? { name: full } : {}),
                };
              })}
              onSelect={(id) => {
                setParams({ list: id }, { replace: true });
              }}
            />
          ) : undefined
        }
      >
        {/* Rule 4: the head's action (the plus on the phone) is what one does here every day, an entry for the open
            list; a new list is rare and lies in the "⋯" menu. Without any list the action starts one. */}
        {noList ? (
          <PageAction
            short={t.nav.plusThings.list}
            plusName={tLists.newList}
            onClick={() => setListTarget('new')}
          >
            <Icon name="plus" size={18} />
            {tLists.newList}
          </PageAction>
        ) : (
          <PageAction
            short={addsArticle ? t.nav.plusThings.article : t.nav.plusThings.entry}
            plusName={addsArticle ? tLists.addArticle : tLists.newEntry}
            onClick={focusAdd}
            variant={isEmpty ? 'secondary' : 'primary'}
          >
            <Icon name="plus" size={18} />
            {addsArticle ? tLists.addArticle : tLists.newEntry}
          </PageAction>
        )}
        {/* Everything occasional: templates, editing, sharing, clearing a packing list. */}
        <StartDataMenu moduleId="lists" items={pageMenu} />
      </PageHeader>
      {/* An empty list has no figure: "0 offen" says nothing the empty state does not say better. */}
      {lists && current && read && isShopping && !isEmpty ? (
        <ListFigure
          name={current.name}
          open={openCount}
          detail={
            namedSectionCount(groups) > 0
              ? tLists.sectionsCount(namedSectionCount(groups))
              : undefined
          }
        />
      ) : null}
      {lists && current && !read ? <div aria-busy="true" data-testid="lists-reading" /> : null}
      {lists && !current ? (
        <EmptyState
          title={lists.length > 0 ? tLists.noListArchived : tLists.noListInUse}
          testId="lists-none"
        >
          {lists.length > 0 ? (
            <Button onClick={() => setManage(true)}>{tLists.manage}</Button>
          ) : null}
        </EmptyState>
      ) : null}
      {lists && current && read ? (
        <>
          {current.archived ? (
            <div className={styles.suggest} data-testid="lists-archived-note">
              <span>{tLists.archivedNote}</span>
              <Button onClick={() => archiveWithUndo(current, false)}>{tLists.unarchive}</Button>
            </div>
          ) : null}
          {/* The first row of the page: on the phone the "⋯" menu lies beside it (`besideContent`). An empty list
              has no such line; its empty state says it. */}
          {shown.length === 0 ? (
            tripLine ? (
              <ListSummary mark={mark} plan={plan}>
                {tripLine}
              </ListSummary>
            ) : null
          ) : isShopping ? (
            <ListSummary
              testId="lists-sums"
              mark={mark}
              plan={plan}
              note={sums.priced > 0 ? tLists.sumNote : undefined}
            >
              {sums.priced > 0 ? (
                <>
                  <span>{tLists.sumOpen(formatMoney(sums.openCents))}</span>
                  {' · '}
                  <span>{tLists.sumBasket(formatMoney(sums.doneCents))}</span>
                </>
              ) : // The head's figure is the open count; this line adds what is in the basket.
              doneCount === 0 ? (
                tLists.basketEmpty
              ) : (
                tLists.inBasket(doneCount, shown.length)
              )}
            </ListSummary>
          ) : (
            <div className={styles.progress} data-testid="lists-progress">
              <ListSummary mark={mark} plan={plan}>
                {[
                  isPacking
                    ? tLists.progressPacked(stats.done, stats.total)
                    : tLists.progress(stats.done, stats.total),
                  stats.complete ? (isPacking ? tLists.completePacked : tLists.complete) : '',
                  tripLine ?? '',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </ListSummary>
              <Progress value={stats.done} max={stats.total} label={current.name} />
            </div>
          )}
          {isPacking && current.place && current.tripDate ? (
            <TripWeather
              key={`${current.id}|${current.place}|${current.tripDate}`}
              place={current.place}
              tripDate={current.tripDate}
            />
          ) : null}
          {isEmpty ? (
            // M10: the next step is the field right below, with its verb button. The wrapper keeps
            // the empty state from taking the page's free height (it pushed the field to the bottom edge).
            <div className={styles.emptyHold}>
              <EmptyState
                title={tLists.empty}
                testId="lists-empty"
                motif={
                  // A list with its own icon or colour shows it; otherwise the module's signature.
                  mark ? (
                    <ListMark list={current} size={64} />
                  ) : (
                    <SignatureMark
                      id={current.kind === 'shopping' ? 'receipt' : 'todayCard'}
                      size={64}
                    />
                  )
                }
              />
            </div>
          ) : null}
          <div
            className={isShopping ? styles.paper : styles.sheet}
            data-testid={isShopping && shown.length > 0 ? 'receipt-paper' : undefined}
          >
            {shown.length === 0 ? null : groups.length === 1 && groups[0]!.id === '' ? (
              rows(current.id, current.name, shown)
            ) : (
              <GroupedList
                listId={current.id}
                label={current.name}
                groups={groups.map((g) => ({
                  id: g.id || 'none',
                  label: groupLabel(g.id),
                  count: g.items.length,
                  children: rows(`${current.id}:${g.id}`, groupLabel(g.id), g.items),
                }))}
              />
            )}
            {/* Rule 4: the add field is the list's last row and stays in view at the foot of a long list (`.add`). */}
            <form
              ref={form}
              onSubmit={add}
              className={styles.add}
              data-testid="lists-add"
              data-lists-add
            >
              <TextField
                label={tLists.addItem}
                labelHidden
                placeholder={tLists.placeholder[current.kind]}
                value={text}
                onChange={(e) => setText(e.target.value)}
                autoComplete="off"
                data-list-search
              />
              {isPacking ? (
                <TextField
                  label={tLists.categoryNow}
                  labelHidden
                  placeholder={tLists.categoryNow}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  list="lists-categories"
                  autoComplete="off"
                />
              ) : null}
              <Button type="submit" variant={submitVariant}>
                {tLists.addSubmit}
              </Button>
            </form>
            <datalist id="lists-categories">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
          {suggestions.length > 0 ? (
            <section aria-label={tLists.suggestions} className={styles.suggest}>
              <Button
                variant="ghost"
                aria-expanded={showSuggestions}
                onClick={() => setShowSuggestions((v) => !v)}
              >
                {tLists.suggestionsToggle(suggestions.length)}
              </Button>
              {(showSuggestions ? suggestions : []).map((name) => (
                <Button
                  key={name}
                  onClick={() => void addItem(current.id, name, current.kind)}
                  aria-label={tLists.suggestAdd(name)}
                >
                  + {name}
                </Button>
              ))}
            </section>
          ) : null}
          {/* After shopping: one tap clears what is in the basket (shown only then; also in the "⋯" menu). */}
          {isShopping && doneCount > 0 ? (
            <div className={styles.suggest}>
              {/* QA 8 X5: after ticking, "In Vorräte übernehmen" stands beside the one that only removes. */}
              {moduleStates?.pantry === true ? (
                <Button
                  variant="secondary"
                  onClick={toPantry}
                  disabled={moving}
                  data-testid="lists-to-pantry"
                >
                  {tLists.toPantry(doneCount)}
                </Button>
              ) : null}
              <Button variant="ghost" onClick={clearBought}>
                {tLists.clearBought(doneCount)}
              </Button>
            </div>
          ) : null}
        </>
      ) : null}
      <Dialog open={templates} onClose={() => setTemplates(false)} title={tLists.routines.title}>
        <p>{tLists.routines.hint}</p>
        <ul className={styles.templates}>
          {ROUTINES.map((id) =>
            // Focus checklist 9 (planner package 2): with the planner on, its „Woche prüfen“ replaces the
            // weekly routine – one place for the week; lists made from the template stay as they are.
            id === 'week' && moduleStates?.planner ? (
              <li key={id}>
                <Link to="/planner?check=1" onClick={() => setTemplates(false)}>
                  {tLists.routines.weekInPlanner}
                </Link>
              </li>
            ) : id !== 'week' && moduleStates?.routines ? (
              // With the routines module on, morning and evening routines live there (with steps and a start).
              <li key={id}>
                <Link to={`/routines?new=${id}`} onClick={() => setTemplates(false)}>
                  {tLists.routines.inRoutines(tLists.routines[id].name)}
                </Link>
              </li>
            ) : (
              <li key={id}>
                <Button
                  onClick={() => {
                    void createRoutine(id).then((listId) => {
                      setTemplates(false);
                      setParams({ list: listId }, { replace: true });
                      toast(tLists.routines.created);
                    });
                  }}
                >
                  {tLists.routines[id].name}
                </Button>
              </li>
            ),
          )}
        </ul>
        <h3>{tLists.fromTemplate}</h3>
        <ul className={styles.templates}>
          {PACKING_TEMPLATES.map((id) => (
            <li key={id}>
              <Button
                onClick={() => {
                  void createPackingFromTemplate(id).then((listId) => {
                    setTemplates(false);
                    setParams({ list: listId }, { replace: true });
                    toast(tLists.routines.created);
                  });
                }}
              >
                {t.onboarding.lists[id].name}
              </Button>
            </li>
          ))}
        </ul>
      </Dialog>
      <ItemEditor
        item={editingItem}
        kind={current?.kind ?? 'checklist'}
        lists={sorted}
        onClose={() => setEditingItem(null)}
      />
      <ListEditor
        target={listTarget}
        existing={lists ?? []}
        onClose={() => setListTarget(null)}
        onSaved={(id) => setParams({ list: id }, { replace: true })}
      />
      {current ? (
        <FillFromPantry
          open={fill}
          listId={current.id}
          listName={current.name}
          openNames={shown.filter((i) => !i.done).map((i) => i.name)}
          onClose={() => setFill(false)}
        />
      ) : null}
      <ShareToList
        entries={shared}
        lists={inUse}
        onClose={closeShare}
        onAdded={(id) => setParams({ list: id }, { replace: true })}
      />
      <ManageLists
        onArchived={leaveArchived}
        open={manage}
        lists={lists ?? []}
        items={items ?? []}
        onClose={() => setManage(false)}
        onEdit={(l) => setListTarget(l)}
        onOpenList={(id) => setParams({ list: id }, { replace: true })}
      />
    </>
  );
}

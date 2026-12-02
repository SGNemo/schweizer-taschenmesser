import { markAct } from '@/ui/scene/act';
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { PlanMarkLink } from '@/core/entitylinks/PlanMark';
import { planMarkOf } from '@/core/entitylinks/planMarkRead';
import { usePlanRowEntries } from '@/core/entitylinks/planRow';
import { useSharedLiveQuery } from '@/core/modules/sharedQuery';
import { bus } from '@/core/events';
import { useModuleStates } from '@/core/modules/activation';
import { whenServicesSettled } from '@/core/modules/servicesReady';
import { useSettled } from '@/core/status/settled';
import { useSettings } from '@/core/settings/settings';
import { SETTINGS_DEFAULTS, SETTINGS_SCOPE, settingsSchema } from '../settings';
import { StartDataMenu } from '@/core/importer/StartDataMenu';
import type { Stored } from '@/core/db/types';
import { useUiStore } from '@/stores/ui';
import { undoableWithToast } from '@/core/undo/withToast';
import { formatDay, today, daysBetween } from '@/core/time/dates';
import { formatMoney } from '@/core/money';
import { t } from '@/strings';
import {
  Badge,
  Button,
  EmptyState,
  Checkbox,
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
  groupItems,
  listAsText,
  namedSectionCount,
  pickWidgetList,
  sharedEntries,
  PACKING_TEMPLATES,
  progress,
  sortItems,
  splitArchived,
  suggestNames,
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
  listRepo,
  resetList,
} from '../repo';
import type { Item } from '../schema';
import { addRequested } from '../services';
import { createPackingFromTemplate, createRoutine, ROUTINES } from '../templates';
import styles from './lists.module.css';

/** A ticked entry keeps its place this long (with "Rückgängig" in the notice) before it moves down. */
const HOLD_MS = 4000;

function toggle(item: Stored<Item>, done: boolean) {
  // the user's own act: a tick that crosses a step of the camp may celebrate (living scenes)
  markAct('lists');
  const message = done ? t.lists.tickedItem(item.name) : t.lists.reopenedItem(item.name);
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
    input?.scrollIntoView({ block: 'center' });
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
          ? t.lists.tripPast
          : d === 0
            ? t.lists.tripToday
            : d === 1
              ? t.lists.tripTomorrow
              : t.lists.tripIn(d),
      );
      parts.push(formatDay(current.tripDate, 'dd.MM.yyyy'));
    }
    return parts.join(' · ') || undefined;
  })();

  async function share() {
    if (!current) return;
    const text = listAsText(current.name, shown);
    try {
      if (typeof navigator.share === 'function')
        await navigator.share({ title: current.name, text });
      else {
        await navigator.clipboard.writeText(text);
        void toast(t.lists.shareCopied);
      }
    } catch {
      // the share sheet was closed: nothing to do
    }
  }

  /** Bought goods go to the pantry (amount added to the item of that name), then the bought entries are cleared. */
  async function toPantry() {
    if (!current) return;
    const bought = shown.filter((i) => i.done);
    await whenServicesSettled();
    for (const i of bought)
      await bus.emit('pantry.restock', {
        name: i.name,
        ...(i.quantity ? { quantity: i.quantity } : {}),
      });
    await clearDone(current.id);
    void toast(t.lists.toPantryDone(bought.length));
  }

  async function sendToBuy() {
    for (const i of toBuy) {
      await addRequested({ name: i.name, ...(i.quantity ? { quantity: i.quantity } : {}) });
      await itemRepo.update(i.id, { toBuy: undefined });
    }
    void toast(t.lists.buyMissingDone(toBuy.length));
  }

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!current) return;
    await addItem(current.id, text, current.kind, { category: isPacking ? category.trim() : '' });
    setText('');
  }

  const groups = groupItems(shown, isShopping ? 'section' : 'category');
  const groupLabel = (id: string) =>
    isShopping ? (id ? t.lists.sections[id]! : t.lists.noSection) : id || t.lists.sections.other!;

  const renderRow = (i: Stored<Item>) => (
    <ItemRow
      key={i.id}
      title={i.name}
      titleFull
      done={i.done}
      className={styles.itemRow}
      lead={
        <Checkbox
          label={i.name}
          labelHidden
          checked={i.done}
          onChange={(e) => tick(i, e.target.checked)}
          // Ticked in grey, as in ToDos: the accent stays for the page's one action.
          tone="neutral"
          data-row-tick
        />
      }
      end={
        <span className={styles.meta}>
          {i.toBuy ? <Badge tone="info">{t.lists.toBuyBadge}</Badge> : null}
          {i.recurring ? <Badge>{t.lists.recurringBadge}</Badge> : null}
          {i.priceCents !== undefined ? (
            <span className={styles.quantity}>{formatMoney(i.priceCents)}</span>
          ) : null}
          {i.quantity ? <span className={styles.quantity}>{i.quantity}</span> : null}
        </span>
      }
      // The whole row ticks; the pencil (and the dialog behind it) edits and deletes.
      onOpen={() => tick(i, !i.done)}
      onSwipeRight={() => tick(i, !i.done)}
      swipeRightLabel={t.lists.swipeDone}
      onSwipeLeft={() =>
        void undoableWithToast(t.lists.removedItem(i.name), t.lists.removedItem(i.name), () =>
          itemRepo.remove(i.id),
        )
      }
      swipeLeftLabel={t.actions.delete}
      actions={
        <IconButton label={t.lists.editItem} onClick={() => setEditingItem(i)}>
          <Icon name="edit" />
        </IconButton>
      }
    />
  );

  const openCount = shown.filter((i) => !i.done).length;
  // An empty list's next step is its first entry (follow-up (a) of 0b-8): the field's own button carries the verb and
  // is the page's filled action on the desktop; "Neue Liste" steps back. On the phone the plus stays "Neue Liste"
  // (decided), so the field's button is outlined there. One way in: no second button in the empty state.
  // Only once the list is painted (`read`) and its items are in: before that the head keeps its usual emphasis.
  const isEmpty = !!current && read && items !== undefined && shown.length === 0;
  const submitVariant = !isEmpty ? 'ghost' : phone ? 'secondary' : 'primary';
  // In every state: the phone keeps the field wide with the short verb (the placeholder says what goes in).
  const submitLabel = isShopping && !phone ? t.lists.emptyAction : t.lists.addSubmit;
  const clearBought = () => {
    if (!current) return;
    const id = current.id;
    void undoableWithToast(t.lists.cleared(doneCount), t.lists.cleared(doneCount), () =>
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
      add: t.lists.plan.add,
      placed: t.lists.plan.placed,
      waits: t.lists.plan.waits,
      remove: t.lists.plan.remove,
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
        // On an empty list the field stands right under the empty state: no second way to it.
        ...(isEmpty ? [] : [{ id: 'add-item', label: t.lists.addItem, onSelect: focusAdd }]),
        ...(isShopping && doneCount > 0
          ? [{ id: 'clear-bought', label: t.lists.clearBought(doneCount), onSelect: clearBought }]
          : []),
        ...planEntries.filter((e) => e.id !== 'to-plan'),
        { id: 'templates', label: t.lists.routines.title, onSelect: () => setTemplates(true) },
        { id: 'edit-list', label: t.lists.editList, onSelect: () => setListTarget(current) },
        { id: 'manage', label: t.lists.manage, onSelect: () => setManage(true) },
        ...(!current.archived
          ? [
              {
                id: 'widget',
                label: t.lists.showInWidget,
                checked: widgetList?.id === current.id,
                onSelect: () => {
                  void setPrefs({ widgetList: current.id }).then(() =>
                    toast(t.lists.widgetShows(current.name)),
                  );
                },
              },
              {
                id: 'archive',
                label: t.lists.archiveList,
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
                label: t.lists.buyMissing(toBuy.length),
                onSelect: () => void sendToBuy(),
              },
            ]
          : []),
        ...(isShopping && moduleStates?.pantry === true
          ? [{ id: 'fill-pantry', label: t.lists.fillFromPantry, onSelect: () => setFill(true) }]
          : []),
        ...(isShopping && doneCount > 0 && moduleStates?.pantry === true
          ? [
              {
                id: 'to-pantry',
                label: t.lists.toPantry(doneCount),
                onSelect: () => void toPantry(),
              },
            ]
          : []),
        ...(!isShopping
          ? [
              ...(doneCount > 0
                ? [
                    {
                      id: 'reset',
                      label: t.lists.reset,
                      onSelect: () =>
                        void undoableWithToast(t.lists.resetDone, t.lists.resetDone, () =>
                          resetList(current.id),
                        ),
                    },
                  ]
                : []),
              {
                id: 'duplicate',
                label: t.lists.duplicate,
                onSelect: () =>
                  void undoableWithToast(t.lists.duplicated, t.lists.duplicated, async () => {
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
                label: t.lists.asRoutine,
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
        { id: 'share', label: t.lists.share, onSelect: () => void share() },
      ]
    : // No list in use (all archived or deleted): the way back to the archive stays in the menu.
      lists && lists.length > 0
      ? [{ id: 'manage', label: t.lists.manage, onSelect: () => setManage(true) }]
      : [];

  return (
    <>
      <PageHeader
        title={t.lists.title}
        // While the items load the menu already sits where it will be (no jump on the phone).
        besideContent={!items || shown.length > 0 || !!tripLine}
        views={
          lists && current ? (
            <Tabs
              label={t.lists.tabsLabel}
              items={sorted.map((l) => ({
                id: l.id,
                label: l.archived ? t.lists.archivedTab(l.name) : l.name,
                active: l.id === current.id,
              }))}
              onSelect={(id) => {
                setParams({ list: id }, { replace: true });
              }}
            />
          ) : undefined
        }
      >
        {/* Rule 4: items are added in the list's last row; the head's action (the plus on the phone) is a new
            list, as `e2e/mobile-layout.spec.ts` pins it. */}
        <PageAction
          short={t.nav.plusThings.list}
          plusName={t.lists.newList}
          onClick={() => setListTarget('new')}
          variant={isEmpty ? 'secondary' : 'primary'}
        >
          <Icon name="plus" size={18} />
          {t.lists.newList}
        </PageAction>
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
              ? t.lists.sectionsCount(namedSectionCount(groups))
              : undefined
          }
        />
      ) : null}
      {lists && current && !read ? <div aria-busy="true" data-testid="lists-reading" /> : null}
      {lists && !current ? (
        <EmptyState
          title={lists.length > 0 ? t.lists.noListArchived : t.lists.noListInUse}
          testId="lists-none"
        >
          {lists.length > 0 ? (
            <Button onClick={() => setManage(true)}>{t.lists.manage}</Button>
          ) : null}
        </EmptyState>
      ) : null}
      {lists && current && read ? (
        <>
          {current.archived ? (
            <div className={styles.suggest} data-testid="lists-archived-note">
              <span>{t.lists.archivedNote}</span>
              <Button onClick={() => archiveWithUndo(current, false)}>{t.lists.unarchive}</Button>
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
              note={sums.priced > 0 ? t.lists.sumNote : undefined}
            >
              {sums.priced > 0 ? (
                <>
                  <span>{t.lists.sumOpen(formatMoney(sums.openCents))}</span>
                  {' · '}
                  <span>{t.lists.sumBasket(formatMoney(sums.doneCents))}</span>
                </>
              ) : // The head's figure is the open count; this line adds what is in the basket.
              doneCount === 0 ? (
                t.lists.basketEmpty
              ) : (
                t.lists.inBasket(doneCount, shown.length)
              )}
            </ListSummary>
          ) : (
            <div className={styles.progress} data-testid="lists-progress">
              <ListSummary mark={mark} plan={plan}>
                {[
                  isPacking
                    ? t.lists.progressPacked(stats.done, stats.total)
                    : t.lists.progress(stats.done, stats.total),
                  stats.complete ? (isPacking ? t.lists.completePacked : t.lists.complete) : '',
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
            // M10: the next step is the field right below, with its verb button (`submitLabel`). The wrapper keeps
            // the empty state from taking the page's free height (it pushed the field to the bottom edge).
            <div className={styles.emptyHold}>
              <EmptyState
                title={t.lists.empty}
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
              <ItemList label={current.name}>{shown.map(renderRow)}</ItemList>
            ) : (
              <GroupedList
                listId={current.id}
                label={current.name}
                groups={groups.map((g) => ({
                  id: g.id || 'none',
                  label: groupLabel(g.id),
                  count: g.items.length,
                  children: <ItemList label={groupLabel(g.id)}>{g.items.map(renderRow)}</ItemList>,
                }))}
              />
            )}
            {/* Rule 4: the add field stays, as the quiet last row of the list. */}
            <form ref={form} onSubmit={add} className={styles.add} data-testid="lists-add">
              <TextField
                label={t.lists.addItem}
                labelHidden
                placeholder={t.lists.placeholder[current.kind]}
                value={text}
                onChange={(e) => setText(e.target.value)}
                autoComplete="off"
                data-list-search
              />
              {isPacking ? (
                <TextField
                  label={t.lists.categoryNow}
                  labelHidden
                  placeholder={t.lists.categoryNow}
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  list="lists-categories"
                  autoComplete="off"
                />
              ) : null}
              <Button type="submit" variant={submitVariant}>
                {submitLabel}
              </Button>
            </form>
            <datalist id="lists-categories">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
          {suggestions.length > 0 ? (
            <section aria-label={t.lists.suggestions} className={styles.suggest}>
              <Button
                variant="ghost"
                aria-expanded={showSuggestions}
                onClick={() => setShowSuggestions((v) => !v)}
              >
                {t.lists.suggestionsToggle(suggestions.length)}
              </Button>
              {(showSuggestions ? suggestions : []).map((name) => (
                <Button
                  key={name}
                  onClick={() => void addItem(current.id, name, current.kind)}
                  aria-label={t.lists.suggestAdd(name)}
                >
                  + {name}
                </Button>
              ))}
            </section>
          ) : null}
          {/* After shopping: one tap clears what is in the basket (shown only then; also in the "⋯" menu). */}
          {isShopping && doneCount > 0 ? (
            <div className={styles.suggest}>
              <Button variant="ghost" onClick={clearBought}>
                {t.lists.clearBought(doneCount)}
              </Button>
            </div>
          ) : null}
        </>
      ) : null}
      <Dialog open={templates} onClose={() => setTemplates(false)} title={t.lists.routines.title}>
        <p>{t.lists.routines.hint}</p>
        <ul className={styles.templates}>
          {ROUTINES.map((id) =>
            // Focus checklist 9 (planner package 2): with the planner on, its „Woche prüfen“ replaces the
            // weekly routine – one place for the week; lists made from the template stay as they are.
            id === 'week' && moduleStates?.planner ? (
              <li key={id}>
                <Link to="/planner?check=1" onClick={() => setTemplates(false)}>
                  {t.lists.routines.weekInPlanner}
                </Link>
              </li>
            ) : id !== 'week' && moduleStates?.routines ? (
              // With the routines module on, morning and evening routines live there (with steps and a start).
              <li key={id}>
                <Link to={`/routines?new=${id}`} onClick={() => setTemplates(false)}>
                  {t.lists.routines.inRoutines(t.lists.routines[id].name)}
                </Link>
              </li>
            ) : (
              <li key={id}>
                <Button
                  onClick={() => {
                    void createRoutine(id).then((listId) => {
                      setTemplates(false);
                      setParams({ list: listId }, { replace: true });
                      toast(t.lists.routines.created);
                    });
                  }}
                >
                  {t.lists.routines[id].name}
                </Button>
              </li>
            ),
          )}
        </ul>
        <h3>{t.lists.fromTemplate}</h3>
        <ul className={styles.templates}>
          {PACKING_TEMPLATES.map((id) => (
            <li key={id}>
              <Button
                onClick={() => {
                  void createPackingFromTemplate(id).then((listId) => {
                    setTemplates(false);
                    setParams({ list: listId }, { replace: true });
                    toast(t.lists.routines.created);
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

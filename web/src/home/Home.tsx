import { WidgetErrorBoundary } from '@/layout/WidgetErrorBoundary';
import {
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  memo,
  startTransition,
  Suspense,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { useModuleStates } from '@/core/modules/activation';
import { useAttentionItems, useCalendarItems, usePlanToday } from '@/core/modules/contributions';
import { useHideValuesSetting } from '@/core/focus/hideValues';
import { RevealScope } from '@/core/focus/reveal';
import { useAppHasEntries, useSetupState } from '@/core/setup/hooks';
import { showChecklistLine, useChecklist } from '@/core/setup/checklist';
import { useFocusSettings } from '@/core/settings/focus';
import { today } from '@/core/time/dates';
import { now } from '@/core/time/now';
import { lazyComponent } from '@/core/modules/lazy';
import { OverviewBlocksContext } from '@/core/modules/overviewBlocks';
import { isWidgetVisible, widgetMaturity } from './maturity';
import { availableManifests } from '@/core/modules/available';
import { allManifests } from '@/core/modules/registry';
import type {
  Maturity,
  WidgetDef,
  WidgetSetupStep,
  WidgetSize,
  WidgetVariant,
} from '@/core/modules/types';
import { moduleSettingsPath } from '@/pages/settings/modulePath';
import { t } from '@/strings';
import { tComfort } from '@/strings.comfort';
import { tCockpit } from '@/strings.cockpit';
import { enterCockpit, exitCockpit } from '@/layout/useCockpit';
import { usePageMark } from '@/layout/pageMark';
import { HOME_VIEWS, usePictures, useUiStore } from '@/stores/ui';
import { skyToneOf, useSharedSky } from '@/core/scene/sharedSky';
import { OverviewShownContext } from './shown';
import type { PictureKind } from '@/ui/scene/gate';
import { PictureKindContext } from '@/ui/scene/kindContext';
import { useHoldPictures } from '@/ui/scene/hold';
import { useSceneEnv } from '@/ui/scene/useSceneEnv';
import { headMark } from './headMark';
import { pictureKinds } from './pictureKinds';
import { isWidePlace, usePageWide, WIDE_QUERY } from './widePlace';
import './Pictures.css';
import { SignatureMark } from '@/ui/identity';
import { ChecklistCard } from '@/layout/setup/ChecklistCard';
import { WelcomeOffer } from '@/layout/setup/WelcomeCard';
import {
  Button,
  Card,
  Dialog,
  EmptyState,
  Icon,
  IconButton,
  patternStyles,
  Segmented,
  SettingsLink,
  Skeleton,
  Switch,
  useMediaQuery,
  HiddenWidgetsContext,
  WidePlaceContext,
  WidgetEmptyReport,
  WidgetSizeContext,
} from '@/ui';
import { widgetsOf } from './AutoWidget';
import { AgendaBlock, AgendaReserve } from './AgendaBlock';
import { overviewCollision } from './collision';
import { agendaRange } from './agenda';
import { AttentionReserve, AttentionStrip } from './AttentionStrip';
import {
  activeCovers,
  AGENDA_KEY,
  ATTENTION_KEY,
  isAgendaVisible,
  type HomeView,
} from './attentionFold';
import { CockpitStats } from './CockpitStats';
import { OverviewHead } from './OverviewHead';
import { HeadLines, HeadLinesReserve } from './HeadLines';
import { buildHeadLines, clockOf, nowTodoOf } from './dayLines';
import { useCalmFrame } from './calmBand';
import { useLoadStatus } from './loadStatus';
import { ResumeCard } from './ResumeCard';
import { SetupProbe } from './setupProbe';
import { SetupRow, type SetupRowItem } from './SetupRow';
import {
  groupByArea,
  openSections,
  readSectionState,
  writeSectionState,
  type SectionId,
} from './areaSections';
import { PinnedTools } from './PinnedTools';
import { gridColumns, SETTLE_CAP_MS, stagedCards, useGridBuildUp, usePackedGrid } from './masonry';
import {
  cardReserve,
  linesReserveOf,
  mainCardPlace,
  useSizeMemory,
  type BlockId,
  type CardPlace,
  type SizeView,
} from './sizeMemory';
import { defaultBlockHeight } from './blockDefaults';

import styles from './Home.module.css';
import {
  COCKPIT_SCOPE,
  DEFAULT_LAYOUT,
  HOME_SCOPE,
  effectiveSize,
  FRONT_WIDGETS,
  isCalmVisible,
  mergeOrder,
  moveKey,
  orderWidgets,
  resetLayout,
  toggleHidden,
  TODAY_KEY,
  togglePinned,
  updateLayout,
  useHomeLayouts,
  widgetKey,
  withoutFolded,
  withSize,
} from './layout';

interface Entry extends WidgetDef {
  key: string;
  moduleId: string;
  /** Module maturity tightened by the widget's own (`home/maturity.ts`); drives the badge. */
  effectiveMaturity: Maturity;
  /** Frame shape: the widget's own variant, else the module's identity (`identity.widget`). */
  variant: WidgetVariant;
  Component: ReturnType<typeof lazyComponent>;
  /** The optional head control (`WidgetDef.headAction`), lazy like the widget. */
  HeadAction?: ReturnType<typeof lazyComponent>;
}

/** The head's phone rule (`OverviewHead.module.css`): the day lines stand in the head, under the date. */
const LINES_IN_HEAD_QUERY = '(max-width: 40rem)';

/** Lazy components are created once per widget, not per render. */
const componentCache = new Map<string, Entry['Component']>();
const componentFor = (key: string, load: WidgetDef['component']) => {
  let c = componentCache.get(key);
  if (!c) componentCache.set(key, (c = lazyComponent(load)));
  return c;
};

/** Widgets of the modules available on this platform (resolved after `initPlatform()`). */
const allEntries = (): Entry[] =>
  availableManifests().flatMap((m) =>
    widgetsOf(m).map((w) => {
      const key = widgetKey(m.id, w.id);
      return {
        ...w,
        to: w.to ?? m.routes?.[0]?.path,
        moduleId: m.id,
        effectiveMaturity: widgetMaturity(m.maturity, w),
        variant: w.variant ?? m.identity.widget,
        key,
        Component: componentFor(key, w.component),
        ...(w.headAction ? { HeadAction: componentFor(`${key}|head`, w.headAction) } : {}),
      };
    }),
  );

/** Size classes are widths; `s` is one column and needs no class. */
const SIZE_CLASS: Record<WidgetSize, string> = { s: '', m: styles.m!, l: styles.l! };

/**
 * The overview. With `cockpit` it is the cockpit's widget wall: own layout scope, no greeting,
 * cards or weather line, optional dense grid and large figures (`CockpitStats`).
 */
/** How long the overview waits for its blocks ("Jetzt wichtig", the agenda) before it paints without them. */
export const BLOCKS_CAP_MS = 2 * SETTLE_CAP_MS;
/**
 * The last cap of a first start (nothing noted for this view and width), this long after mount at most; a source that
 * never answers must not pin the page:
 * - wide windows: the blocks' defaults swap together (P5 b); after it a block whose data is there no longer waits for
 *   the others;
 * - the phone form: the grid waits unpainted for the blocks' data (P5 c) up to it instead of `BLOCKS_CAP_MS`.
 */
export const COLD_SWAP_CAP_MS = 4 * BLOCKS_CAP_MS;

/** The routines' card: hidden, the „Heute“ card leaves out its routines group too (`todos/widgets/TodayGroups`). */
const ROUTINES_CARD = 'routines:due';

export function Home({ cockpit = false }: { cockpit?: boolean }) {
  const scope = cockpit ? COCKPIT_SCOPE : HOME_SCOPE;
  const states = useModuleStates();
  const tx = tCockpit.use();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // The shell keeps one instance for the page and the cockpit (`cockpit` flips on it): both layouts are loaded, so a
  // switch draws the new scope's at once and the cards both scopes show stay mounted.
  const saved = useHomeLayouts()?.[scope];
  const [sheetOpen, setSheetOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  // The card sheet and the reset dialog edit one scope: a switch closes them (as a fresh page did).
  const [openScope, setOpenScope] = useState(scope);
  if (openScope !== scope) {
    setOpenScope(scope);
    setSheetOpen(false);
    setResetOpen(false);
  }
  const editing = useUiStore((s) => s.homeEditing);
  const setEditing = useUiStore((s) => s.setHomeEditing);
  // "Anpassen" and "Fertig" are two buttons: the one clicked goes away with the switch. The focus
  // follows to the other one instead of falling to <body> (WCAG 2.4.3).
  const editToggleRef = useRef<HTMLButtonElement>(null);
  const editingBefore = useRef(editing);
  useEffect(() => {
    if (editingBefore.current === editing) return;
    editingBefore.current = editing;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    // the cockpit's overview has no "Anpassen" of its own: its bar's toggle takes the focus
    (
      editToggleRef.current ?? document.querySelector<HTMLElement>('[data-cockpit-customize]')
    )?.focus();
  }, [editing]);

  const layout = saved ?? DEFAULT_LAYOUT;
  const showPreview = useUiStore((s) => s.showPreview);
  // Widgets of enabled modules; a widget marked preview only with "In Arbeit anzeigen" or when pinned.
  const entries = useMemo(
    () =>
      withoutFolded(
        allEntries().filter(
          (e) =>
            states?.[e.moduleId] &&
            isWidgetVisible(e.key, e, { showPreview, pinned: layout.pinned }),
        ),
      ),
    [states, showPreview, layout.pinned],
  );
  // The cards are drawn only once the saved layout is read: before that the default order (and cards the person
  // has hidden) would show for a moment and then jump. What depends on "are there cards at all" (the head's tools,
  // the hint for an overview without cards) keeps using `entries`, so nothing of it flashes in the meantime.
  const layoutRead = saved !== undefined;
  const ordered = useMemo(
    () => (layoutRead ? orderWidgets(entries, layout) : []),
    [entries, layout, layoutRead],
  );
  const homeView = useUiStore((s) => s.homeView);
  const setHomeView = useUiStore((s) => s.setHomeView);
  const calm = homeView === 'calm' && !editing && !cockpit;
  // „Mehr anzeigen“ in „Ruhig“ (QA 8 D1, R1): the other cards open below the button for this visit – not stored, not
  // synced, and it never writes the view (only the switch on the page does). A reload is „Ruhig“ closed again.
  const [more, setMore] = useState(false);
  // whatever changes the view (the switch, the settings, a reset) closes it again
  const [moreFor, setMoreFor] = useState(homeView);
  if (moreFor !== homeView) {
    setMoreFor(homeView);
    setMore(false);
  }
  const expanded = calm && more;
  // The day lines stand in the head on a phone (under the date, the tools below them), else in the full row under the
  // greeting and the tools (P5 B: in „Kurz“ the main zone's first block). The head's own phone rule is 40 rem.
  const linesInHead = useMediaQuery(LINES_IN_HEAD_QUERY);
  // „Jetzt wichtig“ shows something (`AttentionStrip`, reported before the paint): only then „Kurz“ gives it the
  // aside beside the cards; without it the main zone takes the full width (`Home.module.css`, `.split`).
  const [stripShows, setStripShows] = useState(true);
  // „Noch einzurichten“ (QA round 7 H1): widgets that say they are not set up yet (`WidgetDef.setup`) stand in one row
  // under the cards instead of as an empty card – on the overview outside the edit mode; the cockpit keeps its cards.
  const probed = cockpit ? [] : ordered.filter((e) => e.setup && !layout.hidden.includes(e.key));
  const [setupStates, setSetupStates] = useState<Record<string, WidgetSetupStep | null>>({});
  // The answers so far, outside the state: an answer that changes nothing schedules no render of the overview (every
  // probe answers again when the hidden overview is shown, `layout/KeptOverview.tsx`).
  const setupAnswers = useRef(setupStates);
  const onSetupState = useCallback((key: string, state: WidgetSetupStep | null) => {
    const m = setupAnswers.current;
    const was = m[key];
    if (
      was === state ||
      (was &&
        state &&
        was.action === state.action &&
        was.to === state.to &&
        was.stepId === state.stepId)
    )
      return;
    setupAnswers.current = { ...m, [key]: state };
    setSetupStates(setupAnswers.current);
  }, []);
  const setupKnown = probed.every((e) => setupStates[e.key] !== undefined);
  const hiddenByUser = ordered.filter((e) => layout.hidden.includes(e.key));
  // Keys the calm view may show; a Heute card the user hid lets the month card stand in.
  const available = ordered.filter((e) => !layout.hidden.includes(e.key)).map((e) => e.key);
  // „Ausführlich“ and the opened „Ruhig“ have the row; closed „Ruhig“ (and a card the person pinned there) keeps a card
  const notSetUp = (key: string) =>
    !editing &&
    (!calm || (expanded && !isCalmVisible(key, layout, available))) &&
    !!setupStates[key];
  // What is on the page beside the widgets (never while editing: the edit mode shows the cards only).
  const view: HomeView = calm ? 'calm' : 'all';
  const agendaOn = !editing && isAgendaVisible(layout, view);
  // The "Heute" card lists something unless "Jetzt dran" and the day plan are both off (then it shows a hint).
  const [focus] = useFocusSettings();
  const cardLists = focus.nextOne || focus.dayPlan;
  // The blocks under the head load on their own (layout, "Jetzt wichtig", the agenda's days). Drawn one by one each
  // would push the others down; they appear together once all that will show have their data (same shared queries
  // as the blocks use, nothing is read twice).
  const stripOn = !editing && !layout.hidden.includes(ATTENTION_KEY);
  // „Der Tag im Kopf“ (QA 8 T2): the morning lines under the date, only in „Kurz“ (never while editing, never the
  // cockpit); they read the same shared queries as the strip and the agenda.
  const linesOn = calm && layoutRead && layout.dayLines;
  // Build-up state (see below at `useGridBuildUp`): true once the first cards stand.
  const [built, setBuilt] = useState(false);
  // both steps have shown: a card that mounts later (another view, a new card) shows at once
  const [stepsDone, setStepsDone] = useState(false);
  // The heights the blocks and the cards stood at last time on this device, for this view and width (P5 A,
  // `sizeMemory.ts`): read once per visit, written once the page has built up. A block with a known height is reserved
  // (a quiet placeholder of that height) and the cards do not wait for it; the cards hold theirs while they load.
  const sizeView: SizeView = cockpit ? (layout.dense ? 'dense' : 'cockpit') : calm ? 'calm' : 'all';
  const memory = useSizeMemory(sizeView, stepsDone);
  const { noteBlock, noteCard } = memory;
  // A first start (nothing noted for this view near this width, P5 b): on wide windows each block that is on reserves
  // its smallest form (`blockDefaults.ts`) instead of holding the grid unpainted; the blocks swap to their real form
  // together (`blocksReady`), the one correction. A view and width with a note but no height for a block keeps the note's
  // meaning: the block had nothing to show last time, no reserve.
  const cold = memory.sizes === undefined;
  // Wide windows only (`desktop` is `WIDE_QUERY`, the page's phone query): in the phone form the blocks stand over the
  // whole width above every card, and no fixed default fits their real heights (`blockDefaults.ts`): there the grid
  // waits unpainted for the blocks' data instead (`blocksCapMs` below).
  const desktop = useMediaQuery(WIDE_QUERY);
  // The welcome card of an empty app lies above them: its answer (shown or not) is waited for too.
  const setup = useSetupState();
  // the welcome card and the setup line hide once modules hold entries: their answer is waited for too (no shift)
  const hasEntries = useAppHasEntries();
  // ... and the defaults stand only once that answer is in: the card comes above them, and „Kurz“'s zone wrapper (a box
  // from the last 2-column row on) holding reserves would move as a whole (seed-less profile, 1366, cold CLS 0.10). No
  // card stands before it either (`cardsReady`).
  const coldDefault = (block: BlockId) =>
    cold && desktop && (cockpit || (setup !== undefined && hasEntries !== undefined))
      ? defaultBlockHeight(block, sizeView)
      : undefined;
  const stripNoted = memory.sizes?.blocks.strip;
  const stripReserve = stripNoted ?? coldDefault('strip');
  const agendaNoted = memory.sizes?.blocks.agenda;
  const agendaReserve = agendaNoted ?? coldDefault('agenda');
  // Where „Kurz“'s lines and cards stand (`CardPlace`): beside the aside (`zone`) or over the full width. Set in a layout
  // effect below (after the commit that changed the grid's class, before any measurement of it), so a height is noted
  // under the place it was measured in.
  const placeRef = useRef<CardPlace>('');
  // „Kurz“'s zone wrapper, and the step its frame stands in (`calmBand.ts`): in the band the aside holds the lines too;
  // below it there are no zones at all (everything stands over the full width, noted under that place only)
  const [calmZoneEl, setCalmZoneEl] = useState<HTMLDivElement | null>(null);
  const calmFrame = useCalmFrame(calm ? calmZoneEl : null);
  const calmBand = calmFrame === 'band';
  const zonesStand = calmFrame !== 'narrow';
  // at start the aside is expected exactly when the strip has a note (`aside` below); in the band the lines always
  // stand in it
  const zoneAtStart = calm && zonesStand && (stripNoted !== undefined || calmBand);
  // noted in this view: the lines were on last time, so their reserve stands already before the layout is read (the
  // head paints first, its tools would move for them), in the place they are expected in (beside the aside when the
  // strip has a note)
  const linesNoted = calm ? linesReserveOf(memory.sizes, zoneAtStart) : undefined;
  // the default only once the layout says the lines are on (`linesOn`)
  const linesReserve = linesOn ? (linesNoted ?? coldDefault('lines')) : undefined;
  const noteStrip = useCallback((h: number | undefined) => noteBlock('strip', h), [noteBlock]);
  const noteAgenda = useCallback((h: number) => noteBlock('agenda', h), [noteBlock]);
  const noteLines = useCallback(
    (h: number) => noteBlock(placeRef.current === 'zone' ? 'linesZone' : 'lines', h),
    [noteBlock],
  );
  // the lines have nothing to show (or are off): forgotten in both places
  const forgetLines = useCallback(() => {
    noteBlock('lines', undefined);
    noteBlock('linesZone', undefined);
  }, [noteBlock]);
  const noteMainCard = useCallback(
    (el: HTMLElement, h: number) => noteCard(el, h, placeRef.current),
    [noteCard],
  );
  const noteRestCard = useCallback(
    (el: HTMLElement, h: number) => noteCard(el, h, 'rest'),
    [noteCard],
  );
  // The strip's sources (the slowest data of the start, QA 8 Z1) start once the first cards stand when the strip has a
  // reserve: the cards neither wait for them nor share the main thread with them. Not with the morning lines (the
  // „Heute“ card leaves out what they name: they are read at once, as before). Without cards (an empty state) nothing
  // builds up: the sources run at once.
  // The remembered height, not the first start's default: without a note the sources start at once, so the strip's
  // correction comes early.
  const attention = useAttentionItems(
    undefined,
    stripNoted === undefined || linesOn || built || (states !== undefined && entries.length === 0),
  );
  const day = today();
  const agendaItems = useCalendarItems(agendaRange(day));
  // the planner's step under „Jetzt dran“ (the card's own shared query): „Fällig“ does not name it again
  const planDay = usePlanToday();
  // „Noch einzurichten“ leaves out what the setup line above already names (QA round 7 H1)
  const checklist = useChecklist();
  const lineSteps =
    checklist &&
    hasEntries !== undefined &&
    showChecklistLine(checklist.state, checklist.list, hasEntries)
      ? checklist.list.open.map((i) => i.id)
      : [];
  // "Werte ausblenden" is read before the first paint: amounts are dots until it is known (fail closed), and
  // nobody should see them turn into figures a moment later.
  const hideValuesRead = useHideValuesSetting() !== undefined;
  // Capped: a source that never answers must not keep the whole page empty. Longer than the cards' cap: the blocks lie
  // above everything, so one that comes after the cap (a strip that was drawn short) moves the whole page, and on a
  // slow device "Jetzt wichtig" took longer than `SETTLE_CAP_MS` (overview build-up spec, CLS 0.29 from the strip).
  const [waited, setWaited] = useState(false);
  // the cap itself has run out (`waited` is also set once the blocks are ready)
  const [capped, setCapped] = useState(false);
  // the lines' input is all read (else, with a reserve, the reserve stands in their place)
  const linesData = attention !== undefined && agendaItems !== undefined && planDay !== undefined;
  const linesHeld = linesOn && !linesData && linesReserve !== undefined;
  // A first start in the phone form (P5 c) has no block defaults, the grid waits unpainted for the blocks. Released at
  // `BLOCKS_CAP_MS`, it stood without „Jetzt wichtig“: at 4× CPU the strip's data came 0.5–4.8 s after that cap and
  // pushed every card down by 346 px (seed, 412 px, „Kurz“: cold CLS 0.27). There the grid waits for the blocks' data
  // up to `COLD_SWAP_CAP_MS` and is released together with them (cold CLS ≤ 0.03 with the seed, without the strip's
  // entries and with one; the first card ≈ 0.5 s later with the seed). Warm starts and wide windows keep
  // `BLOCKS_CAP_MS`.
  const blocksCapMs = cold && !desktop ? COLD_SWAP_CAP_MS : BLOCKS_CAP_MS;
  // counted from the mount, also when the cap changes on the way (the size memory or the width read later)
  const mountedAt = useRef<number | null>(null);
  useEffect(() => {
    mountedAt.current ??= performance.now();
    const left = blocksCapMs - (performance.now() - mountedAt.current);
    const id = window.setTimeout(
      () => {
        setWaited(true);
        setCapped(true);
      },
      Math.max(0, left),
    );
    return () => window.clearTimeout(id);
  }, [blocksCapMs]);
  const blocksReady =
    layoutRead &&
    states !== undefined &&
    (waited ||
      ((cockpit || (setup !== undefined && hasEntries !== undefined)) &&
        hideValuesRead &&
        setupKnown &&
        // a remembered height stands in for the data; a first start's default does not: the blocks wait for their
        // data under their defaults and swap all together, one correction instead of one per block
        (!stripOn || attention !== undefined || stripNoted !== undefined) &&
        (!agendaOn || agendaItems !== undefined || agendaNoted !== undefined) &&
        (!linesOn || linesData || linesNoted !== undefined)));
  // A block that will show but has no reserve (P5 A; a first start has its default): the grid waits unpainted for the
  // blocks, as before.
  // After the blocks' cap it waits on until the first step shows, as its cards did before (they had a step to wait).
  const holdUnknown =
    (stripOn && stripReserve === undefined && attention === undefined) ||
    (agendaOn && agendaReserve === undefined && agendaItems === undefined) ||
    (linesOn && linesReserve === undefined && !linesData);
  // Once ready, the page does not wait again: switching the cockpit (one instance, other conditions) or a block
  // turned on later must never empty the grid, which would unmount every card.
  if (blocksReady && !waited) setWaited(true);
  // A first start's defaults (wide windows, `coldDefault`): every block keeps its reserve until all blocks that are on
  // have their data, then all swap in one commit, one correction (before: the agenda at the blocks' cap, the strip when
  // its entries came, 6.7 s at 4× CPU). The cards are released by `blocksReady` as before, also by its cap. After
  // `COLD_SWAP_CAP_MS` each block follows its own data again.
  const [coldSwapCapped, setColdSwapCapped] = useState(false);
  const coldSwap = cold && desktop;
  useEffect(() => {
    if (!coldSwap) return;
    const id = window.setTimeout(() => setColdSwapCapped(true), COLD_SWAP_CAP_MS);
    return () => window.clearTimeout(id);
  }, [coldSwap]);
  const blocksData =
    (!stripOn || attention !== undefined) &&
    (!agendaOn || agendaItems !== undefined) &&
    (!linesOn || linesData);
  const swapHeld = coldSwap && !coldSwapCapped && !blocksData;
  // Which of the strip's two forms stands (render below): its reserve, or the strip itself.
  const stripReserved =
    stripOn &&
    layoutRead &&
    (!blocksReady || attention === undefined || linesHeld || swapHeld) &&
    stripReserve !== undefined;
  const stripLive = stripOn && layoutRead && !stripReserved && blocksReady;
  // „Kurz“ in two zones (P5 B): the strip in the aside, one card wide, from the 3-column rows on (CSS). On a first start
  // (nothing noted for this view and width) the aside stands while the strip's entries are still read: they come late
  // (after the blocks' cap at 4× CPU), and the zones appearing then would narrow the lines and the cards. With a note
  // and no strip in it, the strip had nothing to show last time: the main zone takes the full width at once.
  const stripPending =
    memory.sizes === undefined && stripOn && layoutRead && attention === undefined;
  const aside = calm && (stripReserved || (stripLive && stripShows) || stripPending);
  // The cards mount once the module states and the saved layout are read, while the blocks above still read their
  // data: they wait (`data-wait`: their shells paint, their content under still lines; `useGridBuildUp` releases
  // nothing before `blocksReady`), and their own data loads beside the blocks' instead of after them (QA 8, Z1: at 4×
  // the first cards' data came 1.5 s after the blocks).
  // Not before the welcome card's answer: the card above would push the grid holding them down (the blocks' cap ends
  // that wait too).
  const cardsReady =
    blocksReady ||
    // the edit mode holds no card back: it waits for the blocks, as before (amounts stay dots until that is read)
    (!editing &&
      layoutRead &&
      states !== undefined &&
      // which cards are not set up yet (they stand in the row under the grid instead): a card mounted before its
      // answer would stand as a placeholder and then leave the page
      setupKnown &&
      (cockpit || (setup !== undefined && hasEntries !== undefined)));
  const shownAll = !cardsReady
    ? []
    : editing
      ? ordered
      : ordered.filter(
          (e) =>
            !layout.hidden.includes(e.key) &&
            !notSetUp(e.key) &&
            (!calm || expanded || isCalmVisible(e.key, layout, available)),
        );
  const manifestOf = new Map(availableManifests().map((m) => [m.id, m]));
  // "Ausführlich" in sections (QA round 7 H2): row 1 ("Heute", "Noch frei"), then one section per area; the saved order
  // is only shown grouped (the order inside an area stays). The fold state is this device's (areaSections.ts).
  // Opened „Ruhig“: the calm cards stay in front, in place; the rest follows below the button in its areas.
  const sectioned = (!calm && !cockpit) || expanded;
  const [foldStored, setFoldStored] = useState(readSectionState);
  const calmLead = expanded ? shownAll.filter((e) => isCalmVisible(e.key, layout, available)) : [];
  const calmLeadKeys = new Set(calmLead.map((e) => e.key));
  const grouped = sectioned
    ? (() => {
        const g = groupByArea(
          expanded ? shownAll.filter((e) => !calmLeadKeys.has(e.key)) : shownAll,
          (e) => manifestOf.get(e.moduleId)?.area,
        );
        return { front: [...calmLead, ...g.front], sections: g.sections };
      })()
    : undefined;
  const sectionOpen = grouped
    ? openSections(
        grouped.sections.map((x) => x.id),
        foldStored,
        !desktop,
      )
    : {};
  // the edit mode shows every card (dragging needs them all)
  const isOpen = (id: SectionId) => editing || sectionOpen[id] !== false;
  const shown = grouped
    ? [...grouped.front, ...grouped.sections.flatMap((x) => (isOpen(x.id) ? x.entries : []))]
    : shownAll;
  const toggleSection = (id: SectionId) =>
    setFoldStored((m) => {
      const next = { ...m, [id]: !isOpen(id) };
      writeSectionState(next);
      return next;
    });
  const groupOf = (key: string): string =>
    FRONT_WIDGETS.includes(key)
      ? 'front'
      : (manifestOf.get(ordered.find((e) => e.key === key)?.moduleId ?? '')?.area ?? 'other');
  const setupItems: SetupRowItem[] =
    blocksReady && (!calm || expanded) && !editing && !cockpit
      ? ordered.flatMap((e) => {
          const step = layout.hidden.includes(e.key) ? null : setupStates[e.key];
          const m = manifestOf.get(e.moduleId);
          return step && m && !(step.stepId && lineSteps.includes(step.stepId))
            ? [{ key: e.key, title: e.title, hue: m.identity.hue, icon: m.icon, step }]
            : [];
        })
      : [];
  // the cards „Mehr anzeigen“ holds back (closed „Ruhig“ shows no row, so every one of them counts)
  const calmCardCount = ordered.filter(
    (e) => !layout.hidden.includes(e.key) && isCalmVisible(e.key, layout, available),
  ).length;
  const folded = calm && blocksReady ? ordered.length - hiddenByUser.length - calmCardCount : 0;
  // One answer to "which block lists what", read by the strip and by the "Heute" card (never while editing:
  // the edit mode shows the cards only).
  const cardShown = cardLists && shown.some((e) => e.key === TODAY_KEY);
  // The lines' input, and which of them stand now (the covers below): the lines keep their own clock for the rest.
  const linesInput =
    linesOn && blocksReady && !linesHeld
      ? {
          items: agendaItems ?? [],
          attention: attention ?? [],
          day,
          agenda: agendaOn,
          timeToNext: focus.timeToNext,
          nowTodo: nowTodoOf(
            cardShown && focus.nextOne,
            planDay,
            // the card lists no routines: at size s, or with the routines' own card hidden (its off switch there)
            layout.hidden.includes(ROUTINES_CARD) ||
              shown.some((e) => e.key === TODAY_KEY && effectiveSize(e, e.key, layout) === 's'),
          ),
        }
      : undefined;
  const linesNow = linesInput ? buildHeadLines({ ...linesInput, nowHhmm: clockOf(now()) }) : {};
  const linesToday = !!linesNow.today;
  const linesDue = !!linesNow.due;
  const linesShown = !!(linesNow.today || linesNow.due || linesNow.tomorrow);
  // the lines had nothing to say once all was read: the next start waits for them again instead of reserving space
  const linesNone = !!linesInput && linesData && !linesShown;
  useEffect(() => {
    if (linesNone) forgetLines();
  }, [linesNone, forgetLines]);
  // the lines turned off: their note is forgotten, or every later start would paint its reserve until the layout is read
  const linesOffNoted = calm && layoutRead && !layout.dayLines && linesNoted !== undefined;
  useEffect(() => {
    if (linesOffNoted) forgetLines();
  }, [linesOffNoted, forgetLines]);
  const covers = useMemo(
    () => activeCovers(layout, view, cardShown, { today: linesToday, due: linesDue }),
    [layout, view, cardShown, linesToday, linesDue],
  );
  const blocks = editing ? undefined : covers;
  // No duplicate between head and widgets: the short weather line stands in the head only while no weather
  // card is on the page ("Ausführlich": the widget; "Ruhig": the head, unless the card is pinned).
  const calmView = homeView === 'calm' && !cockpit;
  const weatherCard = ordered.some(
    (e) =>
      e.moduleId === 'weather' &&
      !layout.hidden.includes(e.key) &&
      (!calmView || expanded || isCalmVisible(e.key, layout, available)),
  );
  // Build-up in grid order (decision "Overview builds up in grid order"): first as many cards as the grid has
  // columns, once "Jetzt wichtig" and the agenda stand; when those show, all others mount and show together once
  // they have their content (`masonry.ts`). A card is placed by the cards before it only, so nothing shown moves.
  // Mounting only the first ones first gives them the main thread (mounted beside the rest they came a second later).
  const [firstStep, setFirstStep] = useState(0);
  // pictures wait until the page stands (A11Y §4): the strip, the agenda and the cards get the main thread first
  useHoldPictures(!built);
  // The edit mode shows every card at once; afterwards the page does not build up again.
  if (editing && !stepsDone) {
    setBuilt(true);
    setStepsDone(true);
  }
  // A second step only pays when it holds more than one more row: with few cards ("Ruhig", one column) waiting for
  // the first ones before mounting the rest only adds a round trip.
  const staged = !built && shown.length > 2 * firstStep;
  const mounted = stagedCards(shown, firstStep, built);
  // Built up step by step except while editing (the edit mode shows every card at once). Packed outside the edit mode
  // (`usePackedGrid`), plain CSS flow in the saved order while editing, so reordering picks targets where the cards are.
  const buildRef = useGridBuildUp<HTMLDivElement>(
    mounted.map((e) => e.key).join('|'),
    !editing,
    // with the morning lines the cards' content depends on them (`covers`): released once they are read (or the cap)
    blocksReady && (!linesOn || linesData || capped) && (!staged || firstStep > 0),
    // The rest of the cards mount in a transition (QA 8, Z1): in one go it was a long task (0.5 s at 4× CPU) right
    // after the first cards showed, the page frozen meanwhile; in slices the shown cards stay live and paint at once.
    // Those cards (placeholders until then) wait until they have their content and show together (the second step),
    // so the first step's paint before them moves nothing.
    () => {
      if (!built && staged) startTransition(() => setBuilt(true));
      else {
        setBuilt(true);
        setStepsDone(true);
      }
    },
    !stepsDone,
  );
  // The column count is read once the saved layout is applied (the cockpit's dense grid has one column more); the
  // grid stands, empty, before the first card.
  // the grid element, for the page container's width (the cards' "wide place", pictures round 2)
  const [gridEl, setGridEl] = useState<HTMLDivElement | null>(null);
  // `<Activity>` detaches refs when the shell hides the overview (`layout/KeptOverview.tsx`), while the grid stays in
  // the document and comes back as the same element: letting it go then would render the hidden overview once more on
  // the way into a module and once more on the way back. Only a grid that is really gone (an empty state) is let go.
  const lastGrid = useRef<HTMLDivElement | null>(null);
  const gridRef = useCallback(
    (el: HTMLDivElement | null) => {
      if (!el) {
        const was = lastGrid.current;
        // after the commit: a removed grid is out of the document by then
        queueMicrotask(() => {
          if (!was || was.isConnected || lastGrid.current !== was) return;
          lastGrid.current = null;
          buildRef(null);
          setGridEl(null);
        });
        return;
      }
      lastGrid.current = el;
      buildRef(el);
      setGridEl(el);
      if (layoutRead) setFirstStep((n) => n || gridColumns(el));
    },
    [buildRef, layoutRead],
  );
  // Each card's "wide place" (0-common "Measures"), known before the first paint and kept current: the page
  // container's width, the viewport and the card's size – one flag for the wrapper, `pictureKinds`, the CSS and the widget.
  // An empty, zero-high element as wide as the grid: its width alone (`usePackedGrid`, `usePageWide`), so a window or
  // sidebar change packs before the paint and the grid's own height never feeds back.
  const [probeEl, setProbeEl] = useState<HTMLDivElement | null>(null);
  const pageWide = usePageWide(probeEl ?? gridEl);
  // „Der Tag im Kopf“: the lines, or their reserve while they are read (the note already before the layout is read)
  const linesStand = layoutRead ? linesReserve : linesNoted;
  // (a first start's default also while the other blocks' data is read, `swapHeld`; the card already leaves out what
  // the lines name)
  const linesEl =
    linesInput && linesShown && !swapHeld ? (
      <HeadLines input={linesInput} onHeight={noteLines} />
    ) : (!linesInput || swapHeld) && linesStand !== undefined ? (
      <HeadLinesReserve height={linesStand} />
    ) : null;
  // the lines stand outside the head, in „Kurz“'s zone wrapper
  const linesInZone = !linesInHead && linesEl !== null;
  // The main grid beside the aside: the strip's aside (from the 3-column rows on and in the band), and in the band also
  // the lines' (`calmBand.ts`: there the aside holds them and stands while they stand).
  const zoned = aside || (calmBand && linesInZone);
  // The place of the main grid's cards and the lines (`CardPlace`): beside the aside only where the zones stand (the
  // `zoned` class alone changes nothing below the band). From this commit on, before the packer measures in it.
  const mainPlace = mainCardPlace(zoned, calmFrame);
  useLayoutEffect(() => {
    placeRef.current = mainPlace;
  }, [mainPlace]);
  // Skyline packing on two columns and more (`masonry.ts`, `pack.ts`): no holes beside a taller card; the edit mode
  // drags on the plain CSS grid. The last band is widened only once every card is mounted.
  const gridClass = [
    styles.grid,
    editing ? styles.editing : '',
    cockpit ? styles.cockpit : '',
    grouped ? styles.sectioned : '',
    cockpit && layout.dense ? styles.dense : '',
    calm && (expanded ? calmLead.length : shown.length) === 1 ? styles.single : '',
    // the main zone beside the aside: one column less from the 3-column rows on (its own class keys the packer's cache
    // apart)
    zoned ? styles.zoned : '',
  ].join(' ');
  // The frame's rows of layout steps (`Home.module.css`): the dense cockpit's or the standard ones (also „Kurz“, whose
  // class adds its zones).
  const frameClass = [
    styles.frame,
    calm
      ? styles.calm
      : cockpit && layout.dense
        ? styles.stepsDense
        : cockpit
          ? styles.stepsCockpit
          : styles.steps,
  ].join(' ');
  // the class is the grid's shape (the cockpit's columns, sections): a change re-packs before the paint. Every card
  // stands from the start (a placeholder until it mounts), so the last band is packed as it will stay.
  usePackedGrid(gridEl, !editing, true, probeEl, gridClass, noteMainCard);
  // the overview's one polite status: said only when cards still wait 1 s after the grid mounted (`loadStatus.ts`)
  const loadPhase = useLoadStatus(gridEl);
  // The opened rest of „Kurz“ (P5 B): a grid of its own under both zones, the full frame wide, packed like the first
  // (its own probe: it is wider than the main zone beside the strip).
  const [restEl, setRestEl] = useState<HTMLDivElement | null>(null);
  const [restProbeEl, setRestProbeEl] = useState<HTMLDivElement | null>(null);
  const restClass = [styles.grid, styles.sectioned, styles.restGrid].join(' ');
  usePackedGrid(restEl, expanded, true, restProbeEl, restClass, noteRestCard);
  const wideOf = (e: Entry) => isWidePlace(effectiveSize(e, e.key, layout), pageWide, desktop);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // Long press on the handle on touch screens, so scrolling the page never moves a widget.
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // A change of view starts at the top of the page (QA 8 D1): the other view is another page.
  function changeView(view: (typeof HOME_VIEWS)[number]) {
    setHomeView(view);
    document.getElementById('main')?.scrollTo({ top: 0 });
    window.scrollTo({ top: 0 });
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    // a card moves inside its section only ("Ziehen innerhalb eines Bereichs")
    if (grouped && groupOf(String(active.id)) !== groupOf(String(over.id))) return;
    const keys = moveKey(
      ordered.map((e) => e.key),
      String(active.id),
      String(over.id),
    );
    void updateLayout({ order: mergeOrder(keys, layout) }, scope);
  }

  const title = (id: string | number) => ordered.find((e) => e.key === id)?.title ?? String(id);
  const position = (id: string | number, overId?: string | number) =>
    ordered.findIndex((e) => e.key === (overId ?? id)) + 1;
  const announcements: Announcements = {
    onDragStart: ({ active }) => t.homeEdit.picked(title(active.id)),
    onDragOver: ({ active, over }) =>
      over ? t.homeEdit.moved(title(active.id), position(active.id, over.id)) : undefined,
    onDragEnd: ({ active, over }) =>
      over ? t.homeEdit.dropped(title(active.id), position(active.id, over.id)) : undefined,
    onDragCancel: () => t.homeEdit.cancelled,
  };

  // Living scenes (CONCEPT-HOME §2, §4): the day's tone behind the cards, and which card shows a scene, its sign or
  // neither – in reading order, over the cards on the page (a card being dragged keeps its kind until it is dropped).
  const pictures = usePictures();
  const picturesOff = useUiStore((s) => s.picturesOffList);
  const sceneEnv = useSceneEnv();
  const sky = useSharedSky();
  // the home view "Ruhig" never takes the tone, also not while its cards are being edited
  const skyTone = !calmView && pictures !== 'tidy' && !sceneEnv.calm ? skyToneOf(sky) : undefined;
  // a few cards and a short loop: computed on each render, like `shown` itself
  const kinds = pictureKinds(
    shown
      .filter((e) => !layout.hidden.includes(e.key))
      .map((e) => ({ ...e, widePlace: wideOf(e) })),
    {
      view: cockpit ? 'cockpit' : calmView ? 'calm' : 'all',
      pictures,
      off: picturesOff,
    },
  );

  const mountedKeys = new Set(mounted.map((e) => e.key));
  // A card of the next step stands as a placeholder of its shell (same key, same place) until it mounts (P5 A).
  // its reserve: the height noted for the place it stands in (`cardReserve`)
  const renderCardAt = (place: CardPlace) => (e: Entry) =>
    mountedKeys.has(e.key) ? (
      <SortableWidget
        key={e.key}
        reserve={cardReserve(memory.sizes, e.key, place)}
        entry={e}
        editing={editing}
        size={effectiveSize(e, e.key, layout)}
        hidden={layout.hidden.includes(e.key)}
        kind={kinds[e.key] ?? 'none'}
        widePlace={wideOf(e)}
        pinned={layout.pinned.includes(e.key)}
        onTogglePinned={() => void updateLayout(togglePinned(layout, e.key), scope)}
        onToggleHidden={() => void updateLayout({ hidden: toggleHidden(layout, e.key) }, scope)}
        onSize={(size) =>
          void updateLayout({ sizes: withSize(layout, e.key, size, e.defaultSize) }, scope)
        }
      />
    ) : (
      <CardPlaceholder
        key={e.key}
        entry={e}
        size={effectiveSize(e, e.key, layout)}
        reserve={cardReserve(memory.sizes, e.key, place)}
      />
    );
  const renderCard = renderCardAt(mainPlace);
  const renderRestCard = renderCardAt('rest');

  // The setup line stands under the card „Heute“ (row 1), not above the day; the row of „Mehr anzeigen“ stays
  // right under the calm cards. Both are full-width rows of the grid, so they keep their place when the rest opens.
  const frontKeys = grouped ? grouped.front : [];
  const leadCards = expanded ? frontKeys.filter((e) => calmLeadKeys.has(e.key)) : frontKeys;
  const restFront = expanded ? frontKeys.filter((e) => !calmLeadKeys.has(e.key)) : [];
  // Both stand from the start: the cards after them are there as placeholders, so nothing pushes them down later.
  const setupLine = !cockpit && blocksReady ? <ChecklistCard key="setup-line" /> : null;
  const moreRow =
    calm && folded > 0 ? (
      <div key="more-row" className={styles.moreRow} data-testid="home-calm-more">
        <Button
          variant="secondary"
          aria-expanded={more}
          onClick={() => setMore((m) => !m)}
          data-testid="home-calm-toggle"
        >
          {more ? t.homeEdit.showLess : t.homeEdit.showMore(folded)}
        </Button>
        {/* Ü13 (QA round 7): a button, not a bare line of text */}
        <Button variant="secondary" onClick={() => setEditing(true)} data-testid="home-calm-add">
          <Icon name="plus" size={18} />
          {t.homeEdit.pinStart}
        </Button>
      </div>
    ) : null;

  const renderSections = (
    sections: NonNullable<typeof grouped>['sections'],
    render: (e: Entry) => ReactNode = renderCard,
  ) =>
    sections.flatMap((x) => {
      const cards = x.entries;
      const open = isOpen(x.id);
      return [
        // no colon: never equal to a widget key (`module:widget`)
        <AreaHead
          key={`area-head-${x.id}`}
          id={x.id}
          titles={x.entries.map((e) => e.title)}
          open={open}
          locked={editing}
          onToggle={() => toggleSection(x.id)}
        />,
        ...(open ? cards.map(render) : []),
      ];
    });

  const editTools =
    entries.length > 0 && editing ? (
      <>
        <Button variant="secondary" onClick={() => setSheetOpen(true)}>
          <Icon name="eye" size={18} />
          {t.homeEdit.widgets}
        </Button>
        <Button variant="secondary" onClick={() => setResetOpen(true)}>
          {t.homeEdit.reset}
        </Button>
      </>
    ) : null;

  return (
    <Frame className={frameClass} view={view} tone={skyTone}>
      {cockpit ? (
        editing ? (
          <div className={styles.cockpitTools} data-testid="cockpit-edit-tools">
            {editTools}
            <Button ref={editToggleRef} variant="primary" onClick={() => setEditing(false)}>
              <Icon name="check" size={18} />
              {t.homeEdit.done}
            </Button>
          </div>
        ) : (
          // the overview's head as the cockpit's strip: the panorama under "Verspielt", else the plain line; it is the
          // cockpit's weather, so its line stays also beside a weather card the person keeps on the cockpit
          <OverviewHead
            cockpit
            weather={layoutRead && !!states?.weather}
            panorama={pictures === 'playful'}
            tools={
              // Ü7 (QA round 7): the way back stands on the page, not only in the toast and the hidden bar
              <Button variant="secondary" onClick={exitCockpit} data-testid="cockpit-leave">
                <Icon name="minimize" size={18} />
                {tx.exit}
              </Button>
            }
          />
        )
      ) : (
        <OverviewHead
          weather={layoutRead && !!states?.weather && !weatherCard}
          panorama={!calmView && !editing && pictures === 'playful'}
          compactTools={!editing}
          lines={linesInHead ? linesEl : null}
          tools={
            entries.length > 0 ? (
              <>
                {editTools}
                {editing ? null : (
                  // Ü8 (QA round 7): set apart from the view switch beside it (a gap and a rule), so it never reads as
                  // its third value – it leaves the page, the switch changes what the page shows
                  <span className={styles.cockpitTool} data-cockpit-tool="">
                    <Button
                      variant="ghost"
                      onClick={() => enterCockpit((to) => void navigate(to), pathname)}
                      data-testid="cockpit-enter"
                    >
                      <Icon name="maximize" size={18} />
                      {/* Phone: the button shows its icon only; the word stays its name (global.css). */}
                      <span className="sr-only-phone">{tx.enter}</span>
                    </Button>
                  </span>
                )}
                {editing ? null : (
                  <Segmented
                    label={t.settings.homeView}
                    value={homeView}
                    options={HOME_VIEWS.map((v) => ({
                      value: v,
                      label: t.settings.homeViewOptions[v],
                    }))}
                    onChange={changeView}
                    touch
                  />
                )}
                {editing ? (
                  <Button ref={editToggleRef} variant="primary" onClick={() => setEditing(false)}>
                    <Icon name="check" size={18} />
                    {t.homeEdit.done}
                  </Button>
                ) : (
                  <IconButton
                    ref={editToggleRef}
                    label={t.homeEdit.customize}
                    onClick={() => setEditing(true)}
                  >
                    <Icon name="edit" size={18} />
                  </IconButton>
                )}
              </>
            ) : null
          }
        />
      )}

      {/* Tools pinned at the tool (`PinnedTools.tsx`): nothing pinned, nothing shown. */}
      {cockpit || editing ? null : <PinnedTools />}
      {cockpit ? null : (
        <>
          {/* the answers the blocks wait for too: the card stands in the frame the blocks and cards come in, or before */}
          <WelcomeOffer state={setup} hasEntries={hasEntries} />
          {!editing ? <ResumeCard /> : null}
        </>
      )}
      {cockpit && !editing && layout.stats ? <CockpitStats /> : null}
      {/* „Kurz“ (P5 B): lines, strip and cards in one wrapper, the main zone and the aside from the 3-column rows on
          (`Home.module.css`); in the other views it has no box. */}
      <div
        ref={calm ? setCalmZoneEl : undefined}
        className={
          calm
            ? [styles.calmZone, aside ? styles.split : '', linesInZone ? styles.lined : ''].join(
                ' ',
              )
            : styles.zone
        }
      >
        {!linesInHead && linesEl ? <div className={styles.linesZone}>{linesEl}</div> : null}
        {/* A known reserve stands as soon as the layout is read, before the page's other answers are in (P5 A). */}
        {stripReserved || stripLive ? (
          // the lines decide what the strip leaves out: held with them
          <div className={calm ? styles.aside : styles.zone}>
            {stripReserved && stripReserve !== undefined ? (
              <AttentionReserve height={stripReserve} />
            ) : (
              <AttentionStrip
                covers={covers}
                items={attention}
                onHeight={noteStrip}
                onShown={setStripShows}
              />
            )}
          </div>
        ) : null}
        {agendaOn && layoutRead ? (
          (!blocksReady || agendaItems === undefined || swapHeld) && agendaReserve !== undefined ? (
            <AgendaReserve height={agendaReserve} />
          ) : blocksReady ? (
            <AgendaBlock items={agendaItems} onHeight={noteAgenda} />
          ) : null
        ) : null}

        {states && availableManifests().every((m) => !states[m.id]) ? (
          // Empty states of the overview: the motif, one sentence and one verb (the next step).
          <>
            {cockpit ? null : <ChecklistCard />}
            <EmptyState title={t.home.emptyTitle} testId="home-empty">
              <p>{t.home.emptyText}</p>
              <Button variant="primary" onClick={() => void navigate('/library')}>
                {t.home.toLibrary}
              </Button>
            </EmptyState>
          </>
        ) : states && entries.length === 0 ? (
          <>
            {cockpit ? null : <ChecklistCard />}
            <EmptyState title={t.home.noWidgets} testId="home-no-cards">
              <Button variant="primary" onClick={() => void navigate('/library')}>
                {t.home.toLibrary}
              </Button>
            </EmptyState>
          </>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={overviewCollision}
            onDragEnd={onDragEnd}
            accessibility={{
              announcements,
              screenReaderInstructions: { draggable: t.homeEdit.instructions },
            }}
          >
            {editing ? <p className={styles.hint}>{t.homeEdit.pinNote}</p> : null}
            <div ref={setProbeEl} className={styles.widthProbe} aria-hidden="true" />
            <OverviewBlocksContext.Provider value={blocks}>
              <HiddenWidgetsContext.Provider value={layout.hidden}>
                <SortableContext items={shown.map((e) => e.key)} strategy={rectSortingStrategy}>
                  <div
                    ref={gridRef}
                    className={gridClass}
                    data-testid={cockpit ? 'cockpit-grid' : 'home-grid'}
                    // The blocks above do not stand yet: `useGridBuildUp` releases nothing. With every block's height
                    // known (reserved above) the cards paint; with one unknown (a first start, a new width) the grid
                    // waits unpainted for it as before (`unknown`), else the block would push every card down.
                    data-hold={holdUnknown && !built ? 'unknown' : blocksReady ? undefined : ''}
                  >
                    {/* One flat list of keyed children in both shapes (headings are siblings of the cards, no wrapper per
                      section): a card keeps its instance when the sections come or go (cockpit, "Ruhig"). */}
                    {grouped
                      ? [
                          ...leadCards.map(renderCard),
                          setupLine,
                          moreRow,
                          // opened „Kurz“: the rest stands in its own grid below (P5 B)
                          ...(expanded
                            ? []
                            : [...restFront.map(renderCard), ...renderSections(grouped.sections)]),
                        ]
                      : [...shown.map(renderCard), setupLine, moreRow]}
                  </div>
                  {expanded && grouped ? (
                    <>
                      <div ref={setRestProbeEl} className={styles.restProbe} aria-hidden="true" />
                      <div ref={setRestEl} className={restClass} data-testid="home-grid-rest">
                        {[
                          ...restFront.map(renderRestCard),
                          ...renderSections(grouped.sections, renderRestCard),
                        ]}
                      </div>
                    </>
                  ) : null}
                </SortableContext>
              </HiddenWidgetsContext.Provider>
            </OverviewBlocksContext.Provider>
          </DndContext>
        )}

        {setupItems.length > 0 && !staged ? (
          <div className={styles.after}>
            <SetupRow items={setupItems} />
          </div>
        ) : null}
      </div>
      {probed.map((e) => (
        <SetupProbe key={e.key} widgetKey={e.key} load={e.setup!} onState={onSetupState} />
      ))}
      {/* WCAG 4.1.3: whether the cards still load, said once (an empty region on a fast start); out of the frame's rows */}
      <p className="sr-only" role="status" data-testid="home-load-status">
        {loadPhase === 'loading'
          ? t.home.cardsLoading
          : loadPhase === 'loaded'
            ? t.home.cardsLoaded
            : null}
      </p>

      <Dialog open={sheetOpen} onClose={() => setSheetOpen(false)} title={t.homeEdit.widgetsTitle}>
        <p className={styles.hint}>{t.homeEdit.widgetsNote}</p>
        {ordered.length === 0 ? <p>{t.homeEdit.widgetsNone}</p> : null}
        <ul className={patternStyles.plainList}>
          {cockpit ? (
            <>
              <li>
                <Switch
                  tone="neutral"
                  label={tx.dense}
                  hint={tx.denseHint}
                  checked={!!layout.dense}
                  onChange={(dense) => void updateLayout({ dense }, scope)}
                />
              </li>
              <li>
                <Switch
                  tone="neutral"
                  label={tx.stats}
                  hint={tx.statsHint}
                  checked={!!layout.stats}
                  onChange={(stats) => void updateLayout({ stats }, scope)}
                />
              </li>
            </>
          ) : null}
          <li>
            <Switch
              tone="neutral"
              label={t.home.agenda.title}
              checked={!layout.hidden.includes(AGENDA_KEY)}
              onChange={() =>
                void updateLayout({ hidden: toggleHidden(layout, AGENDA_KEY) }, scope)
              }
            />
          </li>
          {cockpit ? null : (
            <li>
              <Switch
                tone="neutral"
                label={t.homeEdit.dayLines}
                hint={t.homeEdit.dayLinesHint}
                checked={layout.dayLines}
                onChange={(dayLines) => void updateLayout({ dayLines }, scope)}
              />
            </li>
          )}
          {cockpit ? null : (
            <li>
              <Switch
                tone="neutral"
                label={t.homeEdit.agendaCalm}
                hint={t.homeEdit.agendaCalmHint}
                checked={layout.pinned.includes(AGENDA_KEY)}
                disabled={layout.hidden.includes(AGENDA_KEY)}
                onChange={() => void updateLayout(togglePinned(layout, AGENDA_KEY), scope)}
              />
            </li>
          )}
          <li>
            <Switch
              tone="neutral"
              label={t.attention.title}
              hint={t.attention.hint}
              checked={!layout.hidden.includes(ATTENTION_KEY)}
              onChange={() =>
                void updateLayout({ hidden: toggleHidden(layout, ATTENTION_KEY) }, scope)
              }
            />
          </li>
          {ordered.map((e) => (
            <li key={e.key}>
              <Switch
                tone="neutral"
                label={e.title}
                hint={[
                  allManifests.find((m) => m.id === e.moduleId)?.name,
                  e.effectiveMaturity === 'preview' ? t.settings.maturity.badge : undefined,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                checked={!layout.hidden.includes(e.key)}
                onChange={() => void updateLayout({ hidden: toggleHidden(layout, e.key) }, scope)}
              />
            </li>
          ))}
        </ul>
      </Dialog>

      <Dialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title={t.homeEdit.resetTitle}
        footer={
          <>
            <Button variant="secondary" onClick={() => setResetOpen(false)}>
              {t.homeEdit.cancel}
            </Button>
            <Button
              onClick={() => {
                void resetLayout(scope);
                setResetOpen(false);
              }}
            >
              {t.homeEdit.resetConfirm}
            </Button>
          </>
        }
      >
        <p>{t.homeEdit.resetText}</p>
      </Dialog>
    </Frame>
  );
}

const HIDDEN = { display: 'none' } as const;

/**
 * The overview's outer element. Its sky tone (`Pictures.css` tones `#main` by it) only while the overview is shown:
 * hidden behind a module (`layout/KeptOverview.tsx`) it must not tone the module's page. A component of its own, so
 * that hiding renders this one element and not the overview.
 */
function Frame({
  className,
  view,
  tone,
  children,
}: {
  className: string;
  view: string;
  tone: string | undefined;
  children: ReactNode;
}) {
  const shown = useContext(OverviewShownContext);
  // The content area takes the tone through an attribute (home/Pictures.css), set while the overview is shown.
  usePageMark('data-page-tone', shown ? tone : undefined);
  return (
    <div
      className={className}
      data-view={view}
      data-sky-tone={shown ? tone : undefined}
      // Out of the layout in the first of the two commits that hide the overview, before any layout effect of that
      // commit measures the page (the top bar reads the scroll offset): else the overview is laid out once more beside
      // the module's page.
      style={shown ? undefined : HIDDEN}
    >
      {children}
    </div>
  );
}

/** The heading of an area section: a tinted bar with the count and the fold button; folded it adds one line. */
function AreaHead({
  id,
  titles,
  open,
  locked,
  onToggle,
}: {
  id: SectionId;
  titles: string[];
  open: boolean;
  locked: boolean;
  onToggle: () => void;
}) {
  const label = id === 'other' ? t.homeEdit.areaOther : t.nav.areas[id];
  const inner = (
    <>
      {locked ? null : <Icon name={open ? 'chevronDown' : 'chevronRight'} size={18} />}
      <span className={styles.areaName}>{label}</span>
      <span className={styles.areaCount}>
        {titles.length}
        <span className="sr-only"> {t.homeEdit.areaCardsUnit(titles.length)}</span>
      </span>
      {open ? null : <span className={styles.areaSummary}>{titles.slice(0, 2).join(' · ')}</span>}
    </>
  );
  return (
    <div className={styles.areaHead} data-testid={`home-area-${id}`} data-open={open}>
      <h2 className={styles.areaTitle}>
        {locked ? (
          <span className={styles.areaToggle}>{inner}</span>
        ) : (
          <button
            type="button"
            className={styles.areaToggle}
            aria-expanded={open}
            onClick={onToggle}
          >
            {inner}
          </button>
        )}
      </h2>
    </div>
  );
}

/**
 * A card's calm body while its content is not shown yet (P5 A): a few still lines at its top; the card's reserve
 * (`Home.module.css`) keeps its height. Not the shared `Skeleton`: the build-up reads that one as "still loading"
 * (`masonry.ts`), and these lines stand over content that may be there already. Decoration only.
 */
function WaitBody() {
  return (
    <div className={styles.waitBody} aria-hidden="true">
      <span className={styles.waitLine} data-w="1" />
      <span className={styles.waitLine} data-w="2" />
      <span className={styles.waitLine} data-w="3" />
    </div>
  );
}

/**
 * A card of the next step, not mounted yet (P5 A): the same wrapper (classes, size, data attributes: the same place in
 * the grid) with its shell – chip and title from the manifest – and still lines, at its reserve (`Home.module.css`).
 * Never the widget's code; out of the tab order (`inert`). Memoised: the overview renders often while it builds up,
 * a placeholder only when its card changes. Its card mounts in its place (same key).
 */
const CardPlaceholder = memo(function CardPlaceholder({
  entry,
  size,
  reserve,
}: {
  entry: Entry;
  size: WidgetSize;
  reserve: number | undefined;
}) {
  const manifest = availableManifests().find((m) => m.id === entry.moduleId);
  return (
    <div
      className={[styles.widget, SIZE_CLASS[size]].join(' ')}
      style={reserve === undefined ? undefined : ({ '--reserve': `${reserve}px` } as CSSProperties)}
      data-placeholder=""
      inert
      data-testid={`widget-${entry.key}`}
      data-hue={manifest?.identity.hue}
      data-area={manifest?.area}
      data-size={size}
    >
      <Card>
        <div className={styles.head}>
          {manifest ? (
            <span className={styles.chip} aria-hidden="true">
              <Icon name={manifest.icon} size={16} />
            </span>
          ) : null}
          <h2 className={styles.title}>{entry.title}</h2>
        </div>
        <WaitBody />
      </Card>
    </div>
  );
});

function WidgetFallback() {
  return (
    // Not a live region: one per card would speak once per card.
    <div aria-busy="true" className={styles.fallback}>
      <span className="sr-only">{t.ui.loading}</span>
      {/* one shared skeleton (the build-up reads it as "still loading", `masonry.ts`); every line stands still on the
          overview (`Home.module.css`: a moving skeleton is a compositor layer of its own) */}
      <Skeleton width="60%" height="1.25rem" />
      <span className={styles.waitLine} data-w="2" aria-hidden="true" />
      <span className={styles.waitLine} data-w="3" aria-hidden="true" />
    </div>
  );
}

interface WidgetProps {
  entry: Entry;
  /** The height this card stood at last time (`sizeMemory.ts`): held while it has no content (`--reserve`). */
  reserve: number | undefined;
  editing: boolean;
  size: WidgetSize;
  hidden: boolean;
  /** Scene, sign or neither (`pictureKinds`): `data-picture` on the wrapper, `PictureKindContext` for the widget. */
  kind: PictureKind;
  /** The card stands in the overview's wide place (`widePlace.ts`): `data-wide-place`, `WidePlaceContext`. */
  widePlace: boolean;
  pinned: boolean;
  onTogglePinned: () => void;
  onToggleHidden: () => void;
  onSize: (size: WidgetSize) => void;
}

function SortableWidget({
  entry,
  reserve,
  editing,
  size,
  hidden,
  kind,
  widePlace,
  pinned,
  onTogglePinned,
  onToggleHidden,
  onSize,
}: WidgetProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: entry.key,
    disabled: !editing,
  });
  const Widget = entry.Component;
  // The widget's shared empty state reports itself (`useReportEmpty`, `@/ui`): a card that shows only its empty state
  // is one slim row outside the edit mode (`data-compact`, `Home.module.css`; the packer puts it in its band's closing
  // rows, `pack.ts`). Set in the report's layout effect, so the card is compact before its paint; it is withdrawn as
  // soon as the widget has content.
  const [empties, setEmpties] = useState(0);
  const reportEmpty = useCallback(() => {
    setEmpties((n) => n + 1);
    return () => setEmpties((n) => n - 1);
  }, []);
  const compact = !editing && empties > 0;
  // The body is one element per entry, size, place and picture: the overview re-renders its cards whenever one of its
  // sources answers (a way back to the hidden overview, `AppShell.tsx`, re-reads them all), and the widgets below only
  // when what they are given changes (docs/perf/FEEL-2026-12.md).
  const body = useMemo(
    () => (
      <WidgetErrorBoundary id={entry.key}>
        <Suspense fallback={<WidgetFallback />}>
          <WidgetSizeContext.Provider value={size}>
            <WidePlaceContext.Provider value={widePlace}>
              <PictureKindContext.Provider value={kind}>
                {/* "Werte ausblenden": one tap shows the amounts of this card only. */}
                <RevealScope>
                  <WidgetEmptyReport.Provider value={reportEmpty}>
                    <Widget />
                  </WidgetEmptyReport.Provider>
                </RevealScope>
              </PictureKindContext.Provider>
            </WidePlaceContext.Provider>
          </WidgetSizeContext.Provider>
        </Suspense>
      </WidgetErrorBoundary>
    ),
    [entry.key, Widget, size, widePlace, kind, reportEmpty],
  );
  const manifest = availableManifests().find((m) => m.id === entry.moduleId);
  const settingsTo = manifest ? moduleSettingsPath(manifest) : undefined;
  return (
    <div
      ref={setNodeRef}
      style={
        {
          transform: CSS.Transform.toString(transform),
          transition,
          '--reserve': reserve === undefined ? undefined : `${reserve}px`,
        } as CSSProperties
      }
      className={[
        styles.widget,
        SIZE_CLASS[size],
        hidden ? styles.hidden : '',
        isDragging ? styles.dragging : '',
      ].join(' ')}
      data-testid={`widget-${entry.key}`}
      data-hue={manifest?.identity.hue}
      data-widget={manifest ? entry.variant : undefined}
      data-area={manifest?.area}
      data-size={size}
      data-picture={kind === 'none' ? undefined : kind}
      data-wide-place={widePlace ? '' : undefined}
      data-picture-wide={entry.picture?.wide}
      data-compact={compact ? '' : undefined}
    >
      <Card>
        <div
          className={[
            styles.head,
            editing ? styles.headEdit : '',
            !editing && settingsTo ? styles.withGear : '',
          ].join(' ')}
        >
          {manifest ? (
            <span className={styles.chip} aria-hidden="true">
              <Icon name={manifest.icon} size={16} />
            </span>
          ) : null}
          <h2 className={styles.title}>
            {entry.to && !editing ? (
              <Link to={entry.to} className={styles.titleLink}>
                {entry.title}
                <Icon name="chevronRight" size={16} />
              </Link>
            ) : (
              entry.title
            )}
          </h2>
          {/* The widget's own head control (WidgetDef.headAction): finance's eye "Werte ausblenden". */}
          {!editing && entry.HeadAction ? (
            <span className={styles.headAction}>
              <Suspense fallback={null}>
                <entry.HeadAction />
              </Suspense>
            </span>
          ) : null}
          {/* N05: the head signature as a small line mark, same place in every widget variant – the widget is
              told apart by form, not only by colour or title. Decoration only. */}
          {headMark(
            kind,
            entry.key,
            manifest && manifest.identity.signature !== 'none' ? (
              <span className={styles.mark} aria-hidden="true" data-testid="signature-mark">
                <SignatureMark id={manifest.identity.signature} size={22} />
              </span>
            ) : null,
          )}
          {!editing && settingsTo ? (
            <span className={styles.gear}>
              <SettingsLink to={settingsTo} label={tComfort.get().gear.module} />
            </span>
          ) : null}
          {editing ? (
            <span className={styles.headTools}>
              {entry.sizes.length > 1 ? (
                <Segmented
                  label={t.homeEdit.size(entry.title)}
                  value={size}
                  options={entry.sizes.map((z) => ({
                    value: z,
                    label: t.homeEdit.sizeOptions[z]!,
                  }))}
                  onChange={onSize}
                />
              ) : null}
              {pinned ? <span className={styles.pinnedTag}>{t.homeEdit.pinned}</span> : null}
              <IconButton
                label={pinned ? t.homeEdit.unpin(entry.title) : t.homeEdit.pin(entry.title)}
                aria-pressed={pinned}
                onClick={onTogglePinned}
              >
                <Icon name="pin" />
              </IconButton>
              <IconButton
                label={hidden ? t.homeEdit.show : t.homeEdit.hide}
                onClick={onToggleHidden}
              >
                <Icon name={hidden ? 'eyeOff' : 'eye'} />
              </IconButton>
              <IconButton
                label={t.homeEdit.handle(entry.title)}
                className={styles.handle}
                ref={setActivatorNodeRef}
                {...attributes}
                {...listeners}
              >
                <Icon name="grip" />
              </IconButton>
            </span>
          ) : null}
        </div>
        {hidden && editing ? (
          <p className={styles.hint}>{t.homeEdit.hidden}</p>
        ) : (
          <>
            {/* While its step waits (`data-wait`, or `data-loading` after the cap) the card shows its shell and these
                lines; its content is laid out (the reserve, the packer) but painted once the step is released, so
                content that comes in parts never moves on screen (`Home.module.css`). */}
            <div className={styles.waitCover}>
              <WaitBody />
            </div>
            {/* `data-card-body`: `inert` while the card waits (`masonry.ts`, `setHeld`) */}
            <div className={styles.body} data-card-body="">
              {body}
            </div>
          </>
        )}
      </Card>
    </div>
  );
}

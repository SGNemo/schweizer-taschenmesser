import { getISOWeek } from 'date-fns';
import { useLiveQuery } from 'dexie-react-hooks';
import { useLocation, useNavigate } from 'react-router';
import {
  type AnimationEvent,
  type FormEvent,
  type MouseEvent,
  type ReactNode,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useSearchParams } from 'react-router';
import { deleteMeta, getMeta, setMeta } from '@/core/db/metaKv';
import { getLang } from '@/core/i18n/lang';
import { singleKeyAllowed } from '@/core/keyboard/typing';
import { dateTimeFormat } from '@/core/i18n/format';
import { motionReduced } from '@/core/shell/topbarCollapse';
import { undoEntry } from '@/core/undo';
import { useModuleStates } from '@/core/modules/activation';
import { knownLists, knownShoppingNames } from '@/quickCapture/targets/lookup';
import { dayName, explainAssignment, explainWait } from '@/core/plan/explain';
import { useAiOn } from '@/core/ai/switch';
import {
  isRestSentence,
  restToTomorrow,
  withoutFixedMoves,
  type Instruction,
  type PlanOp,
} from '@/core/plan/instructions';
import { useNow } from '@/core/focus/useNow';
import { useFocusSettings } from '@/core/settings/focus';
import { addDaysStr, formatDay, isoWeekday } from '@/core/time/dates';
import { now as nowMs, today } from '@/core/time/now';
import { t } from '@/strings';
import { tFocus } from '@/strings.focus';
import {
  Button,
  SelectionBar,
  EmptyState,
  Icon,
  IconButton,
  Segmented,
  GroupedList,
  ItemList,
  PageAction,
  PageHeader,
  Tabs,
  PHONE_QUERY,
  RowMenu,
  type RowMenuItem,
  SplitView,
  useMediaQuery,
  useSplitView,
} from '@/ui';
import { HeroFigure, HeroSlot, SignatureMark } from '@/ui/identity';
import {
  addFromField,
  addStep,
  addKindFromField,
  entryToast,
  type Report,
  type FieldLead,
  allToday,
  applyOps,
  exclude,
  layHere,
  moveTo,
  later,
  doneMany,
  markDone,
  setLocked,
  spreadDay,
  spreadOpen,
  takeOff,
  bringBack,
  setGoal,
  setStartPoint,
  START_KEY,
  type StartPoints,
  planSwitches,
  setAsThing,
  showInPlan,
  reopenDone,
} from '../actions';
import { DoneGroup } from '../components/DoneGroup';
import { beginPlanFocus, planFocusPath, splitUnit } from '../focus';
import { useFocusSession } from '@/core/focus/state';
import { RoundStage } from '../components/RoundStage';
import { isDayBound } from '../days';
import { RoutinesChooser } from '../components/RoutinesChooser';
import { RoutinesGroup } from '../components/RoutinesGroup';
import { StepStage } from '../components/StepStage';
import { useLater } from '../useLater';
import { readKeepSentence } from '../keepSentence';
import type { PlannableEntry } from '@/core/modules/contributions';
import {
  dueByToday,
  type BoardBlocker,
  type BoardDay,
  type BoardRow,
  type OpenRow,
} from '../board';
import { Capture } from '../components/Capture';
import { CaptureDialog, type SheetEntry } from '../components/CaptureDialog';
import { useAbilities, useRowMenu } from '../components/rowMenu';
import { type RowExpand, ThingRow, TodoHintRow, WaitRow } from '../components/ThingRow';
import { compartmentId, RowCompartment, useOpenRow } from '../components/RowCompartment';
import { PlanPageFoot, PlanPanelHost } from '@/core/modules/PlanPanelHost';
import { MeasureShown } from '../components/measureShown';
import { PileContext } from '../components/pileContext';
import { PileOffer } from '../components/PileOffer';
import { hasOpenSteps, STEPS_FRESH, stepsPath } from '../components/steps';
import { appointmentsOf, Context, deadlineText, nextDeadlinesOf } from '../components/Context';
import { BlockRow, DayPage, DayPageLoading } from '../components/DayPage';
import { LeadChip, TopicLeadChip } from '../components/LeadChip';
import { TopicChooser } from '../components/TopicChooser';
import { filterBoard, memberOf, topicBand, useTopicView } from '../components/topicView';
import { setTopic, setTopicFilter, topicsOf, topicThing, type TopicChoice } from '../topic';
import { TOPIC_ID } from '../schema';
import { isLinkable } from '@/core/entitylinks';
import { refKey, type EntityRef } from '@/core/entitylinks/types';
import { AppointmentLinks, useAppointmentLinks } from '../components/appointmentLinks';
import { LateGroup, LateRow } from '../components/LateGroup';
import { PassedTrainings } from '../components/PassedTrainings';
import { tileName, WeekBand } from '../components/WeekBand';
import { WeekGrid } from '../components/WeekGrid';
import { DragGhost } from '../components/DragGhost';
import { useDragMove, type DragRow } from '../components/dragMove';
import { firstDayWithRows, plannerHead } from '../head';
import { DaySetup } from '../components/DaySetup';
import { DaySheet } from '../components/DaySheet';
import { PasteDialog } from '../components/PasteDialog';
import { copyInput } from '../copyPlan';
import { looksLikePlan, planAsText } from '../pastePlan';
import { RowChoice, type RowChoiceState } from '../components/RowChoice';
import { SETUP_DAYS } from '../daySetup';
import { previewDues, eveningLine } from '../rest';
import { openLineText, openTabName } from '../openLine';
import { dayEndLabel, dayEndOf } from '../settings';
import { noDayOf, PlanPreview, type PreviewData } from '../components/PlanPreview';
import { WeekCheck } from '../components/WeekCheck';
import { BOARD_DAYS } from '../calendar';
import { overloadText } from '../overload';
import { readSentence, warmLocalStage, type Said } from '../localStage';
import { fieldKind } from '../fieldKind';
import { instructionItems, opLines, planLines, restIsEmpty } from '../say';
import { PlannerOffError, previewUser, proposeUser } from '../services';
import { useBoard } from '../useBoard';
import { useSettings } from '@/core/settings/settings';
import { DEFAULT_PLANNER_SETTINGS, PLANNER_SCOPE, plannerSettingsSchema } from '../settings';
import {
  bandStart,
  HINT_RANK,
  lastRoom,
  modeOf,
  OVERVIEW_WORDS,
  rememberRoom,
  overviewSearch,
  levelOf,
  popsToDay,
  popsToWeek,
  ROOM_FOLD_KEY,
  ROUTINES_FOLD_KEY,
  ROUTINES_OFFER_KEY,
  roomParts,
  roomSearch,
  weekOf as bandWeekOf,
  type HintCandidate,
  type LevelState,
  type Mode,
} from '../room';
import { DayRoom, HintLine, RoomHint, RoundLine } from '../components/DayRoom';
import {
  leftKeys,
  listedKeys,
  offered,
  readKeys,
  PASS_DISMISSED_KEY,
  PASS_DRAFT_KEY,
  PASS_KNOWN_KEY,
} from '../pass';
import { PassView } from './PassView';
import { CloseSheet } from '../components/CloseSheet';
import { storeClosedDay } from '../closeDay';
import { CLOSE_OFFER_KEY, CLOSED_DAY_KEY, closeOffered, closedToday } from '../close';
import { capacityState, compact } from '../components/capacity';
import { useUiStore } from '@/stores/ui';
import { getPlatform } from '@/core/platform';
import styles from './planner.module.css';
import { tPlanner } from '@/strings.planner';

/** A thing open this many days gets the quiet offer „Vom Tag nehmen“ (CONCEPT §3). */
const TAKE_OFF_AFTER = 14;

/** Days on the board: a rolling week from today (the widget starts there too). */
const SPAN = BOARD_DAYS;

import { THEN_NARROW_KEY, THEN_WIDE_KEY, WEEK_CHECK_KEY } from '../pageKeys';
export { DAY_KEY, THEN_NARROW_KEY, THEN_WIDE_KEY, WEEK_CHECK_KEY } from '../pageKeys';

/** A sentence waiting for „Übernehmen“: its ops and what the engine would do with them. */
interface Pending {
  ops: PlanOp[];
  lead: string;
  data: PreviewData;
  /** Said in the field (its text goes on „Übernehmen“), not chosen in ⋯. */
  fromField: boolean;
  /** The model's reading of this sentence; `rules` = what the rules made of it (stands on „Verwerfen“). */
  local?: { sentence: string; rules: Instruction };
  /** „Rest verteilen“: one calm sentence above the moves and in the toast, never a count of what was left. */
  rest?: boolean;
  /**
   * „Rest verteilen“ of one overbooked day (its things that are not „fest“, nothing before that day), or – `open` –
   * „Verteilen …“ of the tab „Noch offen“ (its things that are not „fest“, today first).
   */
  spread?: { date: string; loose: string[]; fixed: number; open?: true };
}

/** „4 Wochen“ (package 4): the grid's days, four weeks from a Monday. */
const GRID_DAYS = 28;
/** The board always reads four weeks from today (the move dialog's days, a later week's sheet). */
const READ_DAYS = 28;
/** QA 7 P10: the room names a deadline of the next two weeks (a calm line, never a count). */
const DEADLINE_HINT_DAYS = 14;
/** Every deadline in reach, so the room can skip those whose thing lies on the shown day. */
const NEXT_DEADLINES_ALL = 50;

/** How long a moved row keeps taking the focus back while it falls to the page (UI timing only). */
const holdUntil = () => performance.now() + 2000;
const daysBetween = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
const mondayOf = (date: string) => addDaysStr(date, 1 - isoWeekday(date));
/** The ISO week of a date („KW 47“). */
const isoWeekOf = (date: string) => getISOWeek(new Date(`${date}T12:00:00`));

/**
 * The planner page. `?pass=1` is the pass „Einmal durchgehen“ (planner day room 3): a mode of the page that renders
 * neither band nor room (`PassView`); everything else is the board below.
 */
export default function PlannerPage() {
  const [searchParams] = useSearchParams();
  return searchParams.get('pass') === '1' ? <PassView /> : <PlannerBoard />;
}

function PlannerBoard() {
  const [searchParams] = useSearchParams();
  const now = today();
  // The band's week (direction A): Monday to Sunday – this week (its passed days say „offen“), or a later one paged
  // to (`?week=` from the calendar's „Plan“, „Woche“ of the view switch in a room, a calendar chip of a later week).
  // On the weekend the band starts with today (the eve of the coming week: five or six passed days would leave one
  // or two ahead) – Saturday or Sunday to the coming Friday or Saturday.
  const thisWeek = bandStart(now);
  /** The band's week that holds `date`: weeks counted from this week's first day. */
  const weekOf = (date: string) => bandWeekOf(date, now);
  // Planner day room (package 1a): the mode is the URL – `?day=` the room, `?week=` the overview (`room.ts`). Bare
  // `/planner` follows „Planer öffnet mit“, so a redirect waits for the settings; it replaces the history entry and
  // writes nothing.
  const [prefs] = useSettings(PLANNER_SCOPE, plannerSettingsSchema, DEFAULT_PLANNER_SETTINGS);
  const asked = modeOf(searchParams, now, prefs?.openWith, lastRoom(now));
  // Midnight passes while a room is open: it stays on its date (no jump, no write); its head offers the new today.
  const [roomSeen, setRoomSeen] = useState<string | undefined>();
  const dayParam = searchParams.get('day');
  const mode: Mode =
    asked.kind === 'redirect' &&
    dayParam &&
    dayParam === roomSeen &&
    dayParam < now &&
    !OVERVIEW_WORDS.some((w) => searchParams.has(w))
      ? { kind: 'room', date: dayParam }
      : asked;
  if (mode.kind === 'room' && roomSeen !== mode.date) setRoomSeen(mode.date);
  const room = mode.kind === 'room' ? mode.date : undefined;
  const overview = mode.kind === 'overview' ? mode : undefined;
  // The overview's week and form: `?week=` (lined up from the band's start, never before it) and `&span=4`.
  const start = overview?.week ?? (room ? weekOf(room) : thisWeek);
  const grid = overview?.span4 ?? false;
  const viewFrom = room ?? (grid ? mondayOf(start) : start);
  const viewSpan = room ? 1 : grid ? GRID_DAYS : SPAN;
  const viewEnd = addDaysStr(viewFrom, viewSpan - 1);
  const read = useBoard(
    Math.max(READ_DAYS, daysBetween(now, viewEnd) + 1),
    room
      ? room < now
        ? { from: room, span: 1 }
        : undefined
      : viewFrom === now && !grid
        ? undefined
        : { from: viewFrom, span: viewSpan },
    { offer: true },
  );
  // A topic shown (package 11): every view below reads only its members (display only, device state).
  const topics = useTopicView();
  // T11 removed with ✕ for this topic: new things stay out of it until the filter changes.
  const [topicChipOff, setTopicChipOff] = useState<string | undefined>();
  // „Alles sichtbar.“ is said once when a shown topic ends (head, K9 or elsewhere); a new topic replaces it.
  const [topicEnded, setTopicEnded] = useState(false);
  const [shownTopic, setShownTopic] = useState<string | undefined>(topics.filter?.id);
  if (shownTopic !== topics.filter?.id) {
    // The shown topic changed (React's „previous value“ pattern, no effect): ended when one was shown and none is now.
    setShownTopic(topics.filter?.id);
    setTopicEnded(!!shownTopic && !topics.filter);
  }
  const topicChip = topics.filter && topicChipOff !== topics.filter.id ? topics.filter : undefined;
  const fieldTopic = {
    ...(topicChip ? { topic: topicChip } : {}),
    ...(topics.filter ? { filtered: { title: topics.filter.title } } : {}),
  };
  const data = useMemo(
    () => (read && topics.filter && topics.members ? filterBoard(read, topics.members) : read),
    [read, topics.filter, topics.members],
  );
  // Collective rows (package 2): what a pile row draws, from the same reading as the board.
  const pileData = useMemo(
    () =>
      data
        ? {
            piles: data.piles,
            entries: data.entries,
            today: data.today,
            lateKeys: new Set(data.board.lateFolded.map((r) => r.itemKey)),
          }
        : undefined,
    [data],
  );
  // Planner hub R1 (layout `split`): field, week band and the picked day's sheet in the main column; on a wide page
  // the context column (appointments, what waits) lies beside them, below that width it follows the sheet.
  const wide = useSplitView();
  const phone = useMediaQuery(PHONE_QUERY);
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const [text, setText] = useState('');
  // Kinds in the field (package 3): the sure reading of the line, derived – never stored. Off with K5, in English, and
  // for the entry K3 made a plain ToDo.
  const states = useModuleStates();
  const aiOn = useAiOn();
  const [sheetDate, setSheetDate] = useState<string | undefined>();
  // `?check=1` (the lists' „Woche prüfen im Planer“ link, a tap of the user) opens the week sheet.
  const [checking, setChecking] = useState(() => params.get('check') === '1');
  // `?start=1` (the welcome card's „Tage einteilen“, a tap of the user) opens the three-step sheet.
  const [settingUp, setSettingUp] = useState(() => params.get('start') === '1');
  const [menuOpen, setMenuOpen] = useState(false);
  // Phone: the plus of the bottom bar („Ding“) opens the field as a sheet; `?new=1` (quick add, a tap of the
  // user) opens it too.
  const [capturing, setCapturing] = useState(false);
  // What was entered in the open sheet (newest first); it goes with the sheet.
  const [sheetLog, setSheetLog] = useState<SheetEntry[]>([]);
  if (!capturing && sheetLog.length > 0) setSheetLog([]);
  // Read after an entry's run: a sheet closed meanwhile cannot show the line, the toast then does.
  const sheetOpen = useRef(false);
  const sheetEntries = useRef(0);
  useEffect(() => {
    sheetOpen.current = phone && capturing;
  }, [phone, capturing]);
  // Adjusting state during render: `?new=1` opens the sheet on the phone, also when the page is already there
  // (the effect below then takes the parameter away).
  if (phone && params.get('new') === '1' && !capturing) setCapturing(true);
  // QA 7 P33 (HD3): the page's one action – the phone's plus opens the field as a sheet, the desktop's filled
  // „Einplanen“ in the head brings the field at the top of the column into view and into focus.
  const startCapture = () => {
    if (phone) return setCapturing(true);
    const input = addRef.current?.querySelector('input');
    input?.scrollIntoView({ block: 'nearest' });
    input?.focus({ preventScroll: true });
  };
  // The entry was not stored (the planner was switched off meanwhile): the field says so, the text is still there.
  const [addError, setAddError] = useState(false);
  // The overview's day below the band: `&at=` (a tile, a swipe, „Woche“ of the view switch in a room).
  const pickedDay = overview?.at;
  const lookFor = useRef(params.get('run') ? undefined : (params.get('item') ?? undefined));
  // The round in the room (package 1b): the round of `core/focus`, whether its view is open at its row, „Los“ shown at a
  // row, the replace-or-keep choice at a row, and a `run` that waits for its row to be drawn. Page state only.
  const session = useFocusSession();
  /** After the stage goes: the row the focus returns to (never `body`); `done` – its row leaves, the next one takes it. */
  const refocus = useRef<{ itemKey: string; done: boolean } | undefined>(undefined);
  // The room the round was folded in (Esc): another room or the overview, then back, shows it on its row again.
  const [foldedIn, setFoldedIn] = useState<string | undefined>();
  const setRoundOpen = (open: boolean) => setFoldedIn(open ? undefined : room);
  const [foldRoom, setFoldRoom] = useState(room);
  if (foldRoom !== room) {
    setFoldRoom(room);
    setFoldedIn(undefined);
  }
  // Another room or the overview: a pending refocus is dropped.
  useEffect(() => {
    refocus.current = undefined;
  }, [room]);
  const [stepUnit, setStepUnit] = useState<string | undefined>();
  const [askUnit, setAskUnit] = useState<string | undefined>();
  /** The minutes the asked start takes when it replaces the running round („Anfangen · 5 Min“: 5). */
  const [askMinutes, setAskMinutes] = useState<number | undefined>();

  const pendingRun = useRef<
    { unitId: string; step: boolean; fresh: boolean; reopen?: boolean } | undefined
  >(undefined);
  /** „Los“ asked explicitly (the row's „Los“, `STEPS_FRESH`): the step round starts fresh, a reload keeps it. */
  const [stepFresh, setStepFresh] = useState(false);
  // „Los“ open in the room: the address carries `steps=<unit>` while it is shown, so a reload keeps it at its place.
  const openSteps = (unitId: string, fresh: boolean) => {
    setStepFresh(fresh);
    setStepUnit(unitId);
    setParams(
      (cur) => {
        const q = new URLSearchParams(cur);
        q.set('steps', unitId);
        return q;
      },
      { replace: true, state: location.state },
    );
  };
  const dropSteps = () =>
    setParams(
      (cur) => {
        const q = new URLSearchParams(cur);
        q.delete('steps');
        return q;
      },
      { replace: true, state: location.state },
    );
  const lookSince = useRef<number | undefined>(undefined);
  const holdFocus = useRef<{ key: string; until: number } | undefined>(undefined);
  // `?item=` of a row in the folded „Danach“ of the shown day (the phone folds it): open for this visit, his own
  // toggle ends it (package 10b).
  const [revealThen, setRevealThen] = useState(() => params.get('item') ?? undefined);
  // A row of the overview links into its day's room with `&item=` while the page stays: that row is revealed too
  // (adjusting state during render).
  const itemParam = params.get('item');
  if (itemParam && itemParam !== revealThen) setRevealThen(itemParam);
  // „n weitere“ of the room: the date he unfolded it on (device-local; a stale date reads as folded).
  const roomFold = useLiveQuery(async () => (await getMeta<string>(ROOM_FOLD_KEY)) ?? null, []);
  // The routines group (package 2a): the date it was unfolded on, the offer closed, the chooser, the switches.
  const routinesFold = useLiveQuery(
    async () => (await getMeta<string>(ROUTINES_FOLD_KEY)) ?? null,
    [],
  );
  // „Tag abschließen“ (package 5): the day closed on this device, and the sheet (`?close=1`, the hint, the ⋯).
  const closedStored = useLiveQuery(
    async () => (await getMeta<unknown>(CLOSED_DAY_KEY)) ?? null,
    [],
  );
  const closeOfferStored = useLiveQuery(
    async () => (await getMeta<unknown>(CLOSE_OFFER_KEY)) ?? null,
    [],
  );
  const [closeOpen, setCloseOpen] = useState(false);
  // `?close=1` opens the sheet (React's adjust-while-rendering pattern, no effect); the URL effect then removes it.
  // A day closed here already shows „Tag abgeschlossen.“: the parameter is only removed.
  if (
    params.has('close') &&
    !closeOpen &&
    closedStored !== undefined &&
    !closedToday(closedStored, now)
  )
    setCloseOpen(true);
  const routinesOfferClosed = useLiveQuery(
    async () => (await getMeta<boolean>(ROUTINES_OFFER_KEY)) === true,
    [],
  );
  // Read again with every new board (a switch changes what the sources list): the read crosses a lazy import, so
  // Dexie cannot follow it by itself.
  const switches = useLiveQuery(() => planSwitches(), [data]);
  // The pass (planner day room 3): what was dismissed here and whether a pass is under way on this device (`_meta`).
  const passDismissed = useLiveQuery(
    async () => readKeys(await getMeta<unknown>(PASS_DISMISSED_KEY)) ?? [],
    [],
  );
  const passDraft = useLiveQuery(
    async () => (await getMeta<unknown>(PASS_DRAFT_KEY)) !== undefined,
    [],
  );
  const [choosingRoutines, setChoosingRoutines] = useState(false);
  /**
   * The offer (G9) names daily routines switched off – never habits: those are off until he switches one on (CONCEPT
   * §3), so an offer for them would ask what nobody chose.
   */
  const isOffered = (x: { moduleId: string; daily: boolean; shown: boolean }) =>
    x.moduleId === 'routines' && x.daily && !x.shown;
  // „Nur das hier“ (use case „Tag kippt“): the day's starting point, and the things kept for „Nächste Wochen“.
  const startPoints = useLiveQuery(async () => (await getMeta<StartPoints>(START_KEY)) ?? null, []);
  const laterList = useLater();
  const thenStored = useLiveQuery(
    async () => (await getMeta<boolean>(phone ? THEN_NARROW_KEY : THEN_WIDE_KEY)) ?? null,
    [phone],
  );
  // What changed, for screen readers (the picked day and its capacity, a ticked thing).
  // `n` changes with every announcement, so the same sentence said twice is a new node and is read again.
  const [status, setStatusState] = useState({ text: '', n: 0 });
  const setStatus = (text: string) => setStatusState((cur) => ({ text, n: cur.n + 1 }));
  const [why, setWhy] = useState<string | undefined>();
  const [pending, setPending] = useState<Pending | undefined>();
  const [ask, setAsk] = useState<
    { options: { key: string; title: string }[]; ops: (key: string) => PlanOp[] } | undefined
  >();
  const [sayLine, setSayLine] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  // The local model is reading a sentence (desktop with a model only): the field waits, one calm line says so.
  const [reading, setReading] = useState(false);
  // The running model request; aborted on Escape and when the page goes.
  const readingRef = useRef<AbortController | undefined>(undefined);
  // A model reading the user discarded or stopped: the same sentence, sent again, skips the model.
  const declinedRef = useRef<string | undefined>(undefined);
  const addRef = useRef<HTMLFormElement>(null);
  // What the planner answers under the field is brought into view.
  const answerRef = useRef<HTMLDivElement>(null);
  const [focus] = useFocusSettings();
  const dismissedWeek = useLiveQuery(
    async () => (await getMeta<string>(WEEK_CHECK_KEY)) ?? null,
    [],
  );

  // The open choice behind „Als Pause …“ / „Dauer …“ of a row.
  const [choice, setChoice] = useState<RowChoiceState>();
  // „Plan einfügen“ (use case „Tag kippt“): the text the preview starts with ('' from ⋯), undefined while closed.
  const [pasting, setPasting] = useState<string>();
  // „Auswählen“ in the tab „Noch offen“ (package 3): the chosen rows, one day for all of them.
  const [selecting, setSelecting] = useState(false);
  // „Auswählen“ on the day sheet (package 5, the page's ⋯): its chosen rows, one day for all of them.
  const [dayPicking, setDayPicking] = useState<string | undefined>();
  const [dayChosen, setDayChosen] = useState<Set<string>>(() => new Set());
  // „Nur das hier …“: the same selection on the day sheet, but the ticked rows are what stays.
  const [keeping, setKeeping] = useState(false);
  const navigate = useNavigate();
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  // „Auswählen“ in „Noch ohne Tag“ (QA 7 P18): its own selection, apart from the tab „Noch offen“.
  const [waitSelecting, setWaitSelecting] = useState(false);
  const [waitSelected, setWaitSelected] = useState<Set<string>>(() => new Set());
  const abilities = useAbilities();
  const { canDone, canAssign, canLater } = abilities;

  const answered = !!pending || !!ask || !!sayLine;
  // QA 7 P15: a proposal opened at its place („Vorschlag ansehen“) stands above the day; a sentence's preview stays
  // under the field that asked for it. The desktop's overview has the field above the day already.
  const previewUp = !!pending && !pending.fromField && (!!room || phone);
  const previewRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (answered)
      (previewUp ? previewRef : answerRef).current?.scrollIntoView?.({ block: 'nearest' });
  }, [answered, previewUp]);

  const titles = data?.titles ?? {};
  const board = data?.board;
  // The offer P2 + P1 (hand-off 03 „The offer“): five or more things from before not dismissed, the setting on.
  const dayClosed = closedToday(closedStored, data?.today ?? now);
  const passOn =
    !dayClosed &&
    !!board &&
    !!data &&
    passDismissed !== undefined &&
    offered(board, data.settings, passDismissed);
  const toPass = useRef(false);
  const openPass = () => {
    toPass.current = true;
    navigate('/planner?pass=1', { state: { passFrom: location.search } });
  };
  // ✕ of the offer: the keys that counted are dismissed, and what is listed now is „known“ (nothing new until later).
  const dismissPass = () => {
    if (!board) return;
    void setMeta(PASS_DISMISSED_KEY, leftKeys(board)).then(() =>
      setMeta(PASS_KNOWN_KEY, listedKeys(board, today())),
    );
  };
  // Leaving the planner page while no offer stands and no pass is under way: what he saw is „known“ (the base of
  // „Neu dazugekommen“). Never on the way into the pass, never while an offer or a draft stands.
  const leaving = useRef<{ board?: typeof board; quiet: boolean }>({ quiet: false });
  useEffect(() => {
    leaving.current = { board, quiet: !passOn && passDraft === false };
  }, [board, passOn, passDraft]);
  useEffect(
    () => () => {
      const { board: last, quiet } = leaving.current;
      // Into the pass by any way (⋯, the offer, back/forward): never at its start.
      const intoPass = new URLSearchParams(window.location.search).get('pass') === '1';
      if (!toPass.current && !intoPass && quiet && last)
        void setMeta(PASS_KNOWN_KEY, listedKeys(last, today()));
    },
    [],
  );
  const [plainFor, setPlainFor] = useState<string | undefined>();
  // „Vorbereiten …“ / „Danach …“ (package 9): the lead chip A2 before the field's input; page state only.
  const [lead, setLead] = useState<FieldLead | undefined>();
  // A4 and the place beside the blocker (package 9): the rows' appointment links, read once for the page.
  const appointmentLinks = useAppointmentLinks(data?.entries);
  const kindsOn = data?.settings.kindsInField !== false && getLang() === 'de';
  // Read only while a line can show: the switch on and German lines.
  const knownNames = useLiveQuery(
    () => (kindsOn ? knownShoppingNames() : Promise.resolve(new Set<string>())),
    [kindsOn],
  );
  const knownListNames = useLiveQuery(
    () =>
      kindsOn ? knownLists() : Promise.resolve(new Map<string, { id: string; name: string }>()),
    [kindsOn],
  );
  const kindItems = useMemo(() => (board ? instructionItems(board) : undefined), [board]);
  const horizonDays = data?.settings.horizonDays;
  const kindReading = useMemo(() => {
    const day = data?.today ?? today();
    if (!kindsOn || !states || text === plainFor) return undefined;
    return fieldKind(text, {
      now: new Date(nowMs()),
      today: day,
      until: addDaysStr(day, Number(horizonDays ?? 14) - 1),
      on: (id) => !!states[id],
      ...(knownNames ? { known: knownNames } : {}),
      ...(knownListNames ? { lists: knownListNames } : {}),
      ...(kindItems ? { items: kindItems } : {}),
    });
  }, [
    text,
    plainFor,
    kindsOn,
    states,
    knownNames,
    knownListNames,
    kindItems,
    data?.today,
    horizonDays,
  ]);
  const todayDay = board?.days[0];

  // The local stage reads the shell's status once (the desktop app with AI on; nowhere else).
  useEffect(() => {
    void warmLocalStage();
    return () => readingRef.current?.abort();
  }, []);

  // Arrival on a desktop with a keyboard: the field has the focus, so typing is the first thing that works. Never
  // on the phone or a touch screen (no keyboard sliding in), never over a sheet that opens with the page.
  // Once, on the first frame after a redirect of the mode (the field is drawn in its place only then).
  const arrived = mode.kind !== 'redirect';
  const focusedOnArrival = useRef(false);
  useEffect(() => {
    if (!arrived || focusedOnArrival.current) return;
    focusedOnArrival.current = true;
    const keyboard = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches === true;
    if (!keyboard || window.matchMedia(PHONE_QUERY).matches) return;
    const query = new URLSearchParams(window.location.search);
    if (query.get('check') || query.get('start') || query.get('item')) return;
    addRef.current?.querySelector('input')?.focus({ preventScroll: true });
  }, [arrived]);

  /** „Rest verteilen“: the ops of `moveAll(today, tomorrow)` as a preview; nothing moves before „Übernehmen“. */
  function showRest() {
    if (!board) return;
    return previewRest(
      restToTomorrow({ today: data?.today ?? today(), items: instructionItems(board) }),
      false,
    );
  }

  /**
   * „Rest verteilen“ on the line „2 h 10 mehr als planbar“ of a day: the day's things that are not „fest“ (and not a
   * fixed block or a source's dated turn) go to the proposer, that day first, nothing before it – as a preview. The
   * fixed ones stay and are named („1 bleibt am Mi“).
   */
  async function showSpread(day: BoardDay) {
    // With a topic shown the sheet lists only its things, but the day is over-full as a whole: all of it is spread.
    const whole = read?.board.days.find((d) => d.date === day.date) ?? day;
    return previewSpread(whole.rows, day.date, false);
  }

  /** „Verteilen …“ of the tab „Noch offen“: its things that are not „fest“, today first – as a preview. */
  function showSpreadOpen() {
    return previewSpread(read?.board.open ?? [], read?.today ?? today(), true);
  }

  async function previewSpread(rows: readonly BoardRow[], from: string, open: boolean) {
    const free = rows.filter(movable);
    const loose = [...new Set(free.map((r) => r.itemKey))];
    const fixed = new Set(rows.filter((r) => r.pinned).map((r) => r.itemKey)).size;
    setAsk(undefined);
    if (loose.length === 0) {
      setPending(undefined);
      setSayLine(tPlanner.spread.fixed(fixed, open ? undefined : dayName(from)));
      return;
    }
    setSayLine(undefined);
    try {
      const out = await previewUser([], [], { loose, notBefore: from });
      setPending({
        ops: [],
        lead: tPlanner.spread.done,
        spread: { date: from, loose, fixed, ...(open ? { open: true as const } : {}) },
        data: {
          lines: [
            open ? tPlanner.open.spreadLine : tPlanner.spread.line,
            ...(fixed > 0 ? [tPlanner.spread.fixed(fixed, open ? undefined : dayName(from))] : []),
          ],
          noCounts: true,
          ...(board ? previewDues(board) : { dues: {} }),
          diff: out.result.diff,
          ...(out.result.heldBack?.length
            ? { note: tPlanner.toast.heldBack(out.result.heldBack.length) }
            : {}),
        },
        fromField: false,
      });
    } catch (e) {
      if (!(e instanceof PlannerOffError)) throw e;
      useUiStore.getState().toast(tPlanner.toast.off);
    }
  }

  /** The rest preview – unless only what is nailed to today (or nothing) is left: then one calm line, no preview. */
  function previewRest(ops: PlanOp[], fromField: boolean) {
    if (restIsEmpty(ops)) {
      setPending(undefined);
      setSayLine(tPlanner.rest.nothing);
      return;
    }
    return showPreview(ops, fromField, undefined, true);
  }

  /** Shows what `ops` would do; nothing is stored until „Übernehmen“. `local` = the model read the sentence. */
  async function showPreview(
    said: PlanOp[],
    fromField = false,
    local?: Pending['local'],
    rest = false,
  ) {
    setAsk(undefined);
    setSayLine(undefined);
    // A fixed block (S4) is never moved – whether a picked question or the local model asked for it.
    const { ops, held } = board
      ? withoutFixedMoves(said, instructionItems(board))
      : { ops: said, held: undefined };
    if (held !== undefined && ops.length === 0) {
      setPending(undefined);
      setSayLine(tPlanner.say.fixed(held));
      return;
    }
    try {
      const out = await previewUser(ops);
      const titleOf = (key: string) => titles[key] ?? out.titles[key] ?? key;
      // „Woche vorschlagen“ (package 6): a proposal for the things without a day – its head says nothing moved yet.
      const proposal =
        ops.length > 0 && ops.every((o) => (o.op === 'replan' && !o.reshuffle) || o.op === 'split');
      const lines = rest
        ? [tPlanner.rest.line]
        : proposal
          ? [
              tPlanner.preview.head,
              ...opLines(
                ops.filter((o) => o.op === 'split'),
                titleOf,
                data?.today ?? today(),
              ),
            ]
          : opLines(ops, titleOf, data?.today ?? today());
      // What the proposal finds no day for; a thing too long for any day in one piece offers „In Teile aufteilen …“.
      const noDay = proposal ? noDayOf(out.result, titleOf) : [];
      setPending({
        ops,
        // The head of a proposal is for the preview only: after „Übernehmen“ the toast and the undo say what was done.
        lead: rest
          ? tPlanner.rest.done
          : proposal
            ? tPlanner.ops.replan
            : (lines[0] ?? tPlanner.ops.replan),
        ...(rest ? { rest: true } : {}),
        // A sentence the local model read says so above the lines: its reading is checked here, by the user.
        data: {
          lines,
          ...(local ? { note: tPlanner.say.localRead } : {}),
          ...(rest ? { noCounts: true } : {}),
          ...(board ? previewDues(board) : { dues: {} }),
          diff: out.result.diff,
          ...(noDay.length ? { noDay } : {}),
        },
        fromField,
        ...(local ? { local } : {}),
      });
    } catch (e) {
      if (!(e instanceof PlannerOffError)) throw e;
      useUiStore.getState().toast(tPlanner.toast.off);
    }
  }

  // A redirect of the mode (`room.ts`): replaces the history entry, writes nothing. Bare `/planner` waits for the
  // setting „Planer öffnet mit“.
  // The room shown is remembered for this run only (memory, nothing written): bare `/planner` returns to it today.
  useEffect(() => {
    if (room) rememberRoom(room, now);
  }, [room, now]);
  const redirectTo = mode.kind === 'redirect' ? mode.search : undefined;
  useEffect(() => {
    if (redirectTo === undefined || !prefs) return;
    // The router state stays: an explicit „Los“ (`STEPS_FRESH`) arrives without a day.
    setParams(new URLSearchParams(redirectTo), { replace: true, state: location.state });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the state of the entry being replaced, read at that moment
  }, [redirectTo, prefs, setParams]);

  // The words that are read once and then go (the mode's own words – `day`, `week`, `span`, `at` – stay):
  // `?new=1` (quick add) focuses the one field; `?rest=1` opens the preview of „Rest verteilen“; `?check=1`,
  // `?start=1` were read into their sheets; `?item=` is looked for once (also when the page is already there – a row
  // of the overview links into its day's room).
  useEffect(() => {
    if (mode.kind === 'redirect') return;
    const next = new URLSearchParams(params);
    const item = params.get('item');
    // With `run` the stage at the row is what shows (and takes the focus): no reveal of the row.
    if (item && !params.get('run')) {
      lookFor.current = item;
      lookSince.current = undefined;
    }
    // `run` (package 1b): the round (or with `step` „Los“) at that row of the room – read once, acted on once the row
    // is drawn (below).
    if (item && params.get('run')) {
      pendingRun.current = {
        unitId: `${item}#${Number(params.get('part') ?? 0) || 0}`,
        step: params.get('step') === '1',
        fresh: (location.state as { stepsFresh?: boolean } | null)?.stepsFresh === true,
      };
    }
    // `steps` (a reload while „Los“ was open): the stage again, where it was – never fresh, never a round.
    const steps = params.get('steps');
    if (steps && !params.get('run') && steps !== stepUnit)
      pendingRun.current = { unitId: steps, step: true, fresh: false, reopen: true };
    next.delete('run');
    next.delete('part');
    next.delete('step');
    if (params.get('new')) {
      // Desktop: the field in the page. Phone: the sheet (opened above) focuses its own field when it opens.
      if (!phone) addRef.current?.querySelector('input')?.focus();
      next.delete('new');
    } else if (params.get('rest')) {
      // `?rest=1` (the widgets, „Tag abschließen“ over the bus): the preview of „Rest verteilen“, once the board is there.
      if (!board) return;
      next.delete('rest');
      void showRest();
    }
    // `?close=1` (the „Heute“ card, the evening notification): the sheet opens during render; read once, removed –
    // only once the stored day is read, so a closed day is not asked again.
    if (closedStored !== undefined) next.delete('close');
    next.delete('check');
    next.delete('start');
    next.delete('item');
    // The level state (`room.ts`, `LevelState`) stays with the entry.
    if (next.toString() !== params.toString())
      setParams(next, { replace: true, state: location.state });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `showRest` reads the board this effect waits for
  }, [params, setParams, board, mode.kind, closedStored]);

  async function apply() {
    if (!pending) return;
    setBusy(true);
    try {
      if (pending.spread?.open)
        await spreadOpen(pending.spread.loose, pending.spread.fixed, titles);
      else if (pending.spread)
        await spreadDay(pending.spread.date, pending.spread.loose, pending.spread.fixed, titles);
      else await applyOps(pending.ops, pending.lead, titles, pending.rest === true);
      if (pending.fromField) setText('');
      setPending(undefined);
      // A sentence said in the phone's sheet changed the plan: the sheet gives the page back.
      if (pending.fromField) setCapturing(false);
    } finally {
      setBusy(false);
    }
  }

  /**
   * What stands when the user sets the model's reading aside: the rules' line, or – when the rules saw
   * no instruction – the promise that the next „Eintragen“ makes the ToDo. The sentence is not asked again.
   */
  function fallBackToRules(sentence: string, rules: Instruction, stopped: boolean) {
    declinedRef.current = sentence;
    if (rules.kind === 'explain') setSayLine(tPlanner.say.explain);
    else if (rules.kind === 'missing') setSayLine(tPlanner.say.missing(rules.query));
    else setSayLine(stopped ? tPlanner.say.stoppedLocal : tPlanner.say.discardedLocal);
  }

  /** „Verwerfen“: the text stays; a discarded model reading is not asked again for the same sentence. */
  function discard() {
    if (pending?.fromField && pending.local)
      fallBackToRules(pending.local.sentence, pending.local.rules, false);
    setPending(undefined);
    addRef.current?.querySelector('input')?.focus({ preventScroll: true });
  }

  // Escape while the model reads, wherever the focus is (the submit button is disabled meanwhile, so
  // a mouse user's focus may be nowhere): stop waiting, the sentence stays in the field.
  useEffect(() => {
    if (!reading) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopPropagation();
      readingRef.current?.abort();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [reading]);

  /** The line after an entry from the phone's sheet stays in the sheet; elsewhere the toast says it (`undefined`). */
  const reportFor = (typed: string): Report | undefined =>
    phone && capturing
      ? (said, run, action) => {
          if (!sheetOpen.current) return entryToast(said, run, action);
          const undo = run?.entry;
          const id = (sheetEntries.current += 1);
          setSheetLog((log) => [
            {
              id,
              text: typed,
              said,
              ...(undo ? { undo: () => undoEntry(undo.id) } : {}),
              ...(action ? { action } : {}),
            },
            ...log,
          ]);
        }
      : undefined;

  const setEntryState = (id: number, state: NonNullable<SheetEntry['state']>) =>
    setSheetLog((log) => log.map((e) => (e.id === id ? { ...e, state } : e)));

  const undoSheetEntry = (entry: SheetEntry) => {
    setEntryState(entry.id, 'undoing');
    void entry.undo?.().then((ok) => setEntryState(entry.id, ok ? 'undone' : 'failed'));
  };

  /** „Fertig“, Esc, the X, a swipe: what the field was answering goes with the sheet (the page has no field). */
  const closeSheet = () => {
    readingRef.current?.abort();
    setCapturing(false);
    setAsk(undefined);
    setSayLine(undefined);
    setAddError(false);
    if (pending?.fromField) setPending(undefined);
  };

  async function add(e: FormEvent | undefined, opts: { plain?: boolean } = {}) {
    e?.preventDefault();
    const value = text.trim();
    if (!value || reading) return;
    setAddError(false);
    setPending(undefined);
    setAsk(undefined);
    setSayLine(undefined);
    // „heute nur A, B und C“ (P4): opens „Nur das hier …“ on the shown day with those things ticked – nothing moves
    // before he picks where the rest goes. A name that fits no or several things: the field reads it as before.
    if (getLang() === 'de' && tab === 'plan' && shownDay) {
      const keep = readKeepSentence(value, shownDay.rows.filter(canMove));
      // „heute nur …“ belongs to today: on another day's sheet the field reads it as before.
      if (keep && (!keep.today || shownDay.date === (data?.today ?? today()))) {
        setDayChosen(new Set(keep.unitIds));
        setKeeping(true);
        setDayPicking(shownDay.date);
        setText('');
        // The ticks are on the day: the sheet gives the page back.
        setCapturing(false);
        setSayLine(tPlanner.keep.fromSentence);
        return;
      }
    }
    // A sure kind (package 3): the line under the field says what Enter stores. The planner's own readings were
    // checked by `fieldKind` already; the local model never runs for a line with a kind.
    if (kindReading && !opts.plain) {
      setText('');
      setPlainFor(undefined);
      const ok = await addKindFromField(
        kindReading,
        titles,
        tab === 'open' ? undefined : shownDate,
        lead,
        fieldTopic,
        (date) => openDay(date),
        reportFor(value),
      );
      // Only a task with steps took the chip; any other kind left it standing.
      if (ok && kindReading.kind === 'steps') setLead(undefined);
      if (!ok) {
        setText((cur) => cur || value);
        setAddError(true);
      }
      addRef.current?.querySelector('input')?.focus({ preventScroll: true });
      return;
    }
    // Instructions first – German only, like the quick-capture parser; elsewhere the ⋯ actions do the same.
    if (getLang() === 'de') {
      // While the board loads the sentence still reads its days; things are matched once it is there.
      // Stage 0 first; the local model only for what the rules could not read (desktop with a model, AI on).
      const skipModel = declinedRef.current === value;
      declinedRef.current = undefined;
      const abort = new AbortController();
      readingRef.current = abort;
      // Only an Escape while the model was really asked counts as a stop (never a word about a model elsewhere).
      let asked = false;
      let said: Said;
      try {
        setReading(true);
        said = await readSentence(
          value,
          {
            today: data?.today ?? today(),
            items: board ? instructionItems(board) : [],
            lines: board ? planLines(board) : [],
          },
          {
            signal: abort.signal,
            model: !skipModel,
            onModel: () => {
              asked = true;
              setSayLine(tPlanner.say.reading);
            },
          },
        );
      } finally {
        setReading(false);
        setSayLine(undefined);
        if (readingRef.current === abort) readingRef.current = undefined;
      }
      // The user pressed Escape (or the page went) while the model read: nothing happens, the sentence
      // stays, the rules' line says what is next. (`said` is then the rules' reading, never ops/ask: those
      // return before any wait.)
      if (abort.signal.aborted && asked) {
        if (addRef.current) {
          fallBackToRules(value, said.stage === 1 ? said.rules : said, true);
          addRef.current.querySelector('input')?.focus({ preventScroll: true });
        }
        return;
      }
      if (said.kind === 'ops') {
        // „Rest verteilen“ typed: the same preview (or calm line) as the evening link.
        if (said.stage !== 1 && isRestSentence(value)) {
          await previewRest(said.ops, true);
          return;
        }
        // The sentence stays in the field until „Übernehmen“: „Verwerfen“ keeps what was typed.
        await showPreview(
          said.ops,
          true,
          said.stage === 1 ? { sentence: value, rules: said.rules } : undefined,
        );
        return;
      }
      if (said.kind === 'ask') {
        setAsk({ options: said.options, ops: said.ops });
        return;
      }
      if (said.kind === 'explain') {
        setSayLine(tPlanner.say.explain);
        return;
      }
      if (said.kind === 'missing') {
        setSayLine(tPlanner.say.missing(said.query));
        return;
      }
      if (said.kind === 'fixed') {
        setSayLine(tPlanner.say.fixed(said.title));
        return;
      }
    }
    setText('');
    // On „Noch offen“ no day is on the sheet: the new thing lies on today (the toast names the day).
    const ok = await addFromField(
      value,
      titles,
      tab === 'open' ? undefined : shownDate,
      undefined,
      lead,
      fieldTopic,
      reportFor(value),
    );
    // K3 held for this entry only: the next one is read afresh; the chip was used.
    if (ok) {
      setPlainFor(undefined);
      setLead(undefined);
    }
    // Nothing happened (the planner was switched off meanwhile): the text comes back.
    if (!ok) {
      setText((cur) => cur || value);
      setAddError(true);
    }
    // The next entry follows right away; no scroll jump while the board below re-renders.
    addRef.current?.querySelector('input')?.focus({ preventScroll: true });
  }

  // The head reports the next day that asks for something (CONCEPT-DESIGN §5): `head.ts`. With no thing on any
  // day there is no figure; the unseen placeholder keeps the head's height (U01).
  // T4's count: the things of the shown topic that lie in the plan (rows of any day, waiting, open, late) and its
  // appointments – each thing once, however many days or occurrences it has.
  const topicKeys =
    board && topics.members
      ? new Set([
          ...board.days.flatMap((d) => [
            ...d.rows.map((r) => r.itemKey),
            ...d.blockers.flatMap((b) => (b.ref ? [refKey(b.ref)] : [])),
          ]),
          ...board.waiting.map((w) => w.itemKey),
          ...board.open.map((r) => r.itemKey),
          ...board.late.map((r) => r.itemKey),
          ...board.lateFolded.map((r) => r.itemKey),
        ])
      : undefined;
  const topicOf = topics.members ? memberOf(topics.members) : undefined;
  const topicCount =
    topicKeys && topicOf ? new Set([...topicKeys].flatMap((k) => topicOf(k) ?? [])).size : 0;
  // T4's „Alles zeigen“: in the head on the desktop, on its own line under it on the phone (hand-off 11, 44 px).
  const showAll = (
    <Button
      variant="ghost"
      onClick={() => {
        // The button goes with the head: on a desktop with a keyboard the focus moves on to the field,
        // elsewhere to the page (no keyboard sliding in), never to nowhere.
        void setTopicFilter(null);
        const keyboard = window.matchMedia?.('(hover: hover) and (pointer: fine)').matches === true;
        const to =
          keyboard && !phone
            ? addRef.current?.querySelector('input')
            : document.getElementById('main');
        to?.focus({ preventScroll: true });
      }}
    >
      {tPlanner.topic.showAll}
    </Button>
  );
  const head = board
    ? plannerHead(board.days.slice(0, SPAN), {
        short: phone,
        late: [...board.late, ...board.lateFolded],
      })
    : undefined;

  // „Woche prüfen · 2 Schritte“: Mondays only, only with the switch on, until it is clicked away for this week.
  const monday = data ? addDaysStr(data.today, 1 - isoWeekday(data.today)) : undefined;
  const showWeekLink =
    focus.weekCheck &&
    data !== undefined &&
    isoWeekday(data.today) === 1 &&
    dismissedWeek !== undefined &&
    dismissedWeek !== monday;

  // The day's end near (`focus.eveningWrapUp`, 30 min before the „Tagesende“): since package 5 it offers „Tag
  // abschließen?“ in today's room (the hint), no sentence in the head. Never a count. The clock is read once a minute.
  const clock = useNow(60_000, focus.eveningWrapUp);
  const evening = eveningLine(
    focus.eveningWrapUp,
    clock,
    data ? dayEndOf(data.settings) : undefined,
    todayDay,
  );

  /** The three biggest things of the shown week (all their sessions together). */
  const biggest = (() => {
    if (!board) return [];
    const sum = new Map<string, { title: string; minutes: number }>();
    const shownWeek = (data?.view ?? board.days)
      .filter((d) => d.date >= (data?.today ?? now))
      .slice(0, SPAN);
    for (const r of [...shownWeek.flatMap((d) => d.rows), ...board.waiting]) {
      const cur = sum.get(r.itemKey) ?? { title: r.title, minutes: 0 };
      cur.minutes += r.minutes;
      sum.set(r.itemKey, cur);
    }
    return [...sum.values()].sort((a, b) => b.minutes - a.minutes).slice(0, 3);
  })();

  const titleOf = (unitId: string) => {
    const key = unitId.slice(0, unitId.lastIndexOf('#'));
    return titles[key] ?? key;
  };
  const nameOf = (unitId: string) => {
    const k = Number(unitId.slice(unitId.lastIndexOf('#') + 1));
    const row = board?.days.flatMap((d) => d.rows).find((r) => r.unitId === unitId);
    return row && row.of > 1
      ? `${titleOf(unitId)} · ${t.planner.row.part(k + 1, row.of)}`
      : titleOf(unitId);
  };

  // Topics (package 11): „Thema …“ opens the chooser for these things; T12 gives the last used topic at once.
  const [chooser, setChooser] = useState<
    | { mode: 'give'; things: EntityRef[]; current?: string; onDone?: () => void }
    | { mode: 'filter' }
  >();
  const giveTopic = async (things: EntityRef[], onDone?: () => void) => {
    // One thing: its topic is marked; several: none is.
    const current =
      things.length === 1 ? (await topicsOf(things)).get(refKey(things[0]!)) : undefined;
    setChooser({
      mode: 'give',
      things,
      ...(current ? { current } : {}),
      ...(onDone ? { onDone } : {}),
    });
  };
  const topicRefOf = topicThing;
  const topicItems = (ref: EntityRef | undefined): RowMenuItem[] =>
    ref
      ? [
          ...(topics.last
            ? [
                {
                  id: 'topicLast',
                  label: tPlanner.topic.last(topics.last.title),
                  onSelect: () => void setTopic([ref], { id: topics.last!.id }),
                },
              ]
            : []),
          { id: 'topic', label: tPlanner.topic.menu, onSelect: () => void giveTopic([ref]) },
        ]
      : [];
  const rowMenu = useRowMenu({
    today: data?.today,
    titles,
    abilities,
    why,
    setWhy,
    setChoice,
    topic: (e) => topicItems(topicRefOf(e)),
  });
  // A link to a topic (`/planner?topic=…`, its `linkTarget`): the planner shows that topic; the parameter goes.
  useEffect(() => {
    const id = params.get('topic');
    if (!id || mode.kind === 'redirect') return;
    if (TOPIC_ID.test(id)) void setTopicFilter(id);
    const next = new URLSearchParams(params);
    next.delete('topic');
    setParams(next, { replace: true, state: location.state });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the state of the entry being replaced, read at that moment
  }, [params, setParams, mode.kind]);

  /** The tick: one tap. The status line says it, the focus moves on to the next tick of the sheet. */
  async function done(row: BoardRow): Promise<boolean> {
    const ticks = [...document.querySelectorAll<HTMLElement>('[data-row-tick]')];
    const at = ticks.indexOf(document.activeElement as HTMLElement);
    const ok = await markDone(row.entry!, titles);
    if (!ok) return false;
    setStatus(t.planner.row.doneName(row.title));
    const to = at >= 0 ? (ticks[at + 1] ?? ticks[at - 1]) : undefined;
    to?.focus({ preventScroll: true });
    // In the room the next row may move into the place of the next step (a new element): the focus follows it there
    // while it would otherwise fall to the page (A11Y „Focus after an action“).
    const key = to?.closest('[data-row-key]')?.getAttribute('data-row-key');
    if (room && key) holdFocus.current = { key, until: holdUntil() };
    return true;
  }

  /**
   * „{n} erledigt“ of a selection bar (planner day room 3, COPY P20): the tickable part of the selection in one action –
   * all or nothing, one undo. With nothing tickable the button is not offered.
   */
  // Only once the sources answered: the count on the button is what is written.
  const tickableOf = (entries: readonly PlannableEntry[]) =>
    abilities.ready ? entries.filter((e) => canDone(e.moduleId) && !isDayBound(e)) : [];
  const doneButton = (entries: readonly PlannableEntry[], end: () => void) => {
    const ticks = tickableOf(entries);
    return ticks.length > 0 ? (
      <Button
        variant="secondary"
        data-testid="selection-done"
        onClick={() =>
          void doneMany(ticks, titles).then((ok) => {
            if (ok) end();
          })
        }
      >
        {tPlanner.pass.doneSelected(ticks.length)}
      </Button>
    ) : null;
  };

  /** A tick in the routines group (A11Y): the focus stays on the next member; after the last, on the group's button. */
  async function doneMember(row: BoardRow): Promise<boolean> {
    const group = document.querySelector('[data-testid="room-routines"]');
    const ticks = [...(group?.querySelectorAll<HTMLElement>('[data-row-tick]') ?? [])];
    const at = ticks.indexOf(document.activeElement as HTMLElement);
    const ok = await markDone(row.entry!, titles);
    if (!ok) return false;
    setStatus(t.planner.row.doneName(row.title));
    const to = at >= 0 ? (ticks[at + 1] ?? ticks[at - 1]) : undefined;
    (to ?? group?.querySelector<HTMLElement>('[data-testid="routines-toggle"]'))?.focus({
      preventScroll: true,
    });
    return true;
  }

  /**
   * The phone's stimulus budget (`e2e/usecases/kopf-leer.spec.ts` path D): the lock stands on a row that is „fest“ (it
   * replaces the word and „Nicht mehr fest“); an open row is locked from ⋯ there. Wider pages show it on every row.
   */
  const lockHidden = (row: BoardRow) => phone && !row.pinned;
  /**
   * What a day's „Rest verteilen“ may hand over: not „fest“, no fixed block, no dated turn of its source, and no part of
   * a thing in parts (its other parts lie on days the action does not name).
   */
  const movable = (r: BoardRow) =>
    !r.pinned && !r.fixed && !r.derived && !!r.entry && r.of === 1 && !isDayBound(r.entry);
  /** The lock on a row: one tap, one undo; a dated turn without a row gets its row on the day it shows on. */
  // A thing in parts (from the engine's time) is locked on all its days: no one-day toggle on its rows. A source's
  // dated turn needs none: no proposal moves it.
  const lockOf = (row: BoardRow, date: string) =>
    row.entry && !row.fixed && !row.derived && (row.of === 1 || row.pinned)
      ? {
          locked: row.pinned,
          onToggle: () =>
            void setLocked(row.entry!, !row.pinned, titles, row.derived ? date : undefined),
        }
      : undefined;

  // „Frist So 18:00“ turns into „Frist war So 18:00“ once the hour has passed (package 5b); read once a minute.
  const dueClock = useNow(60_000);
  // Package 5: the rows that can be dragged onto a day (or moved with `M`); the page's column listens once and looks the
  // row up when a gesture starts. A drop is the same move as „Verschieben …“: that thing on that day, nothing else.
  /** All minutes of a thing on the board's days (a thing in parts moves whole). */
  const wholeMinutes = (itemKey: string) =>
    (board?.days ?? [])
      .flatMap((d) => [...d.rows, ...(d.rest ?? [])])
      .filter((r) => r.itemKey === itemKey)
      .reduce((n, r) => n + r.minutes, 0);
  /** A row the page marks as movable (its `data-drag-unit`): one that offers „Verschieben …“ (or a move button). */
  const mover = (
    row: { entry?: PlannableEntry },
    menu: readonly RowMenuItem[] | undefined,
  ): boolean => !!row.entry && (!menu || menu.some((m) => m.id === 'move'));
  /** The drag twin of a marked row, read when a gesture or `M` starts (never during render). */
  const dragRowOf = (unitId: string): DragRow | undefined => {
    const as = (
      row: {
        unitId: string;
        itemKey: string;
        title: string;
        minutes: number;
        entry?: PlannableEntry;
      },
      from: string | undefined,
      drag: boolean,
    ): DragRow | undefined => {
      const e = row.entry;
      if (!e) return undefined;
      return {
        unitId: row.unitId,
        title: row.title,
        // A thing in parts moves whole: the target shows all of it.
        minutes: wholeMinutes(row.itemKey) || row.minutes,
        ...(from ? { from } : {}),
        drag,
        onDrop: (date) => void moveTo(e, date, titles),
        onMoveKey: () => setChoice({ kind: 'move', entry: e, ...(from ? { on: from } : {}) }),
      };
    };
    // No day is in sight on the tab „Noch offen“: `M` and the move button, no drag. (A passed day of the band's week
    // holds the same rows: on the tab they are the tab's.)
    const open =
      params.get('tab') === 'open' ? board?.open.find((x) => x.unitId === unitId) : undefined;
    if (open) return as(open, open.date, false);
    for (const d of [...(data?.view ?? []), ...(board?.days ?? [])]) {
      const r = d.rows.find((x) => x.unitId === unitId);
      // The room has no band to drop on: `M` and „Verschieben …“ move its rows.
      if (r) return as(r, d.date, !room);
      // Today's plan rest (QA 8 H3) lies on its passed day: moved from there.
      const rest = d.rest?.find((x) => x.unitId === unitId);
      if (rest) return as(rest, rest.restFrom!, !room);
    }
    const other = [...(board?.late ?? []), ...(board?.waiting ?? [])].find(
      (x) => x.unitId === unitId,
    );
    return other ? as(other, undefined, true) : undefined;
  };
  const dragHost = useDragMove(dragRowOf);

  // „Zeilen aufklappen“ (planner hub 2, package 4a): one row open at a time, page state only (a reload closes it).
  const openRow = useOpenRow();
  const expandOn = data?.settings.expandRows !== false;
  // The open row is no longer drawn open (it left the board, a selection began, the switch went off): it is closed,
  // so it does not spring open again later.
  useEffect(() => {
    if (openRow.open && !document.getElementById(compartmentId(openRow.open))) openRow.close();
  });
  const expandOf = (unitId: string, entry: PlannableEntry | undefined): RowExpand | undefined =>
    expandOn && entry
      ? {
          open: openRow.open === unitId,
          onToggle: () => openRow.toggle(unitId),
          onClose: openRow.close,
          onTakeOut: () => void exclude(entry, titles),
          // QA 7 W4 (P7): a further step only where the source takes one (ToDos: their checklist).
          ...(abilities.canStepAdd(entry.moduleId) && !entry.done
            ? { onStepAdd: (title: string) => addStep(entry, title, titles) }
            : {}),
        }
      : undefined;

  // An appointment's blocker row opens (package 9): calendar's panel, with the planner's own „Vorbereiten …“ /
  // „Danach …“ first in its foot. A tap puts the lead chip before the field's input and the focus into the field.
  const startLead = (b: BoardBlocker, day: BoardDay, rel: 'before' | 'after') => {
    if (!b.ref) return;
    setLead({
      ref: { module: b.ref.module, id: b.ref.id },
      title: b.label,
      date: day.date,
      rel,
      shift: false,
      ...(b.ref.series ? { series: true as const } : {}),
    });
    // The phone's field is in the sheet: it opens with the chip and takes the focus.
    if (phone) setCapturing(true);
    else addRef.current?.querySelector('input')?.focus({ preventScroll: true });
  };
  const renderBlocker = (b: BoardBlocker, day: BoardDay) => {
    const ref = b.ref;
    // QA 7 P28: a single appointment of the calendar moves to another day („Verschieben …“ first, key M as on a thing);
    // the calendar writes it (`calendar.moveRequested`). A series, an outside event or a passed day: no entry.
    const movable = !!ref && ref.module === 'calendar' && !ref.series && day.date >= now;
    const moveItem: RowMenuItem[] = movable
      ? [
          {
            id: 'move',
            label: t.planner.row.move,
            onSelect: () =>
              setChoice({ kind: 'moveAppointment', title: b.label, eventId: ref.id, on: day.date }),
          },
        ]
      : [];
    // An appointment takes a topic like a thing (package 11): its event, as its links store it.
    const topicMenu =
      ref && isLinkable(ref.module) ? topicItems({ module: ref.module, id: ref.id }) : [];
    const menu = moveItem.length || topicMenu.length ? [...moveItem, ...topicMenu] : undefined;
    if (!expandOn || !ref) return <BlockRow blocker={b} {...(menu ? { menu } : {})} />;
    const unit = `block:${b.id}`;
    const isOpen = openRow.open === unit;
    const controls = compartmentId(unit);
    return (
      <BlockRow
        blocker={b}
        {...(menu ? { menu } : {})}
        open={{
          open: isOpen,
          controls,
          onToggle: () => openRow.toggle(unit),
          compartment: isOpen ? (
            <RowCompartment id={controls} label={b.label} onClose={openRow.close}>
              <PlanPanelHost
                moduleId={ref.module}
                id={ref.item}
                to={ref.to ?? '/calendar'}
                actions={
                  <>
                    <Button variant="ghost" onClick={() => startLead(b, day, 'before')}>
                      {tPlanner.appointment.prepare}
                    </Button>
                    <Button variant="ghost" onClick={() => startLead(b, day, 'after')}>
                      {tPlanner.appointment.afterwards}
                    </Button>
                  </>
                }
              />
            </RowCompartment>
          ) : undefined,
        }}
      />
    );
  };

  const renderRow = (row: BoardRow, day: BoardDay, next: boolean) => {
    const reason = explainAssignment(
      { reason: row.reason, bumpedBy: row.bumpedBy },
      {
        due: row.hardDue ?? row.entry?.due?.date,
        prevDate: row.entry?.plannedFor,
        part: row.item?.part,
        nameOf,
      },
    );
    // A habit turn made „Als Nächstes“ (2b) keeps its limits: ticked only on today, no move, lock, take-off or round.
    const bound = isDayBound(row.entry);
    const tick = !!row.entry && canDone(row.entry.moduleId) && (!bound || day.isToday);
    // The overview's form (package 1a): a row on today or a later day is a link into its day's room – no tick, no
    // start; its ⋯ keeps moving, the lock, „Vom Tag nehmen“, „Nicht planen“ and the topic. A passed day keeps its tick.
    const inOverview = !room && day.date >= now;
    // A plan rest row (QA 8 H3) lies on its passed day: its menu speaks of that day, as the write does.
    const full = rowMenu(row, row.restFrom ?? day.date, reason, {
      // In the overview „Erledigt“ is no entry of ⋯ either: the tick belongs to the room.
      tick: tick || inOverview,
      // The same rule as the toggle: no one-day lock on a part of a thing.
      lockInMenu: lockHidden(row) && row.of === 1 && !row.derived,
    });
    // The overview has no start; a later day's room neither (hand-off 01b: „A later day: no start“).
    const noStart = inOverview || (!!room && day.date !== now) || bound;
    const menu = bound
      ? [
          ...full.filter((m) => m.id === 'open' || m.id === 'why'),
          ...(row.entry
            ? [
                {
                  id: 'hideInPlan',
                  label: tPlanner.routines.hide,
                  onSelect: () =>
                    void switchRoutines(
                      [
                        {
                          moduleId: row.entry!.moduleId,
                          entityId: row.entry!.entityId ?? row.entry!.id,
                          title: row.entry!.title,
                        },
                      ],
                      false,
                    ),
                },
              ]
            : []),
        ]
      : noStart
        ? full.filter((m) => m.id !== 'go' && m.id !== 'focus')
        : // QA 7 P14: the row that shows „Anfangen“ under it says „Fokus starten“ no second time.
          roomStart && roomNext?.unitId === row.unitId && !hasOpenSteps(roomNext.entry)
          ? full.filter((m) => m.id !== 'focus')
          : full;
    return (
      <ThingRow
        key={row.unitId}
        row={row}
        next={next}
        noStart={noStart}
        {...(inOverview
          ? { overview: { to: `/planner${roomSearch(day.date, row.itemKey)}` } }
          : {})}
        // The room has no band to drop on: `M` and „Verschieben …“ move its rows.
        draggable={!row.fixed && mover(row, menu)}
        expand={expandOf(row.unitId, row.entry)}
        select={
          dayPicking === day.date && canMove(row) && !bound && !row.restFrom
            ? {
                selected: dayChosen.has(row.unitId),
                onChange: (on) =>
                  setDayChosen((cur) => {
                    const next = new Set(cur);
                    if (on) next.add(row.unitId);
                    else next.delete(row.unitId);
                    return next;
                  }),
              }
            : undefined
        }
        reason={reason}
        whyOpen={why === row.unitId}
        dueClock={dueClock}
        menu={menu}
        lock={lockHidden(row) || bound ? undefined : lockOf(row, day.date)}
        // A habit's tick is today's only: a page left open over midnight does not tick the new day's turn.
        onDone={
          tick
            ? () => (bound && day.date !== today() ? Promise.resolve(false) : done(row))
            : undefined
        }
        onLater={
          row.entry && canAssign(row.entry.moduleId) && !bound
            ? () => void later(row.entry!, titles)
            : undefined
        }
      />
    );
  };

  // „Noch offen“ (planner rethink): the rows of days that have passed. Nothing moved them; from here the person
  // puts them on a day again („Verschieben …“ first in the row's ⋯). Things that are „fest“ come first.
  const tab = params.get('tab') === 'open' ? 'open' : 'plan';
  const openRows = data?.board.open ?? [];
  // The selection belongs to the tab and its rows: leaving the tab, or the tab emptying (a sync, an undo), ends it
  // (adjusting state during render).
  if ((tab !== 'open' || (data && openRows.length === 0)) && (selecting || selected.size > 0)) {
    setSelecting(false);
    setSelected(new Set());
  }
  const renderOpen = (row: OpenRow) => {
    const tick = !!row.entry && canDone(row.entry.moduleId);
    return (
      <ThingRow
        key={row.unitId}
        row={row}
        reason=""
        whyOpen={false}
        dueClock={dueClock}
        // Under its day's head the row need not repeat the day; among the fixed things (several days) it says it.
        was={row.pinned ? row.date : undefined}
        // Package 3: tick, title, „war Mo“, lock and a move button – no ⋯; two taps to a day, also on the phone.
        menu={[]}
        // No day is in sight on this tab: `M` and the move button, no drag.
        draggable={mover(row, undefined)}
        expand={expandOf(row.unitId, row.entry)}
        lock={lockOf(row, row.date)}
        onMove={
          row.entry ? () => setChoice({ kind: 'move', entry: row.entry!, on: row.date }) : undefined
        }
        // Open for more than 14 days: the quiet offer to let it go back to „Noch ohne Tag“.
        onTakeOff={
          row.entry && data && row.date < addDaysStr(data.today, -TAKE_OFF_AFTER)
            ? () => void takeOff(row.entry!, titles)
            : undefined
        }
        select={
          selecting
            ? {
                selected: selected.has(row.unitId),
                onChange: (on) =>
                  setSelected((cur) => {
                    const next = new Set(cur);
                    if (on) next.add(row.unitId);
                    else next.delete(row.unitId);
                    return next;
                  }),
              }
            : undefined
        }
        onDone={tick ? () => done(row) : undefined}
        onLater={
          row.entry && canAssign(row.entry.moduleId)
            ? () => void later(row.entry!, titles)
            : undefined
        }
      />
    );
  };
  const openDates = [...new Set(openRows.filter((r) => !r.pinned).map((r) => r.date))].sort();
  const openFixed = openRows.filter((r) => r.pinned);
  // A row that was moved leaves this list: the focus goes to the next row's menu (or stays on the tabs), so
  // putting several things back one after another keeps its place.
  const openRef = useRef<HTMLDivElement>(null);
  const openSeen = useRef(openRows.length);
  useEffect(() => {
    if (tab === 'open' && openRows.length < openSeen.current) {
      // The next row's move button; when the list is empty now, the tab itself (the focus never falls to the page).
      const next =
        openRef.current?.querySelector<HTMLElement>('[data-row-move]') ??
        openRef.current?.parentElement?.querySelector<HTMLElement>('nav [aria-current="page"]');
      if (next && !openRef.current?.contains(document.activeElement)) next.focus();
    }
    openSeen.current = openRows.length;
  }, [tab, openRows.length]);
  /** The rows a group's „Alle“ selects (in the selection only). */
  const selectAll = (rows: readonly OpenRow[]) =>
    setSelected((cur) => new Set([...cur, ...rows.map((r) => r.unitId)]));
  const groupAction = (rows: readonly OpenRow[], label: string) =>
    selecting ? (
      <button
        type="button"
        className={styles.textLink}
        aria-label={tPlanner.open.selectGroup(label)}
        onClick={() => selectAll(rows)}
      >
        {tPlanner.open.selectGroupShort}
      </button>
    ) : undefined;
  // One entry per thing (a thing in parts has several rows; it moves whole).
  const openEntries = (rows: readonly OpenRow[]) => [
    ...new Map(rows.flatMap((r) => (r.entry ? [[r.itemKey, r.entry] as const] : []))).values(),
  ];
  // Only rows still in the tab count (a row that left by a sync or an undo is no part of the choice).
  const chosen = openRows.filter((r) => selected.has(r.unitId));
  const endSelection = () => {
    setSelecting(false);
    setSelected(new Set());
  };
  const openBlock = (
    <div data-testid="planner-open" ref={openRef}>
      {openRows.length === 0 ? (
        <p className={styles.reason}>{tPlanner.open.empty}</p>
      ) : selecting ? (
        <SelectionBar count={new Set(chosen.map((r) => r.itemKey)).size} onCancel={endSelection}>
          <Button
            onClick={() => {
              const rows = chosen;
              setChoice({ kind: 'moveMany', entries: openEntries(rows), onDone: endSelection });
            }}
          >
            {tPlanner.open.moveSelected}
          </Button>
          {doneButton(openEntries(chosen), endSelection)}
          {(() => {
            const refs = openEntries(chosen)
              .map(topicRefOf)
              .filter((r): r is EntityRef => !!r);
            return refs.length ? (
              <Button variant="secondary" onClick={() => void giveTopic(refs, endSelection)}>
                {tPlanner.topic.menu}
              </Button>
            ) : null;
          })()}
        </SelectionBar>
      ) : (
        <div className={styles.openActions} data-testid="open-actions">
          <Button onClick={() => void allToday(openEntries(openRows), titles)}>
            {tPlanner.open.allToday}
          </Button>
          <Button variant="ghost" onClick={() => void showSpreadOpen()}>
            {tPlanner.suggest.look}
          </Button>
          <Button variant="ghost" onClick={() => setSelecting(true)}>
            {tPlanner.open.select}
          </Button>
        </div>
      )}
      {/* The selection's count lives in its bar; while nothing is chosen yet the bar is not there – the cancel is. */}
      {selecting && chosen.length === 0 ? (
        <p className={styles.openActions}>
          <Button variant="ghost" onClick={endSelection}>
            {t.actions.cancel}
          </Button>
        </p>
      ) : null}
      {openRows.length === 0 ? null : (
        <GroupedList
          listId="planner-open"
          groups={[
            ...(openFixed.length
              ? [
                  {
                    id: 'fixed',
                    label: tPlanner.open.fixedGroup,
                    count: openFixed.length,
                    countHidden: true,
                    ...(selecting
                      ? { action: groupAction(openFixed, tPlanner.open.fixedGroup) }
                      : {}),
                    children: <ItemList>{openFixed.map(renderOpen)}</ItemList>,
                  },
                ]
              : []),
            ...openDates.map((date) => {
              const rows = openRows.filter((r) => !r.pinned && r.date === date);
              const label = `${dayName(date)} ${formatDay(date, 'd.')}`;
              return {
                id: date,
                label,
                count: rows.length,
                countHidden: true,
                ...(selecting ? { action: groupAction(rows, label) } : {}),
                children: <ItemList>{rows.map(renderOpen)}</ItemList>,
              };
            }),
          ]}
        />
      )}
    </div>
  );
  // The tab says that something is there by naming the days, never with a count.
  const tabs = (
    <Tabs
      label={tPlanner.tabs.label}
      value={tab}
      options={[
        { value: 'plan', label: tPlanner.tabs.plan },
        {
          value: 'open',
          // That something is there: a quiet dot, never a count; the name says it in words („… Dinge von Mo, Di“).
          label: tPlanner.tabs.open,
          ...(openRows.length ? { mark: true, name: openTabName(openRows) } : {}),
        },
      ]}
      onChange={(next) =>
        setParams(
          (p) => {
            const q = new URLSearchParams(p);
            if (next === 'open') q.set('tab', 'open');
            else q.delete('tab');
            return q;
          },
          { replace: true, state: location.state },
        )
      }
    />
  );

  // A row of „Frist vorbei“: the one row form, neutral; it sits on no day, so no tick, no „Später“, no duration.
  const renderLate = (row: BoardRow) => {
    const menu = rowMenu(row, undefined, undefined, { late: true });
    return (
      <ThingRow
        key={row.unitId}
        row={row}
        reason=""
        whyOpen={false}
        dueClock={dueClock}
        menu={menu}
        noDuration
        draggable={mover(row, menu)}
        expand={expandOf(row.unitId, row.entry)}
      />
    );
  };

  const waiting = board?.waiting ?? [];
  const late = board?.late ?? [];
  const overflow = data?.last?.today === data?.today ? (data?.last?.overflowMin ?? 0) : 0;
  // The week from today decides what the page says about itself (four weeks are read for the views, package 4).
  const nothingPlanned =
    board !== undefined && board.days.slice(0, SPAN).every((d) => d.rows.length === 0);
  // Things on passed days („Noch offen“) or in a later week are no empty plan: the first-start state would say
  // he has nothing.
  const openCount = board?.open.length ?? 0;
  const boardEmpty =
    nothingPlanned &&
    !!board?.days.every((d) => d.rows.length === 0) &&
    waiting.length === 0 &&
    late.length === 0 &&
    openCount === 0;

  // The day the sheet shows: `?day=` or a tile → the pick stored today on this device → the first day that holds
  // things → today. Once shown it stays (a day does not change under the hand when its last thing is ticked).
  const days = board?.days;
  /** The days from today the page speaks of (head, empty texts): one week. */
  const week = days?.slice(0, SPAN);
  /** The days in view: the band's week, or the grid's four weeks (passed days included). */
  const bandDays = data?.view ?? week;
  // With a topic shown the band's bars carry only its things (hand-off 11, `bar`); the face, hatch, name and drop
  // preview keep the whole day („the day is as full as it is“), as the sheet's „frei“ does.
  const bandTiles =
    topics.filter && bandDays
      ? topicBand(bandDays, read?.view ?? read?.board.days ?? [])
      : bandDays;
  /** The week in view from today on („Zeiten dieser Woche“, the context column). */
  const viewWeek = bandDays?.filter((d) => d.date >= (data?.today ?? now)).slice(0, SPAN);
  // The room shows its date (a room left open over midnight: its day, read as a view). The overview shows `&at=` –
  // a passed day of the band's week with its rows as built – else today when it is in view, else the view's first day.
  const inView = (date: string) => !!bandDays?.some((d) => d.date === date);
  const shownDay =
    !days || thenStored === undefined
      ? undefined
      : room
        ? (days.find((d) => d.date === room) ?? data?.view?.find((d) => d.date === room))
        : (days.find((d) => d.date === pickedDay) ??
          (pickedDay && pickedDay < now
            ? bandDays?.find((d) => d.date === pickedDay)
            : undefined) ??
          days.find((d) => d.date === (inView(now) ? now : bandDays?.[0]?.date)) ??
          days[0]);

  // `?item=<rowKey>` (the mark „Im Plan · Mi“ of any module, `core/entitylinks/PlanMark.tsx`): that row is brought into
  // view and gets the focus once the board shows it – on the day of `?day=`, in „Noch offen“ with `?tab=open`, or under
  // „Noch ohne Tag“, which unfolds for it. Read once, the other parameters are cleared as before.
  useEffect(() => {
    // For a moment after the jump the board may still draw its rows anew (a slow device): while nothing else holds
    // the focus, it goes back to the row – never taken from anything the person focused (UI timing only).
    const held = holdFocus.current;
    if (held && performance.now() < held.until) {
      const lost = !document.activeElement || document.activeElement === document.body;
      if (lost)
        document
          .querySelector<HTMLElement>(`[data-row-key="${CSS.escape(held.key)}"] [data-row]`)
          ?.focus({ preventScroll: true });
    }
    // Once what holds the row is drawn: the day sheet on „Plan“, the board's open rows on „Noch offen“.
    if (!lookFor.current || !(tab === 'open' ? data : shownDay)) return;
    const rows = [
      ...document.querySelectorAll<HTMLElement>(`[data-row-key="${CSS.escape(lookFor.current)}"]`),
    ];
    // A copy in sight first (a row can be drawn twice, the band beside the sheet); else the one in a folded group.
    const row = rows.find((r) => !r.closest('[hidden]')) ?? rows[0];
    // The rows arrive with the board's reads: a short wait for the row before it counts as gone (UI timing only).
    lookSince.current ??= performance.now();
    if (!row && performance.now() - lookSince.current < 3000) return;
    // Asked once: the board is drawn, so a row that is not there (taken off meanwhile) is not waited for longer.
    const key = lookFor.current;
    lookFor.current = undefined;
    if (!row) return;
    holdFocus.current = { key, until: performance.now() + 2000 };
    const bring = () => {
      row.scrollIntoView?.({ block: 'center' });
      row.querySelector<HTMLElement>('[data-row]')?.focus({ preventScroll: true });
    };
    // A row in a folded group („Noch ohne Tag“, the foot of the sheet): the group opens as by his tap, and the row is
    // brought into view once it is shown (planner hub 2, package 10b – the mark's M3).
    const fold = row.closest<HTMLElement>('[hidden]');
    if (fold) {
      fold
        .closest('section')
        ?.querySelector<HTMLButtonElement>('button[aria-expanded="false"]')
        ?.click();
      requestAnimationFrame(bring);
    } else bring();
  });

  // A row a drag or „Auswählen“ can move: a thing of a source that is not a fixed block or left out.
  const canMove = (r: BoardRow) => !!r.entry && !r.fixed && r.item?.excluded !== true;
  /** „Nur das hier …“ (use case „Tag kippt“): tick what stays on the day, the rest goes in one move. */
  const startKeep = (date: string) => {
    setDayChosen(new Set());
    setKeeping(true);
    setDayPicking(date);
    if (sayLine === tPlanner.keep.fromSentence) setSayLine(undefined);
  };
  // The day selection belongs to the shown day of the tab „Plan“: another day or the other tab ends it (adjusting
  // state during render).
  if (dayPicking && (tab !== 'plan' || (shownDay && shownDay.date !== dayPicking))) {
    setDayPicking(undefined);
    setDayChosen(new Set());
    setKeeping(false);
    if (sayLine === tPlanner.keep.fromSentence) setSayLine(undefined);
  }
  const endDayPick = () => {
    setDayPicking(undefined);
    setDayChosen(new Set());
    setKeeping(false);
    // The sentence's hint („Mit „Nur das hier“ wählst du …“) goes with the selection it pointed to.
    if (sayLine === tPlanner.keep.fromSentence) setSayLine(undefined);
  };
  /** „Auswählen“ on the day sheet: the bar (count, „Auf einen Tag …“, cancel) or, while nothing is chosen, „Alle“. */
  const daySelection = (day: BoardDay) => {
    const rows = day.rows.filter((r) => canMove(r) && dayChosen.has(r.unitId));
    const label = `${dayName(day.date)} ${formatDay(day.date, 'd.')}`;
    const entries = [
      ...new Map(rows.flatMap((r) => (r.entry ? [[r.itemKey, r.entry] as const] : []))).values(),
    ];
    if (keeping) {
      // What stays is ticked; the rest is every other thing of the day that can move (in the sheet's order).
      const keep = [...new Set(rows.map((r) => r.itemKey))];
      const rest = [
        ...new Map(
          day.rows
            .filter((r) => canMove(r) && !keep.includes(r.itemKey))
            .flatMap((r) => (r.entry ? [[r.itemKey, r.entry] as const] : [])),
        ).values(),
      ];
      return (
        <p className={styles.openActions} data-testid="day-keep">
          {rows.length === 0 ? <span>{tPlanner.keep.hint}</span> : null}
          {rows.length > 0 && rest.length === 0 ? <span>{tPlanner.keep.all}</span> : null}
          {rows.length > 0 && rest.length > 0 ? (
            <Button
              variant="primary"
              onClick={() =>
                setChoice({
                  kind: 'rest',
                  date: day.date,
                  keep,
                  rest,
                  later: rest.some((e) => canLater(e.moduleId)),
                  onDone: endDayPick,
                })
              }
            >
              {tPlanner.keep.apply}
            </Button>
          ) : null}
          <Button variant="ghost" onClick={endDayPick}>
            {t.actions.cancel}
          </Button>
        </p>
      );
    }
    return rows.length > 0 ? (
      <SelectionBar count={entries.length} onCancel={endDayPick}>
        <Button onClick={() => setChoice({ kind: 'moveMany', entries, onDone: endDayPick })}>
          {tPlanner.open.moveSelected}
        </Button>
        {doneButton(entries, endDayPick)}
        {(() => {
          const refs = entries.map(topicRefOf).filter((r): r is EntityRef => !!r);
          return refs.length ? (
            <Button variant="secondary" onClick={() => void giveTopic(refs, endDayPick)}>
              {tPlanner.topic.menu}
            </Button>
          ) : null;
        })()}
      </SelectionBar>
    ) : (
      <p className={styles.openActions} data-testid="day-select">
        <Button
          variant="ghost"
          aria-label={tPlanner.open.selectGroup(label)}
          onClick={() => setDayChosen(new Set(day.rows.filter(canMove).map((r) => r.unitId)))}
        >
          {tPlanner.open.selectGroupShort}
        </Button>
        <Button variant="ghost" onClick={endDayPick}>
          {t.actions.cancel}
        </Button>
      </p>
    );
  };
  /**
   * „Plan als Text kopieren“ (use case „Tag kippt“, P3): the days he looks at, from today, as text „Plan einfügen“ reads
   * back (`copyInput` decides what goes in). Nothing is sent anywhere: the text goes to the clipboard on his tap.
   */
  async function copyPlan() {
    const c = tPlanner.copy;
    const toast = useUiStore.getState().toast;
    const from = data?.today ?? today();
    // The days he looks at: the week band, or the grid's four weeks – from today on.
    const to = bandDays?.at(-1)?.date ?? board?.days.at(-1)?.date ?? from;
    const input = copyInput(board?.days ?? [], board?.waiting ?? [], laterList ?? [], { from, to });
    const text = planAsText(input, {
      goal: tPlanner.goal.line,
      day: (date) => `${dayName(date)} ${formatDay(date, 'd.M.')}`,
      fixed: c.fixed,
      week: c.week,
      later: c.later,
      minutes: c.minutes,
    });
    if (!text.trim()) {
      toast(c.empty);
      return;
    }
    try {
      await getPlatform().clipboard.writeText(text);
      // The toast says what is in the text: titles, days, minutes – and fixed times and the goal when they went too.
      const what = c.list([
        c.whatTitles,
        c.whatDays,
        c.whatMinutes,
        ...(input.days.some((d) => d.fixed.length) ? [c.whatFixed] : []),
        // The goal line is the text's first line when it went in.
        ...(input.goal &&
        (text === tPlanner.goal.line(input.goal) ||
          text.startsWith(`${tPlanner.goal.line(input.goal)}\n`))
          ? [c.whatGoal]
          : []),
      ]);
      toast(c.done(`${dayName(to)} ${formatDay(to, 'd.M.')}`, what));
    } catch {
      toast(c.failed);
    }
  }

  /**
   * The goal of the day (P2): „Ziel: Wohnung frei bekommen“ – one quiet line, no figure, no bar. ✕ removes it from every
   * day in view that carries the same goal (the weekend it was set for); „Tag einstellen“ edits it per day.
   */
  const goalLine = (day: BoardDay) => {
    const goal = day.row?.note;
    if (!goal) return null;
    const same = (board?.days ?? []).filter((d) => d.row?.note === goal).map((d) => d.date);
    return (
      <p className={styles.goalLine} data-testid="day-goal">
        <span>{tPlanner.goal.line(goal)}</span>
        <IconButton
          label={tPlanner.goal.removeName(goal)}
          onClick={() => void setGoal(same.length ? same : [day.date], undefined, titles)}
        >
          <Icon name="close" size={16} />
        </IconButton>
      </p>
    );
  };
  /**
   * The day's starting point after „Nur das hier“ (TARGET §2): „Anfangen mit: Wäsche waschen · Fokus starten“ while
   * that thing is still open on that day; one ✕ hides it. Nothing else on the sheet changes.
   */
  const startLine = (day: BoardDay) => {
    const key = startPoints?.[day.date];
    if (!key) return null;
    const row = day.rows.find((r) => r.itemKey === key);
    if (!row) return null;
    return (
      <p className={styles.startPoint} data-testid="start-point">
        <span>
          {tPlanner.keep.start}: <strong>{row.title}</strong>
        </span>
        <Button
          size="sm"
          onClick={() =>
            // A thing with steps starts in step mode (package 5a): no round, the steps are the round.
            hasOpenSteps(row.entry)
              ? void navigate(stepsPath(row.unitId), STEPS_FRESH)
              : void beginPlanFocus({
                  unitId: row.unitId,
                  title: row.title,
                  minutes: row.minutes,
                }).then(() => navigate(planFocusPath(row.unitId)))
          }
        >
          {tPlanner.keep.startFocus}
        </Button>
        <IconButton
          label={tPlanner.keep.startHide}
          onClick={() => void setStartPoint(day.date, undefined)}
        >
          <Icon name="close" size={16} />
        </IconButton>
      </p>
    );
  };
  const pageMenu: RowMenuItem[] = [
    // P1 (planner day room 3): the pass, always reachable from the page's ⋯.
    { id: 'pass', label: tPlanner.pass.title, onSelect: openPass },
    // D3 (package 5): „Tag abschließen“ in today's room, always – until it is closed (D8 opens it again).
    ...(room === now && !dayClosed
      ? [{ id: 'close', label: tPlanner.close.menu, onSelect: () => setCloseOpen(true) }]
      : []),
    // QA 7 P15: no proposal in ⋯ – „Vorschlag ansehen“ stands where something can be distributed (the over-full
    // day, today's foot, „Noch ohne Tag“, the tab „Noch offen“, the week widget).
    // „Auswählen“ (package 5): several things of the shown day onto one day – where something can move.
    ...(tab === 'plan' && shownDay && shownDay.rows.some(canMove)
      ? [
          {
            id: 'select',
            label: tPlanner.open.select,
            onSelect: () => {
              setDayChosen(new Set());
              setKeeping(false);
              setDayPicking(shownDay.date);
              if (sayLine === tPlanner.keep.fromSentence) setSayLine(undefined);
            },
          },
          // „Nur das hier …“ stands in the over line only (QA 7 P5, P15).
        ]
      : []),
    // T3 (package 11): once a topic exists.
    ...(topics.any
      ? [
          {
            id: 'topicFilter',
            label: tPlanner.topic.filterMenu,
            onSelect: () => setChooser({ mode: 'filter' }),
          },
        ]
      : []),
    // „Im Plan zeigen …“ (package 2a, COPY G7): in the room's ⋯ too, so it is reachable when no routine shows yet.
    ...(room && switches && switches.length > 0
      ? [
          {
            id: 'routinesChoose',
            label: tPlanner.routines.choose,
            onSelect: () => setChoosingRoutines(true),
          },
        ]
      : []),
    { id: 'paste', label: tPlanner.paste.menu, onSelect: () => setPasting('') },
    // „Plan als Text kopieren“ (P3): only on his tap, only to the clipboard, only titles, days, minutes and the goal.
    { id: 'copy', label: tPlanner.copy.menu, onSelect: () => void copyPlan() },
    // „Mit KI planen …“: a new chat with the plan attached; nothing is sent before the chat's own preview. Not while
    // „KI abschalten“ is on.
    ...(aiOn && states?.chat
      ? [
          {
            id: 'ai',
            label: tPlanner.chatAi.menu,
            onSelect: () => void navigate('/chat?attach=planner'),
          },
        ]
      : []),
    // „Woche prüfen“ belongs to the overview; „Tage einteilen“ only as the first start (empty state, welcome card).
    ...(room
      ? []
      : [{ id: 'check', label: tPlanner.check.title, onSelect: () => setChecking(true) }]),
  ];
  // The page's ⋯: in the head's title row on the desktop; on the phone (no action in the module head) beside the
  // sheet's day title.
  const pageMenuButton = (
    <RowMenu
      label={tPlanner.head.menu}
      items={pageMenu}
      open={menuOpen}
      onOpenChange={setMenuOpen}
    />
  );
  const shownDate = shownDay?.date;

  /** The overview's view in the URL (`week`, `span`, `at`): replaced in place, nothing is written. */
  function setView(next: { week?: string; span4?: boolean; at?: string | null }) {
    setParams(
      (p) => {
        const q = new URLSearchParams(p);
        if (next.week) q.set('week', next.week);
        if (next.span4 === true) q.set('span', '4');
        if (next.span4 === false) q.delete('span');
        if (next.at) q.set('at', next.at);
        if (next.at === null) q.delete('at');
        return q;
      },
      // In place: the level state (`room.ts`) stays with the entry.
      { replace: true, state: location.state },
    );
  }
  const setWeekStart = (week: string) => setView({ week });

  /**
   * The room of a day (`Tag öffnen`, a picked tile, a row of the overview). Two levels at most: an overview opened from
   * this very day's room goes back to it; otherwise a new entry, so „back“ returns to the week.
   */
  const openDay = (date: string, item?: string) => {
    if (popsToDay(location.state, date, item)) return void navigate(-1);
    // Only an entry opened from the overview carries its level; from a room (a toast's „Anzeigen“) a plain push.
    void navigate(
      `/planner${roomSearch(date, item)}`,
      room
        ? {}
        : {
            state: {
              plannerUp: 'overview',
              day: date,
              ...(grid ? { span4: true as const } : {}),
            } satisfies LevelState,
          },
    );
  };
  /** A day of the room's head (previous / next, „Heute“): in place – the history keeps the way in and its level. */
  const goDay = (date: string) =>
    void navigate(`/planner${roomSearch(date)}`, { replace: true, state: location.state });
  /**
   * „Woche“ / „4 Wochen“ of the view switch (and Esc, W): back up when the room was opened from that view of this day,
   * else the week (or the four weeks) above it.
   */
  const toWeek = (date: string, span4 = false) => {
    if (popsToWeek(location.state, date, span4)) return void navigate(-1);
    void navigate(`/planner${overviewSearch(date, now, span4)}`, {
      state: { plannerUp: 'room', day: date } satisfies LevelState,
    });
  };
  /**
   * „Heute“ (always shown, key H) keeps the view (QA 8 H8): in the week or the four weeks the band goes to this week and
   * picks today – the week stays a week; in another day's room today in place, like ‹ ›; in today's room the focus goes
   * to its date (nothing moves).
   */
  const goToday = () => {
    if (!room) return setView({ week: thisWeek, at: now });
    if (room !== now) return goDay(now);
    titleRef.current?.focus({ preventScroll: true });
  };

  /**
   * A tile (or a swipe) picks the day: `&at=` in the URL, said in the status line. A tap on the tile that is picked
   * already opens its room („Tag öffnen“, A11Y: Enter on a day opens the room).
   */
  function pick(date: string, fromTile = false) {
    if (!data) return;
    // A passed day (the grid shows this week's Monday on): what is open there is in the tab „Noch offen“.
    if (date < data.today) {
      setParams(
        (p) => {
          const q = new URLSearchParams(p);
          q.set('tab', 'open');
          return q;
        },
        { replace: true, state: location.state },
      );
      return;
    }
    const day = days?.find((d) => d.date === date);
    if (!day) return;
    if (fromTile && shownDay?.date === date) {
      openDay(date);
      return;
    }
    // The band follows the picked day past its end (a swipe): the week it lies in, lined up from the band's start.
    // The grid stays put – a day does not move under the hand; the band lines up when the week view returns.
    setView({
      at: date,
      ...(!grid && (date < start || date > addDaysStr(start, SPAN - 1))
        ? { week: weekOf(date) }
        : {}),
    });
    setStatus(tileName(day, days?.[1]?.date === date));
  }

  /** „4 Wochen“ on and off; back in the week view the band shows the week of the day picked in the grid. */
  function toggleGrid() {
    setView({
      span4: !grid,
      ...(grid &&
      pickedDay &&
      pickedDay >= now &&
      (pickedDay < start || pickedDay > addDaysStr(start, SPAN - 1))
        ? { week: weekOf(pickedDay) }
        : {}),
    });
  }

  /** ‹ › of the band (a week) or of the grid (four weeks); never before today's week. */
  function page(dir: 1 | -1) {
    const step = grid ? GRID_DAYS : SPAN;
    const next = addDaysStr(start, dir * step);
    setWeekStart(next < thisWeek ? thisWeek : next);
  }
  // QA 7 P21: the four weeks' head names both months („30. Nov. – 27. Dez.“), the weekday says nothing there.
  const bandRange = bandDays?.length
    ? tPlanner.board.range(
        formatDay(bandDays[0]!.date, 'd. MMM'),
        formatDay(bandDays.at(-1)!.date, 'd. MMM'),
      )
    : '';
  // The band's row (direction A): „KW 47“ (the grid: its four weeks, with ‹ ›). The view and „Heute“ are the switch
  // above it (`levelBar`). In the week view ‹ › stand at the band's ends.
  const canPrev = start > thisWeek;
  // The week's title (two levels: it says where you are, in the type of the room's date): „KW 50 · 7.–13. Dezember“;
  // the grid keeps its range.
  const weekTitle = bandDays?.length
    ? `${tPlanner.board.weekNo(isoWeekOf(addDaysStr(start, SPAN - 1)))} · ${dateTimeFormat({
        day: 'numeric',
        month: 'long',
        timeZone: 'UTC',
      }).formatRange(
        new Date(`${bandDays[0]!.date}T00:00:00Z`),
        new Date(`${bandDays.at(-1)!.date}T00:00:00Z`),
      )}`
    : tPlanner.board.weekNo(isoWeekOf(addDaysStr(start, SPAN - 1)));
  // The grid, and the phone's week (its tiles need the band's whole width): ‹ › beside the label, 44 px each. On the
  // phone › stands in this week too (QA 8 H8); ‹ only where an earlier week can be shown (never before today's week).
  const bandRow = (
    <div className={styles.bandRow} data-testid="band-row">
      {(grid || phone) && canPrev ? (
        <IconButton
          className={styles.bandControl}
          label={grid ? tPlanner.board.gridPrev : tPlanner.board.prev}
          onClick={() => page(-1)}
        >
          <Icon name="chevronLeft" size={16} />
        </IconButton>
      ) : phone && !grid ? (
        // This week: no earlier week to show – an empty spot of the same size, so › and the title stay put.
        <span className={styles.bandControl} aria-hidden="true" />
      ) : null}
      <span className={styles.bandLabel}>{grid ? bandRange : weekTitle}</span>
      {grid || phone ? (
        <IconButton
          className={styles.bandControl}
          label={grid ? tPlanner.board.gridNext : tPlanner.board.next}
          onClick={() => page(1)}
        >
          <Icon name="chevronRight" size={16} />
        </IconButton>
      ) : null}
    </div>
  );

  // The view switch (two levels, one place): „Tag | Woche | 4 Wochen“ and „Heute“ head the column in the room and in
  // the overview alike – the same row, the same spot, on the phone too. ‹ › of the room and the band stay where they are.
  const levelValue: 'day' | 'week' | 'grid' = room ? 'day' : grid ? 'grid' : 'week';
  /** A view of the switch: the room of the shown day (today when that day has passed), the week or the four weeks. */
  const toLevel = (next: 'day' | 'week' | 'grid') => {
    if (next === levelValue) return;
    if (next === 'day') return openDay(shownDay && shownDay.date >= now ? shownDay.date : now);
    if (room) return toWeek(room, next === 'grid');
    toggleGrid();
  };
  const levelBar = (
    <div className={styles.levelBar} data-testid="level-bar">
      <span className={styles.bandSwitch} data-testid="grid-switch">
        <Segmented
          label={tPlanner.level.label}
          value={levelValue}
          options={[
            { value: 'day', label: tPlanner.level.day, testId: 'to-day' },
            { value: 'week', label: tPlanner.board.weekView, testId: 'to-week' },
            { value: 'grid', label: tPlanner.board.gridView },
          ]}
          onChange={toLevel}
        />
      </span>
      <Button
        variant="ghost"
        className={styles.levelToday}
        data-testid="go-today"
        aria-current={room === now ? 'date' : undefined}
        onClick={goToday}
      >
        {tPlanner.level.today}
      </Button>
    </div>
  );

  // „Danach“ is folded on the phone and open on the desktop until the user says otherwise (device-local).
  const thenOpen = thenStored ?? !phone;

  // Things laid on a day the board does not show yet have a day – they get their own small group, not „Noch ohne Tag“.
  const noDay = waiting.filter((w) => w.reason !== 'later');
  const laidLater = waiting.filter((w) => w.reason === 'later');
  // „Vorschlag: Do · Frist Fr“ (CONCEPT §2): things without a day that carry a deadline get a day proposed by one dry
  // run over all of them – computed here, never stored; two chips never claim the same room.
  // A ToDo date still ahead gets its own chip („In ToDos“): such a thing takes no room in the proposal either.
  const todoAhead = (w: (typeof waiting)[number]) =>
    !!w.todoDate && data !== undefined && w.todoDate >= data.today;
  const chipKeys = waiting
    .filter(
      (w) =>
        w.reason !== 'later' && w.reason !== 'excluded' && w.hardDue && w.entry && !todoAhead(w),
    )
    .map((w) => w.itemKey)
    .sort();
  // „Neues automatisch vorschlagen“ (package 6): things without a deadline and without a ToDo date get a chip too,
  // proposed after every deadline thing (a deadline chip's day never changes by the switch).
  const laterKeys = data?.settings.suggestNew
    ? waiting
        .filter(
          (w) =>
            w.reason !== 'later' &&
            w.reason !== 'excluded' &&
            !w.hardDue &&
            !w.todoDate &&
            w.entry &&
            w.of === 1,
        )
        .map((w) => w.itemKey)
        .sort()
    : [];
  const chipSig = data
    ? JSON.stringify([
        data.today,
        chipKeys,
        laterKeys,
        waiting.map((w) => [
          w.itemKey,
          w.hardDue,
          w.minutes,
          w.item?.priority ?? w.entry?.priority,
          w.entry?.earliest,
          w.item?.part,
        ]),
        data.settings,
        board?.days.map((d) => [d.date, d.usable, d.rows.map((r) => [r.unitId, r.minutes])]),
      ])
    : '';
  const [proposals, setProposals] = useState<{ sig: string; days: Record<string, string> }>();
  useEffect(() => {
    if (!chipSig || chipKeys.length + laterKeys.length === 0) return;
    let live = true;
    void proposeUser(chipKeys, laterKeys)
      .catch(() => ({}))
      .then((days) => {
        if (live) setProposals({ sig: chipSig, days });
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `chipSig` holds the keys and the days they depend on
  }, [chipSig]);
  const chipOf = (w: (typeof waiting)[number]) => {
    const e = w.entry;
    if (!e) return undefined;
    // Only a proposal for the plan as it is now (a stale one could lay the thing on a day that filled up since).
    // A date the person set in ToDos comes first: its chip, never a proposal over it.
    const proposed =
      (w.hardDue ? !todoAhead(w) : laterKeys.includes(w.itemKey)) && proposals?.sig === chipSig
        ? proposals.days[w.itemKey]
        : undefined;
    if (proposed)
      return (
        <span className={styles.hintRow} data-testid="proposal-chip">
          <span>
            {w.hardDue
              ? tPlanner.chips.proposalDue(dayName(proposed), dayName(w.hardDue))
              : tPlanner.chips.proposal(dayName(proposed))}
          </span>
          <button
            type="button"
            className={styles.textLink}
            aria-label={tPlanner.chips.takeName(w.title, dayName(proposed))}
            onClick={() => void layHere(e, proposed, titles)}
          >
            {tPlanner.chips.take}
          </button>
        </span>
      );
    if (w.todoDate) {
      const when = `${dayName(w.todoDate)} ${formatDay(w.todoDate, 'd.')}`;
      const ahead = data !== undefined && w.todoDate >= data.today;
      return (
        <span className={styles.hintRow} data-testid="todo-chip">
          <span>{tPlanner.chips.inTodos(when)}</span>
          {ahead ? (
            <button
              type="button"
              className={styles.textLink}
              aria-label={tPlanner.chips.placeName(w.title, when)}
              onClick={() => void layHere(e, w.todoDate!, titles)}
            >
              {tPlanner.chips.place}
            </button>
          ) : null}
        </span>
      );
    }
    return undefined;
  };
  /** A thing „Woche vorschlagen“ can give a day: listed by a source, not left out, not laid on a later day. */
  const proposable = (w: (typeof waiting)[number]) =>
    !!w.entry && w.reason !== 'excluded' && w.reason !== 'later';
  // „Auswählen“ in „Noch ohne Tag“ (QA 7 P18): several things onto one day in one move, one undo – as in „Noch offen“.
  // Only things a source lists can be chosen (a row without an entry has nothing to move).
  const waitChosen = noDay.filter((w) => !!w.entry && waitSelected.has(w.unitId));
  const waitEntries = [...new Map(waitChosen.map((w) => [w.itemKey, w.entry!] as const)).values()];
  const endWaitSelection = () => {
    setWaitSelecting(false);
    setWaitSelected(new Set());
  };
  const waitSelectBar = waitSelecting ? (
    waitChosen.length > 0 ? (
      <SelectionBar count={waitEntries.length} onCancel={endWaitSelection}>
        <Button
          onClick={() =>
            setChoice({ kind: 'moveMany', entries: waitEntries, onDone: endWaitSelection })
          }
        >
          {tPlanner.open.moveSelected}
        </Button>
      </SelectionBar>
    ) : (
      <p className={styles.openActions}>
        <Button variant="ghost" onClick={endWaitSelection}>
          {t.actions.cancel}
        </Button>
      </p>
    )
  ) : null;
  const waitSelect =
    !waitSelecting && noDay.filter((w) => !!w.entry).length > 1 ? (
      <button
        type="button"
        className={styles.textLink}
        data-testid="wait-select"
        aria-label={t.planner.wait.selectName}
        onClick={() => {
          openRow.close();
          setWaitSelecting(true);
        }}
      >
        {tPlanner.open.select}
      </button>
    ) : null;
  const waitRows = (list: typeof waiting, selectable = false) => (
    <ItemList>
      {list.map((w) => {
        const reason =
          w.reason === 'excluded'
            ? t.planner.row.excludedState
            : w.reason === 'later'
              ? t.planner.wait.later(`${dayName(w.date!)} ${formatDay(w.date!, 'd.M.')}`)
              : explainWait({ reason: w.reason, bumpedBy: w.bumpedBy }, nameOf);
        const menu = rowMenu(w, undefined, reason);
        return (
          <WaitRow
            key={w.unitId}
            row={w}
            reason={reason}
            why={why === w.unitId}
            menu={menu}
            chip={chipOf(w)}
            draggable={mover(w, menu)}
            {...(selectable && waitSelecting
              ? w.entry
                ? {
                    select: {
                      selected: waitSelected.has(w.unitId),
                      onChange: (on: boolean) =>
                        setWaitSelected((cur) => {
                          const next = new Set(cur);
                          if (on) next.add(w.unitId);
                          else next.delete(w.unitId);
                          return next;
                        }),
                    },
                  }
                : {}
              : { expand: expandOf(w.unitId, w.entry) })}
          />
        );
      })}
    </ItemList>
  );
  // „Von Mo, Di ist noch etwas offen.“ – one calm line on top of today's sheet (inside its card, direction A), never a
  // count (CONCEPT §3).
  const openLineNode =
    shownDay?.isToday && openRows.length > 0 && focus.openLine ? (
      <p className={styles.openLine} data-testid="open-line">
        <span>{openLineText(openRows)}</span>
        <button
          type="button"
          className={styles.textLink}
          onClick={() =>
            setParams(
              (p) => {
                const q = new URLSearchParams(p);
                q.set('tab', 'open');
                return q;
              },
              { replace: true, state: location.state },
            )
          }
        >
          {tPlanner.open.show}
        </button>
      </p>
    ) : null;
  const suggestWeek = (
    <button
      type="button"
      className={styles.textLink}
      data-testid="suggest-week"
      aria-label={t.planner.wait.suggestName}
      onClick={() => void showPreview([{ op: 'replan', reshuffle: false }])}
    >
      {tPlanner.suggest.look}
    </button>
  );
  const laterRows = laterList ?? [];
  const dueToday = data ? dueByToday(noDay, data.today) : 0;
  // The room shows „Noch ohne Tag“ only (QA 7 P15); the groups of later things stay the overview's.
  const waitingBlock = (room ? noDay.length > 0 : waiting.length > 0 || laterRows.length > 0) ? (
    <div className={styles.waiting}>
      {/* „Woche vorschlagen“ (package 6): reachable with the group folded – a dumped pile is two taps from its days
            (the link, then „Übernehmen“ in the preview); nothing moves before that. On the phone the link stands
            inside the open group (the page keeps its height, planner-hub M-3). */}
      {!phone && noDay.some(proposable) ? (
        <p className={styles.waitSuggest}>{suggestWeek}</p>
      ) : null}
      <GroupedList
        listId="planner"
        groups={[
          ...(noDay.length
            ? [
                {
                  // Folded by default (Q4 a); a new id, so an old „closed“ choice is not read as „open“.
                  id: 'wait',
                  defaultClosed: true,
                  label: t.planner.wait.title,
                  count: noDay.length,
                  // „Nichts davon muss heute sein“ only while nothing in it is due today or earlier (QA 8 H2).
                  detail: dueToday > 0 ? t.planner.wait.due(dueToday) : t.planner.wait.calm,
                  // The overload figure once the group is open: neutral text, no tone (CONCEPT §7); on the phone
                  // „Woche vorschlagen“ beside it (the phone's page keeps its height).
                  ...(overflow > 0 || (phone && noDay.some(proposable)) || waitSelect
                    ? {
                        action: (
                          <span className={styles.waitActions}>
                            {overflow > 0 ? (
                              <p className={styles.reason} data-testid="planner-overload">
                                {overloadText(overflow)}
                              </p>
                            ) : null}
                            {phone && noDay.some(proposable) ? suggestWeek : null}
                            {waitSelect}
                          </span>
                        ),
                      }
                    : {}),
                  children: (
                    <>
                      {/* P5 (package 2): one quiet offer under the group's head, money before mail. */}
                      {data?.pileOffer ? (
                        <PileOffer
                          key={data.pileOffer.area}
                          area={data.pileOffer.area}
                          n={data.pileOffer.n}
                        />
                      ) : null}
                      {waitSelectBar}
                      {waitRows(noDay, true)}
                    </>
                  ),
                },
              ]
            : []),
          ...(laidLater.length && !room
            ? [
                {
                  id: 'later',
                  defaultClosed: true,
                  label: t.planner.wait.laterTitle,
                  count: laidLater.length,
                  children: waitRows(laidLater),
                },
              ]
            : []),
          // „Nächste Wochen“ (use case „Tag kippt“): kept for later, not crossed out; back only by his tap.
          ...(laterRows.length && !room
            ? [
                {
                  id: 'nextWeeks',
                  defaultClosed: true,
                  label: tPlanner.keep.laterGroup,
                  count: laterRows.length,
                  detail: tPlanner.keep.laterHint,
                  children: (
                    <ul className={styles.laterList} data-testid="planner-later">
                      {laterRows.map((e) => (
                        <li key={`${e.moduleId}:${e.id}`}>
                          <span>{e.title}</span>
                          <button
                            type="button"
                            className={styles.textLink}
                            aria-label={tPlanner.keep.backName(e.title)}
                            onClick={() => void bringBack(e, titles)}
                          >
                            {tPlanner.keep.back}
                          </button>
                        </li>
                      ))}
                    </ul>
                  ),
                },
              ]
            : []),
        ]}
      />
    </div>
  ) : null;

  const previewNode = pending ? (
    <PlanPreview
      data={pending.data}
      nameOf={nameOf}
      busy={busy}
      onApply={() => void apply()}
      onDiscard={discard}
      // QA 7 P11: the four weeks after the plan's days, where there is room again.
      {...(data
        ? {
            onLater: () => {
              discard();
              setView({
                span4: true,
                week: weekOf(addDaysStr(now, Number(data.settings.horizonDays))),
              });
            },
          }
        : {})}
      onSplit={(key) =>
        void showPreview([...pending.ops, { op: 'split', key }], pending.fromField, pending.local)
      }
      // A proposal is looked at, then taken or left („Lassen“); a sentence's preview is discarded.
      {...(pending.fromField ? {} : { discardLabel: tPlanner.suggest.leave })}
    />
  ) : null;
  const previewAbove = previewUp ? <div ref={previewRef}>{previewNode}</div> : null;

  // What the planner understood, or asks back: right under the field it answers (on the phone, where the page has
  // no field, at the top of the column).
  const answer = (
    <div ref={answerRef}>
      {sayLine ? (
        <p className={styles.say} role="status" data-testid="plan-say">
          {sayLine}
        </p>
      ) : null}
      {ask ? (
        <div className={styles.say} role="group" aria-label={tPlanner.say.askLabel}>
          <span>{tPlanner.say.ask(ask.options[0]!.title, ask.options[1]!.title)}</span>
          {ask.options.map((o) => (
            <Button key={o.key} size="sm" onClick={() => void showPreview(ask.ops(o.key), true)}>
              {o.title}
            </Button>
          ))}
        </div>
      ) : null}
      {pending && !previewUp ? previewNode : null}
    </div>
  );

  // The one field: first in the column on the desktop, in the plus's sheet on the phone (QA 7 P6).
  const capture = (inDialog: boolean) => (
    <Capture
      value={text}
      onChange={(value) => {
        setText(value);
        setAddError(false);
      }}
      onSubmit={(e) => void add(e)}
      reading={reading}
      preview={kindReading}
      onAsTask={() => {
        // K3: this entry is a plain ToDo; the line is gone for it.
        setPlainFor(text);
        // A plain ToDo: the local model never reads it as an instruction either.
        declinedRef.current = text.trim();
        void add(undefined, { plain: true });
      }}
      quietSubmit={!!pending}
      {...(lead || topicChip
        ? {
            lead: {
              // A2 first, then T11 (hand-off 00 „One slot, an order“).
              chip: (struckFor?: string) => (
                <>
                  {lead ? (
                    <LeadChip
                      lead={lead}
                      today={data?.today ?? today()}
                      onChange={setLead}
                      onRemove={() => {
                        setLead(undefined);
                        addRef.current?.querySelector('input')?.focus({ preventScroll: true });
                      }}
                      {...(struckFor ? { struckFor } : {})}
                    />
                  ) : null}
                  {topicChip ? (
                    <TopicLeadChip
                      title={topicChip.title}
                      onRemove={() => {
                        setTopicChipOff(topicChip.id);
                        addRef.current?.querySelector('input')?.focus({ preventScroll: true });
                      }}
                      {...(struckFor ? { struckFor } : {})}
                    />
                  ) : null}
                </>
              ),
              // Backspace in the empty field: the last chip goes.
              onRemove: () => (topicChip ? setTopicChipOff(topicChip.id) : setLead(undefined)),
            },
          }
        : {})}
      error={addError}
      focusOnOpen={inDialog}
      // In the sheet the dialog's title says the label.
      labelHidden={inDialog}
      // The examples help the first entries; once the week holds things they step back (package 4: the band's row
      // keeps the page's stimulus budget). In the sheet they make room for the lines entered there.
      examples={inDialog ? sheetLog.length === 0 : nothingPlanned}
      formRef={addRef}
      onPastePlan={(pasted) => {
        if (!looksLikePlan(pasted)) return false;
        if (inDialog) setCapturing(false);
        setPasting(pasted);
        return true;
      }}
    />
  );

  // What the sheet says while its day holds nothing: the one empty state of a board without things, else a line.
  const firstFull = week ? firstDayWithRows(week) : undefined;
  // T6 (package 11): the shown topic has nothing in the plan – one line; „Alles zeigen“ stands in the head only.
  const emptySheet =
    topics.filter && topicCount === 0 ? (
      <p className={styles.emptyDay} data-testid="planner-topic-empty">
        {tPlanner.topic.empty}
      </p>
    ) : boardEmpty ? (
      <EmptyState
        title={tPlanner.empty}
        testId="planner-empty"
        motif={<SignatureMark id="weekBars" size={64} />}
      >
        <p className={styles.emptyNext}>{phone ? tPlanner.emptyNextPhone : tPlanner.emptyNext}</p>
        {/* Its one action (TARGET F1): the three-step sheet. Secondary: „Eintragen“ stays the page's one filled button. */}
        <Button onClick={() => setSettingUp(true)} data-testid="planner-days-setup">
          {tPlanner.daySetup.open}
        </Button>
      </EmptyState>
    ) : (
      <p className={styles.emptyDay} data-testid="planner-empty-day">
        {shownDay?.isToday && firstFull
          ? tPlanner.sheet.dayOffNext(formatDay(firstFull.date, 'EEEE'))
          : nothingPlanned && openCount > 0 && !(shownDay?.isToday && focus.openLine)
            ? // Everything he had lies on passed days: say where it is (the tab), not that nothing is there – unless
              // the line over today's sheet says it already.
              tPlanner.sheet.onlyOpen
            : nothingPlanned && waiting.some((w) => w.reason === 'no-day')
              ? // Nothing lies on a day yet, things wait without one: name the one next step (also beside late
                // money – „only the invoices are open“ would be untrue).
                tPlanner.sheet.noDayNext
              : nothingPlanned && late.length > 0
                ? late.every((r) => r.entry?.kind === 'invoice')
                  ? tPlanner.sheet.onlyLate
                  : tPlanner.sheet.onlyLateThings
                : tPlanner.sheet.emptyDay}
      </p>
    );

  // „Frist vorbei“ is the first card of the context column where there is one (wide); elsewhere it is one row
  // above the day's sheet.
  // „Nächste Fristen“ (R2): a card of the context – beside the sheet on a wide page, under it on the phone (QA 7 P10).
  // The room's own column holds its day's appointments (LOOK §1 „Feste Zeiten“): no context column beside it.
  const contextDays = room ? undefined : viewWeek;
  // QA 7 P10: the deadlines from today over the days the board reads (not only the week in view: a thing waiting
  // without a day and due next week is named too), on every width; the room names the nearest in a hint line.
  const fromToday = days?.filter((d) => d.date >= (data?.today ?? now));
  const deadlines = fromToday && !room ? nextDeadlinesOf(fromToday, waiting) : [];
  const roomDeadline =
    room && fromToday
      ? nextDeadlinesOf(
          fromToday.filter((d) => d.date <= addDaysStr(data?.today ?? now, DEADLINE_HINT_DAYS - 1)),
          waiting,
          NEXT_DEADLINES_ALL,
        ).find((d) => !shownDay?.rows.some((r) => r.itemKey === d.itemKey))
      : undefined;
  const context = contextDays ? (
    <Context
      days={contextDays}
      before={wide && !room ? <LateGroup rows={late} renderRow={renderLate} /> : undefined}
      deadlines={deadlines}
    />
  ) : null;
  // Direction A: „Noch ohne Tag“ lies in the day's sheet; beside it stand appointments and deadlines.
  const hasBeside =
    !!contextDays && (appointmentsOf(contextDays).length > 0 || deadlines.length > 0);
  const hasContext = hasBeside || (wide && !room && late.length > 0);

  /** The muted rows „In ToDos: Do · Hierher legen“ of a day (never counted). */
  const dayHints = (day: BoardDay) =>
    day.hints?.length ? (
      <ItemList label={tPlanner.chips.todoList}>
        {day.hints.map((h) => (
          <TodoHintRow
            key={h.itemKey}
            title={h.title}
            date={h.date}
            onPlace={() => void layHere(h.entry, h.date, titles)}
          />
        ))}
      </ItemList>
    ) : undefined;

  /** „Tag öffnen“ in the overview's day head (a day of today or later; a passed day has no room). */
  const openDayButton = (day: BoardDay) => (
    // The way in (two levels): visibly a button on a tone step, never the filled one („Einplanen“ stays that).
    <Button
      variant="ghost"
      className={styles.openDay}
      data-testid="open-day"
      onClick={() => openDay(day.date)}
    >
      {tPlanner.room.openDay}
      <Icon name="chevronRight" size={18} />
    </Button>
  );

  /**
   * A row of the overview is a link into its day's room (`ThingRow`'s `overview.to`): a plain click goes through
   * `openDay`, so the room's entry carries its level (`room.ts`). A click with a modifier, the middle button or the
   * link's own menu („in neuem Tab“) stay the link's.
   */
  const onOverviewClick = (e: MouseEvent<HTMLDivElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
      return;
    const link = e.target instanceof Element ? e.target.closest('a[href]') : null;
    if (!(link instanceof HTMLAnchorElement) || link.target) return;
    const url = new URL(link.href);
    const date = url.searchParams.get('day');
    if (url.origin !== window.location.origin || !url.pathname.endsWith('/planner') || !date)
      return;
    e.preventDefault();
    openDay(date, url.searchParams.get('item') ?? undefined);
  };

  // Two levels (week above, the day inside it): a change of the level lets its content arrive from the side it lies on –
  // into the day from the right, back up to the week from the left (`data-arrive` on the column, CSS on its children;
  // the field never moves). Set for the arrival only and cleared when it ends, so nothing mounted later, no other day
  // of the room and no data update animates; transform and opacity only, off with reduced motion (CSS).
  const levelKind = room ? 'room' : overview ? 'overview' : undefined;
  const [level, setLevel] = useState<{ kind?: string; arrive?: 'day' | 'week' }>({
    kind: levelKind,
  });
  if (levelKind && level.kind !== levelKind)
    setLevel({
      kind: levelKind,
      ...(level.kind !== undefined && !motionReduced() ? { arrive: room ? 'day' : 'week' } : {}),
    });
  const endArrival = (e: AnimationEvent<HTMLDivElement>) => {
    if (level.arrive && e.animationName.includes('levelIn')) setLevel({ kind: level.kind });
  };
  // Also over after its duration (`--dur`, 200 ms, with room to spare): a part that never arrived (another tab, not
  // drawn yet) does not leave the mark for later mounts.
  useEffect(() => {
    if (!level.arrive) return;
    const done = setTimeout(() => setLevel((l) => ({ kind: l.kind })), 300);
    return () => clearTimeout(done);
  }, [level.arrive]);

  // A mode change (room ⇄ overview, another day of the room) moves the focus to the day's heading and says the mode
  // once – never on arrival (the field keeps its first focus), never to the top of the app (A11Y „Structure“).
  const titleRef = useRef<HTMLHeadingElement>(null);
  const modeKey =
    mode.kind === 'room' ? `room:${mode.date}` : mode.kind === 'overview' ? 'overview' : undefined;
  const lastMode = useRef<string | undefined>(undefined);
  const focusTitle = useRef(false);
  useEffect(() => {
    if (!modeKey) return;
    const was = lastMode.current;
    lastMode.current = modeKey;
    if (was === undefined || was === modeKey) return;
    // A row to reveal (`?item=`, a row of the overview) takes the focus itself (A11Y „Focus after an action“).
    focusTitle.current = !params.get('item') && !lookFor.current;
    const range = bandDays?.[0]?.date ?? start;
    setStatus(
      room
        ? tPlanner.room.saidDay(formatDay(room, 'EEEE, d. MMMM'))
        : tPlanner.room.saidWeek(formatDay(range, 'd. MMMM')),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- said once per change of the mode, not per render
  }, [modeKey]);
  useEffect(() => {
    if (!focusTitle.current || !shownDay) return;
    // Once the day is drawn: its heading (a passed day of the overview has none to take it – the focus stays).
    focusTitle.current = false;
    titleRef.current?.focus({ preventScroll: false });
  });

  // The round in the room (package 1b; hand-off 01b): at its row of the shown day, in place of the row's actions.
  // Today's plan rest (QA 8 H3) stands in the room too: its next step may be one of them.
  const dayRows = room && shownDay ? [...shownDay.rows, ...(shownDay.rest ?? [])] : [];
  const rowOf = (unitId: string | undefined) =>
    unitId ? dayRows.find((r) => r.unitId === unitId) : undefined;
  const roomOpenRows = room && shownDay ? roomParts(shownDay) : undefined;
  const roundRow = session
    ? [roomOpenRows?.next, ...(roomOpenRows?.later ?? [])].find((r) => r?.unitId === session.taskId)
    : undefined;
  const roundShown = !!roundRow && foldedIn !== room;
  /** The round's title: a thing in parts names its part. */
  const roundTitle = (row: BoardRow) =>
    row.of > 1 ? `${row.title} · ${t.planner.row.part(row.k + 1, row.of)}` : row.title;
  function askAt(unitId: string, minutes: number) {
    setAskMinutes(minutes);
    setAskUnit(unitId);
  }
  // A `run` waits for its row: starts the round (a later day only shows one that runs), opens „Los“, or asks first.
  useEffect(() => {
    const want = pendingRun.current;
    if (!want || !room || !shownDay || session === undefined) return;
    pendingRun.current = undefined;
    const { key } = splitUnit(want.unitId);
    const row = rowOf(want.unitId) ?? dayRows.find((r) => r.itemKey === key && !r.fixed);
    const reopenable = !!row?.entry && hasOpenSteps(row.entry) && shownDay.isToday;
    if (want.reopen && !reopenable) return dropSteps();
    if (!row?.entry || isDayBound(row.entry)) return;
    if (want.step && hasOpenSteps(row.entry)) {
      if (shownDay.isToday) openSteps(row.unitId, want.fresh);
      return;
    }
    if (session && session.taskId !== row.unitId) {
      if (shownDay.isToday) askAt(row.unitId, row.minutes);
      return;
    }
    if (!session && !shownDay.isToday) return;
    const unit = { unitId: row.unitId, title: roundTitle(row), minutes: row.minutes };
    void beginPlanFocus(unit).then((ok) => ok && setRoundOpen(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- acts once per `run`, when the room's day and the round are read
  }, [room, shownDay, session]);
  /** „Anfangen · 5 Min“: the minimum round; another one running asks first. */
  const startShort = (row: BoardRow) => {
    if (session && session.taskId !== row.unitId) return askAt(row.unitId, 5);
    void beginPlanFocus({ unitId: row.unitId, title: roundTitle(row), minutes: 5 }).then(
      (ok) => ok && setRoundOpen(true),
    );
  };
  /** The stage goes; the focus returns to its row (S5: a tick moves it to the row that takes the place). */
  const closeStage = (done = false) => {
    const row = rowOf(stepUnit) ?? rowOf(askUnit) ?? roundRow;
    if (row) refocus.current = { itemKey: row.itemKey, done };
    setRoundOpen(false);
    setStepUnit(undefined);
    setAskUnit(undefined);
    if (stepUnit) dropSteps();
  };
  useEffect(() => {
    const want = refocus.current;
    if (!want) return;
    const rows = [
      ...document.querySelectorAll<HTMLElement>(
        '[data-testid="room-next"] [data-row-key], [data-testid="room-later"] [data-row-key]',
      ),
    ];
    const target = want.done
      ? rows.find((r) => r.getAttribute('data-row-key') !== want.itemKey)
      : rows.find((r) => r.getAttribute('data-row-key') === want.itemKey);
    // A tick waits for its row to leave; with no row left the day's heading takes the focus.
    if (want.done && rows.some((r) => r.getAttribute('data-row-key') === want.itemKey)) return;
    refocus.current = undefined;
    const to = target?.querySelector<HTMLElement>('[data-row]') ?? titleRef.current;
    to?.focus({ preventScroll: true });
  });
  const stageRow = rowOf(stepUnit) ?? rowOf(askUnit) ?? (roundShown ? roundRow : undefined);
  const roomStage =
    stageRow && data
      ? {
          unitId: stageRow.unitId,
          node:
            stepUnit === stageRow.unitId && stageRow.entry ? (
              <StepStage
                key={stageRow.unitId}
                inline
                fresh={stepFresh}
                entry={stageRow.entry}
                unitId={stageRow.unitId}
                title={stageRow.title}
                titles={data.titles}
                header={null}
                onClose={() => closeStage()}
              />
            ) : (
              <RoundStage
                unitId={stageRow.unitId}
                title={roundTitle(stageRow)}
                {...(stageRow.entry ? { entry: stageRow.entry } : {})}
                titles={data.titles}
                session={session ?? null}
                minutes={
                  askUnit === stageRow.unitId ? (askMinutes ?? stageRow.minutes) : stageRow.minutes
                }
                onEnded={(done) => closeStage(done)}
                onCollapse={() => closeStage()}
                onKeep={() => {
                  // S1: keep the running round – the choice goes; a round of this day shows on its row.
                  closeStage();
                  // The kept round's view takes the focus itself (its first button).
                  refocus.current = undefined;
                  if (roundRow) setRoundOpen(true);
                  else if (session) void navigate(session.path ?? '/planner');
                }}
              />
            ),
        }
      : undefined;
  // The room's keys (A11Y „Keyboard“): `]` next day, `[` previous day (not on today), Esc back to the overview once
  // nothing else is open (a menu, a dialog, an open row close first). Never while the focus is in a text field.
  useEffect(() => {
    if (!room) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (!singleKeyAllowed(e)) return; // W, H, [ ] off with the app's single-character shortcuts
      const at = e.target instanceof HTMLElement ? e.target : null;
      if (at?.closest('input, textarea, select, [contenteditable="true"]')) return;
      // A native `<dialog>` (the chooser, a sheet) has no role attribute: it counts as open too.
      if (
        document.querySelector('dialog[open], [role="dialog"], [role="menu"], [role="alertdialog"]')
      )
        return;
      if (e.key === ']') {
        e.preventDefault();
        goDay(addDaysStr(room, 1));
      } else if (e.key === '[' && room > now) {
        e.preventDefault();
        goDay(addDaysStr(room, -1));
      } else if (e.key === 'Escape') {
        if (openRow.open) {
          openRow.close();
          return;
        }
        // A preview or a selection in the room closes first (its own controls say „Verwerfen“, „Abbrechen“).
        if (pending || dayPicking) return;
        // A round, „Los“ or the round's choice folds to its row; the round keeps running (A11Y „Round in the room“).
        if (roundShown || stepUnit || askUnit) {
          e.preventDefault();
          closeStage();
          return;
        }
        e.preventDefault();
        toWeek(room, levelOf(location.state)?.span4 ?? false);
      } else if ((e.key === 'w' || e.key === 'W') && !e.shiftKey) {
        // W (QA: two levels): the week above this day – after a round, a preview or a selection only.
        if (openRow.open || pending || dayPicking || roundShown || stepUnit || askUnit) return;
        e.preventDefault();
        toWeek(room, levelOf(location.state)?.span4 ?? false);
      } else if ((e.key === 'h' || e.key === 'H') && !e.shiftKey) {
        // H: „Heute“ of the view switch – after a round, a preview or a selection only, as W.
        if (openRow.open || pending || dayPicking || roundShown || stepUnit || askUnit) return;
        e.preventDefault();
        goToday();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  // Space = Erledigt on every planner row (QA 7 P16): a row with its own tick is ticked by the global key (`data-row-tick`);
  // an overview row (a link into its day) or a thing „Noch ohne Tag“ has no tick – there Space marks it done all the
  // same, instead of unfolding it, when its source can do that. The toast carries the undo; a day-bound turn is the room's.
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.key !== ' ' || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      const at = e.target instanceof HTMLElement ? e.target : null;
      const item = at?.closest('main li[data-row-key]');
      if (!at?.closest('[data-row]') || !item || item.querySelector('[data-row-tick]')) return;
      const entry = data?.entries.get(item.getAttribute('data-row-key') ?? '');
      if (!entry || !canDone(entry.moduleId) || isDayBound(entry)) return;
      e.preventDefault();
      e.stopPropagation();
      // A held key ticks once (a recurring ToDo must not move on twice).
      if (e.repeat) return;
      void markDone(entry, titles).then((ok) => {
        if (ok) setStatus(t.planner.row.doneName(entry.title));
      });
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  });

  // The overview's keys (QA 7 P16): `]` the next week (the grid: four weeks), `[` the one before – never before this
  // week, as ‹ › of the band. The same guards as the room's keys: no text field, no open dialog or menu.
  // H („Heute“ of the view switch) works on both tabs, as the button stands above them.
  useEffect(() => {
    if (room) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (!singleKeyAllowed(e)) return; // W, H, [ ] off with the app's single-character shortcuts
      const week = (e.key === 'w' || e.key === 'W') && !e.shiftKey;
      const toToday = (e.key === 'h' || e.key === 'H') && !e.shiftKey;
      if (e.key !== ']' && e.key !== '[' && e.key !== 'Escape' && !week && !toToday) return;
      if (tab !== 'plan' && !toToday) return;
      const at = e.target instanceof HTMLElement ? e.target : null;
      if (at?.closest('input, textarea, select, [contenteditable="true"]')) return;
      if (
        document.querySelector('dialog[open], [role="dialog"], [role="menu"], [role="alertdialog"]')
      )
        return;
      if (toToday) {
        if (pending || dayPicking || selecting) return;
        // An open row closes first (as Esc and W).
        if (openRow.open) {
          openRow.close();
          return;
        }
        e.preventDefault();
        goToday();
        return;
      }
      // Esc and W (two levels): Esc back to the room this week was opened from; W into the day below the band.
      if (e.key === 'Escape' || week) {
        if (pending || dayPicking) return;
        // An open row closes first (as in the room).
        if (openRow.open) {
          openRow.close();
          return;
        }
        if (week) {
          if (!shownDay || shownDay.date < now) return;
          e.preventDefault();
          openDay(shownDay.date);
        } else if (levelOf(location.state)?.plannerUp === 'room') {
          e.preventDefault();
          void navigate(-1);
        }
        return;
      }
      if (e.key === '[' && !canPrev) return;
      e.preventDefault();
      page(e.key === ']' ? 1 : -1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  // Under the next step, today only: „Los“ for a thing with steps, else „Anfangen · 5 Min“ (COPY R9).
  const roomNext = room && shownDay ? roomParts(shownDay).next : undefined;
  // With text in the page's field „Eintragen“ is the one filled button (QA 7 P6); the phone's field is in a sheet.
  const typing = !phone && !!text.trim();
  const roomStart =
    roomNext?.entry &&
    shownDay?.isToday &&
    !roomStage &&
    session?.taskId !== roomNext.unitId &&
    // A habit has no round (its end notice would carry its name, 2b).
    !isDayBound(roomNext.entry) ? (
      <div className={styles.roomStart} data-testid="room-start">
        {hasOpenSteps(roomNext.entry) ? (
          <Button
            variant={typing ? 'secondary' : 'primary'}
            onClick={() => openSteps(roomNext.unitId, true)}
          >
            {tPlanner.steps.go}
          </Button>
        ) : (
          <Button
            variant={typing ? 'secondary' : 'primary'}
            aria-label={tPlanner.room.startName(roundTitle(roomNext))}
            onClick={() => startShort(roomNext)}
          >
            {tFocus.next.startMin(5)}
          </Button>
        )}
      </div>
    ) : undefined;

  const roomHints: (HintCandidate<ReactNode> | false | undefined)[] =
    room && shownDay
      ? [
          // A round not shown here (another thing's, or folded with Esc): one line above the next step (COPY L4).
          !!session &&
            !roundShown &&
            !askUnit && {
              rank: 0,
              id: 'round',
              value: (
                <RoundLine
                  session={session}
                  onOpen={() =>
                    roundRow ? setRoundOpen(true) : void navigate(session.path ?? '/planner')
                  }
                />
              ),
            },
          // P2 + P1 (planner day room 3): the pass is offered first in today's room; ✕ dismisses this pile.
          shownDay.isToday &&
            passOn && {
              rank: HINT_RANK.pass,
              id: 'pass',
              value: (
                <HintLine
                  icon="checklist"
                  testId="pass-offer"
                  text={tPlanner.pass.offer}
                  action={{ label: tPlanner.pass.title, onClick: openPass }}
                  close={{ label: tPlanner.routines.offerClose, onClick: dismissPass }}
                />
              ),
            },
          shownDay.off && {
            rank: HINT_RANK.dayOff,
            id: 'dayOff',
            value: (
              <HintLine
                icon="sun"
                testId="planner-off-line"
                text={tPlanner.room.dayOff}
                action={{
                  label: tPlanner.room.setWindow,
                  onClick: () => setSheetDate(shownDay.date),
                }}
                // QA 7 W1: a day off that still holds things has more than its time – „Nur das hier …“ stands here
                // too (it left the page's ⋯; the over line is the over-full day's).
                {...(tab === 'plan' && shownDay.rows.some(canMove)
                  ? {
                      second: {
                        label: tPlanner.keep.menu,
                        onClick: () => startKeep(shownDay.date),
                      },
                    }
                  : {})}
              />
            ),
          },
          capacityState(shownDay) === 'over' && {
            rank: HINT_RANK.overload,
            id: 'overload',
            value: (
              <HintLine
                warn
                icon="alert"
                testId="planner-over-line"
                text={`${tPlanner.room.overload} (${tPlanner.head.over(compact(shownDay.over))})`}
                {...(shownDay.rows.some(movable)
                  ? {
                      action: {
                        label: tPlanner.suggest.look,
                        onClick: () => void showSpread(shownDay),
                      },
                    }
                  : {})}
                {...(tab === 'plan' && shownDay.rows.some(canMove)
                  ? {
                      second: {
                        label: tPlanner.keep.menu,
                        onClick: () => startKeep(shownDay.date),
                      },
                    }
                  : {})}
              />
            ),
          },
          // D3b (package 5): near the day's end, or nothing open any more after something was done – replaces the
          // day-end sentence.
          !!data &&
            closeOffered({
              isToday: shownDay.isToday,
              closed: dayClosed || closedToday(closeOfferStored, shownDay.date),
              setting: data.settings.closeOffer,
              dayEndNear: evening?.kind === 'dayEnd',
              day: shownDay,
            }) && {
              rank: HINT_RANK.dayEnd,
              id: 'close',
              value: (
                <HintLine
                  icon="sunset"
                  testId="close-offer"
                  text={tPlanner.close.offer}
                  action={{ label: tPlanner.close.title, onClick: () => setCloseOpen(true) }}
                  close={{
                    label: tPlanner.close.offerClose,
                    onClick: () => void setMeta(CLOSE_OFFER_KEY, shownDay.date),
                  }}
                />
              ),
            },
          shownDay.isToday &&
            !!data && {
              rank: HINT_RANK.trainings,
              id: 'trainings',
              value: <PassedTrainings today={data.today} titles={titles} />,
            },
          // G9 + G10 (package 2a): daily routines switched off – once, on today; ✕ ends it on this device.
          shownDay.isToday &&
            routinesOfferClosed === false &&
            !!switches &&
            switches.some((x) => isOffered(x)) && {
              rank: HINT_RANK.routinesOffer,
              id: 'routinesOffer',
              value: (
                <HintLine
                  icon="repeat"
                  testId="routines-offer"
                  text={tPlanner.routines.offer(switches.filter((x) => isOffered(x)).length)}
                  action={{
                    label: tPlanner.routines.offerShow,
                    onClick: () =>
                      void switchRoutines(
                        switches.filter((x) => isOffered(x)),
                        true,
                      ),
                  }}
                  close={{
                    label: tPlanner.routines.offerClose,
                    onClick: () => void setMeta(ROUTINES_OFFER_KEY, true),
                  }}
                />
              ),
            },
          // QA 7 P10: the next deadline of a thing not on this day, one quiet line that opens the thing.
          !!roomDeadline && {
            rank: HINT_RANK.deadline,
            id: 'deadline',
            value: (
              <HintLine
                icon="calendar"
                testId="room-deadline"
                text={tPlanner.ctx.nextOne(roomDeadline.title, deadlineText(roomDeadline))}
                action={{
                  label: tPlanner.ctx.open,
                  onClick: () => void navigate(roomDeadline.entry.to),
                }}
              />
            ),
          },
        ]
      : [];
  // The room's empty states: COPY R10 (today, nothing at all), R10b (only fixed times), R10c (a later day); the
  // first-start state and an empty topic as built.
  const roomEmpty = (day: BoardDay) => {
    if (topics.filter && topicCount === 0) return emptySheet;
    // G2b: only routines are open – the next step's place names them; one tap unfolds the group.
    if (day.routines.length > 0 && !topics.filter)
      return (
        <button
          type="button"
          className={styles.routinesNextPlace}
          data-testid="routines-next-place"
          onClick={() => {
            void setMeta(ROUTINES_FOLD_KEY, day.date);
            requestAnimationFrame(() =>
              document
                .querySelector<HTMLElement>('[data-testid="room-routines"] [data-row]')
                ?.focus({ preventScroll: true }),
            );
          }}
        >
          {tPlanner.routines.nextPlace(day.routines.length)}
          <Icon name="chevronRight" size={18} />
        </button>
      );
    if (boardEmpty) return emptySheet;
    const kind = roomParts(day).empty ?? 'later';
    return (
      <p className={styles.emptyDay} data-testid="planner-empty-day">
        {kind === 'today'
          ? tPlanner.room.empty
          : kind === 'onlyFixed'
            ? tPlanner.room.emptyFixed
            : tPlanner.room.emptyLater}
      </p>
    );
  };
  // The routines group: unfolded on the date he opened it; `?item=` of a member opens it for this visit, unwritten.
  const routinesOpen = (day: BoardDay) =>
    routinesFold === day.date ||
    (!!revealThen && day.routines.some((r) => r.itemKey === revealThen));
  const routinesChoose: RowMenuItem = {
    id: 'routinesChoose',
    label: tPlanner.routines.choose,
    onSelect: () => setChoosingRoutines(true),
  };
  /**
   * Every switch from the plan (G6, the chooser, the offer's „Zeigen“) also ends the one-time offer on this device: it
   * stands only for routines switched off before, never to ask back what he just chose (FOCUS: no re-asking).
   */
  const switchRoutines = (
    things: Parameters<typeof showInPlan>[0],
    show: boolean,
  ): Promise<boolean> =>
    showInPlan(things, show, titles).then(async (ok) => {
      if (ok && routinesOfferClosed !== true) await setMeta(ROUTINES_OFFER_KEY, true);
      return ok;
    });
  /** A member's row: its tick, and in ⋯ „Los“, „Als Nächstes“, „Verschieben …“, „Nicht im Plan zeigen“. */
  const renderMember = (row: BoardRow, day: BoardDay) => {
    const e = row.entry;
    const full = rowMenu(row, day.date, '', { tick: true, lockInMenu: false });
    // A habit (2b) belongs to its day: no move, no „Los“; ticked only on today.
    const bound = isDayBound(e);
    const keep = bound ? [] : full.filter((m) => (m.id === 'go' && day.isToday) || m.id === 'move');
    const menu: RowMenuItem[] = e
      ? [
          ...keep.filter((m) => m.id === 'go'),
          {
            id: 'asNext',
            label: tPlanner.routines.asNext,
            onSelect: () => void setAsThing(e, day.date, titles),
          },
          ...keep.filter((m) => m.id === 'move'),
          {
            id: 'hideInPlan',
            label: tPlanner.routines.hide,
            onSelect: () =>
              void switchRoutines(
                [{ moduleId: e.moduleId, entityId: e.entityId ?? e.id, title: e.title }],
                false,
              ),
          },
        ]
      : [];
    return (
      <ThingRow
        key={row.unitId}
        row={row}
        reason=""
        whyOpen={false}
        dueClock={dueClock}
        menu={menu}
        onDone={
          e && canDone(e.moduleId) && (!bound || day.isToday)
            ? () => (bound && day.date !== today() ? Promise.resolve(false) : doneMember(row))
            : undefined
        }
      />
    );
  };
  const routinesGroup = (day: BoardDay) =>
    day.routines.length + (day.routinesDone ?? 0) > 0 ? (
      <RoutinesGroup
        members={day.routines}
        done={day.routinesDone ?? 0}
        open={routinesOpen(day)}
        onToggle={() => {
          if (!routinesOpen(day)) return void setMeta(ROUTINES_FOLD_KEY, day.date);
          // Opened by a link to a member (`?item=`): folding ends that visit's reveal too.
          if (revealThen && day.routines.some((r) => r.itemKey === revealThen))
            setRevealThen(undefined);
          void deleteMeta(ROUTINES_FOLD_KEY);
        }}
        renderMember={(row) => renderMember(row, day)}
        menu={switches && switches.length > 0 ? [routinesChoose] : []}
      />
    ) : undefined;
  // `?item=` of a row behind „n weitere“: unfolded for this visit (his own tap stores it).
  const roomUnfolded = (day: BoardDay) =>
    roomFold === day.date || (!!revealThen && day.rows.some((r) => r.itemKey === revealThen));
  const roomBody =
    shownDay && days ? (
      <DayRoom
        key={shownDay.date}
        day={shownDay}
        renderRow={(row, next) => renderRow(row, shownDay, next)}
        renderBlocker={(b) => renderBlocker(b, shownDay)}
        titleRef={titleRef}
        bar={{
          ...(shownDay.date > now ? { onPrev: () => goDay(addDaysStr(shownDay.date, -1)) } : {}),
          onNext: () => goDay(addDaysStr(shownDay.date, 1)),
        }}
        headEnd={phone ? pageMenuButton : undefined}
        top={
          <>
            {goalLine(shownDay)}
            {/* A later day: no start-point button. */}
            {shownDay.isToday ? startLine(shownDay) : null}
          </>
        }
        selection={dayPicking === shownDay.date ? daySelection(shownDay) : undefined}
        hint={<RoomHint candidates={roomHints} />}
        empty={roomEmpty(shownDay)}
        hints={dayHints(shownDay)}
        unfolded={roomUnfolded(shownDay)}
        onUnfold={() => void setMeta(ROOM_FOLD_KEY, shownDay.date)}
        routines={routinesGroup(shownDay)}
        {...(shownDay.isToday && dayClosed
          ? {
              closed: (
                <>
                  <p>{tPlanner.close.closed}</p>
                  <Button
                    variant="ghost"
                    onClick={() =>
                      // The block goes: the focus moves to the room's title.
                      void storeClosedDay(undefined).then(() => titleRef.current?.focus())
                    }
                  >
                    {tPlanner.close.reopenDay}
                  </Button>
                </>
              ),
            }
          : {})}
        done={
          shownDay.done?.length ? (
            <DoneGroup
              done={shownDay.done}
              onReopen={(d) => {
                const last = (shownDay.done?.length ?? 0) <= 1;
                // The last one reopened takes the group with it: the focus moves to the room's title.
                return reopenDone(d, titles).then((ok) => {
                  if (ok && last) titleRef.current?.focus();
                });
              }}
            />
          ) : undefined
        }
        {...(roomStage ? { stage: roomStage } : {})}
        {...(roomStart ? { startActions: roomStart } : {})}
        preview={previewAbove}
        waiting={waitingBlock}
        {...(phone
          ? {
              onSwipe: (dir: 1 | -1) => {
                const to = addDaysStr(shownDay.date, dir);
                if (to >= now) goDay(to);
              },
            }
          : {})}
      />
    ) : (
      <DayPageLoading />
    );

  // A redirect of the mode (bare `/planner` waits for its setting): the page's head and a quiet sheet only, so the
  // field is first drawn in its place (no flash of the week, the arrival focus lands).
  if (mode.kind === 'redirect')
    return (
      <>
        <PageHeader title={tPlanner.title} />
        <DayPageLoading />
      </>
    );

  return (
    <PileContext.Provider value={pileData}>
      <AppointmentLinks.Provider value={appointmentLinks}>
        <MeasureShown.Provider value={data?.settings.measurePropose !== false}>
          <PageHeader title={tPlanner.title}>
            {/* While today's room offers „Anfangen“/„Los“, that is the view's one filled step and this steps back. */}
            <PageAction
              short={tPlanner.add.short}
              onClick={startCapture}
              variant={roomStart || typing ? 'secondary' : 'primary'}
              testId="planner-head-add"
            >
              {tPlanner.add.headAction}
            </PageAction>
            {phone ? null : pageMenuButton}
          </PageHeader>
          {/* U01: the figure has no caps label, the frame's placeholder for a `kennzahl` head has one. Until the board is
          read – and while no day holds a thing – the page holds the row itself, in the figure's own shape, unseen, so
          the head keeps its height. */}
          <HeroSlot area="figure">
            {topics.filter ? (
              // T4: the topic in place of the figure, how many of its things lie in the plan, „Alles zeigen“.
              // Its own block, not the figure: a topic name is cut after one line (the figure's number never is); the
              // full name stays its accessible name. On the phone „Alles zeigen“ stands on its own line under the head.
              <div className={styles.topicHead} data-testid="planner-topic-head">
                <span className={styles.topicHeadText}>
                  <span
                    className={styles.topicHeadName}
                    data-testid="planner-head"
                    title={tPlanner.topic.headTitle(topics.filter.title)}
                  >
                    {tPlanner.topic.headTitle(topics.filter.title)}
                  </span>
                  <span className={styles.topicHeadCount}>
                    {tPlanner.topic.headCount(topicCount)}
                  </span>
                </span>
                {phone ? null : showAll}
              </div>
            ) : head ? (
              <HeroFigure
                value={head.value}
                unit={head.unit}
                detail={head.detail}
                type="sans"
                testId="planner-head"
              />
            ) : (
              <div
                className={styles.headPending}
                aria-hidden="true"
                data-testid="planner-head-pending"
              >
                <HeroFigure value={' '} detail={' '} type="sans" />
              </div>
            )}
          </HeroSlot>
          {/* Outside the app frame (tests, a dialog) there is no notice slot: the sentence then stands in the page. */}

          {/* Day and plan changes for screen readers: the picked day with its capacity, a ticked thing. */}
          <DragGhost />
          <p className="sr-only" role="status" data-testid="planner-status">
            <span key={status.n}>{status.text}</span>
          </p>

          {/* Package 5: rows of the sheet, the tab and „Noch ohne Tag“ (beside, when wide) drag onto the band's days. */}
          <div ref={dragHost} className={styles.dragHost}>
            <SplitView enabled={wide && hasContext} asideLabel={tPlanner.ctx.label} aside={context}>
              {/* Wide and nothing beside it (no appointment, nothing waits): the main column keeps the width it has
            beside the context column, left-aligned with the head's title – rows do not stretch over the page. */}
              <div
                className={
                  wide && !hasContext && !room ? `${styles.main} ${styles.mainAlone}` : styles.main
                }
                data-arrive={level.arrive}
                onAnimationEnd={endArrival}
                onClickCapture={room ? undefined : onOverviewClick}
              >
                {/* Reading order = DOM order: view switch → field → room, or view switch → field → band → sheet →
              context. The switch heads the column in both levels – the same spot whatever the field below holds (its
              example chips wrap in the narrower overview column); the field follows it, there from the first paint, and
              never moves under the typing hand (U01, QA 7 P6). The phone has no field in the page: only what the
              planner answers stands here while the sheet is closed. */}
                {levelBar}
                {phone ? null : capture(false)}
                {phone && capturing ? null : answer}
                {/* T4's „Alles zeigen“ on the phone: its own line right under the head, first in the column. */}
                {phone && topics.filter ? (
                  <div className={styles.topicShowAll}>{showAll}</div>
                ) : null}

                {/* The tabs are there while something is open from earlier (or that tab is shown): an empty „Noch
              offen“ is no control worth a row – on the phone it would push the field under the bottom bar. */}
                {room ? roomBody : null}
                {!room && (openRows.length > 0 || tab === 'open') ? tabs : null}

                {!room && showWeekLink && tab !== 'open' ? (
                  <p className={styles.weekLink} data-testid="week-check-link">
                    <button
                      type="button"
                      className={styles.textLink}
                      onClick={() => setChecking(true)}
                    >
                      {tPlanner.weekLink.label}
                    </button>
                    <IconButton
                      label={tPlanner.weekLink.dismiss}
                      onClick={() => void setMeta(WEEK_CHECK_KEY, monday)}
                    >
                      <Icon name="close" size={16} />
                    </IconButton>
                  </p>
                ) : null}

                {room ? null : previewAbove}
                {room ? null : tab === 'open' ? (
                  openBlock
                ) : (
                  <>
                    {bandDays && bandTiles && data ? (
                      <>
                        {passOn ? (
                          <HintLine
                            icon="checklist"
                            testId="pass-offer"
                            text={tPlanner.pass.offer}
                            action={{ label: tPlanner.pass.title, onClick: openPass }}
                            close={{ label: tPlanner.routines.offerClose, onClick: dismissPass }}
                          />
                        ) : null}
                        {bandRow}
                        {grid ? (
                          <WeekGrid
                            days={bandDays}
                            picked={shownDate}
                            today={data.today}
                            onPick={(d) => pick(d, true)}
                            drop
                          />
                        ) : (
                          <WeekBand
                            days={bandTiles}
                            picked={shownDate}
                            onPick={(d) => pick(d, true)}
                            today={data.today}
                            drop
                            {...(phone
                              ? {}
                              : {
                                  onNext: () => page(1),
                                  ...(canPrev ? { onPrev: () => page(-1) } : {}),
                                })}
                          />
                        )}
                      </>
                    ) : (
                      <div className={styles.bandPending} aria-hidden="true" />
                    )}

                    {!wide ? <LateRow rows={late} renderRow={renderLate} /> : null}

                    {shownDay && dayPicking === shownDay.date ? daySelection(shownDay) : null}
                    {shownDay && days ? (
                      <DayPage
                        key={shownDay.date}
                        // The goal line and the start point live in the room (CONCEPT §2).
                        top={openLineNode}
                        foot={waitingBlock}
                        day={shownDay}
                        tomorrow={days[1]?.date === shownDay.date}
                        renderRow={(row, next) => renderRow(row, shownDay, next)}
                        renderBlocker={(b) => renderBlocker(b, shownDay)}
                        onEditDay={() => setSheetDate(shownDay.date)}
                        // While choosing („Auswählen“, „Nur das hier …“) every row of the day is in reach.
                        thenOpen={
                          thenOpen ||
                          dayPicking === shownDay.date ||
                          (!!revealThen && shownDay.rows.some((r) => r.itemKey === revealThen))
                        }
                        choosing={dayPicking === shownDay.date}
                        onThenToggle={(open) => {
                          setRevealThen(undefined);
                          void setMeta(phone ? THEN_NARROW_KEY : THEN_WIDE_KEY, open);
                        }}
                        empty={emptySheet}
                        // „Rest verteilen“ only where something can go (a day of dated turns and locks alone has nothing).
                        onRest={
                          shownDay.isToday && shownDay.rows.some(movable)
                            ? () => void showRest()
                            : undefined
                        }
                        // Only where something can go: a day over its time by fixed blocks, turns or locks alone has no link.
                        onSpread={
                          shownDay.rows.some(movable) ? () => void showSpread(shownDay) : undefined
                        }
                        // QA 7 P5: „Nur das hier …“ where the over line is, not only in the day's ⋯.
                        onKeep={
                          tab === 'plan' && shownDay.rows.some(canMove)
                            ? () => startKeep(shownDay.date)
                            : undefined
                        }
                        hints={dayHints(shownDay)}
                        {...(shownDay.date >= now ? { titleRef } : {})}
                        // „Tag öffnen“ in the day's head (LOOK §2), the phone's page ⋯ beside it.
                        headEnd={
                          shownDay.date >= now || phone ? (
                            <>
                              {shownDay.date >= now ? openDayButton(shownDay) : null}
                              {phone ? pageMenuButton : null}
                            </>
                          ) : undefined
                        }
                        dayEnd={
                          data && dayEndOf(data.settings)
                            ? dayEndLabel(dayEndOf(data.settings)!)
                            : undefined
                        }
                        onSwipe={
                          phone
                            ? (dir) => {
                                const at = days.findIndex((d) => d.date === shownDay.date);
                                const to = days[at + dir];
                                if (to) pick(to.date);
                              }
                            : undefined
                        }
                      />
                    ) : (
                      <DayPageLoading />
                    )}

                    {/* A training whose day passed unlogged: asked once, quietly, under today's sheet only. */}
                    {shownDay?.isToday && data ? (
                      <PassedTrainings today={data.today} titles={titles} />
                    ) : null}
                  </>
                )}

                {/* Not wide: the context follows the sheet in the one column. */}
                {!wide && hasContext && tab !== 'open' ? (
                  <aside aria-label={tPlanner.ctx.label}>{context}</aside>
                ) : null}
              </div>
            </SplitView>
          </div>

          <RoutinesChooser
            open={choosingRoutines}
            onClose={() => setChoosingRoutines(false)}
            onSwitch={switchRoutines}
          />
          {phone ? (
            <CaptureDialog
              open={capturing}
              onClose={closeSheet}
              entries={sheetLog}
              onUndo={undoSheetEntry}
              onAction={(entry) => {
                // What it does shows in the page (a day, a toast): the sheet gives it back first.
                setCapturing(false);
                entry.action?.run();
              }}
            >
              {capture(true)}
              {answer}
            </CaptureDialog>
          ) : null}
          {/* T4 said once when a topic is shown (always mounted, no button inside, no count that changes with every add). */}
          <p role="status" className="sr-only">
            {topics.filter
              ? tPlanner.topic.headTitle(topics.filter.title)
              : topicEnded
                ? tPlanner.topic.allShown
                : ''}
          </p>
          <TopicChooser
            open={!!chooser}
            mode={chooser?.mode ?? 'give'}
            current={chooser?.mode === 'give' ? chooser.current : topics.filter?.id}
            onClose={() => setChooser(undefined)}
            onChoose={(choice: TopicChoice) => {
              const open = chooser;
              setChooser(undefined);
              if (open?.mode === 'give')
                void setTopic(open.things, choice).then(() => open.onDone?.());
              else if (choice && 'id' in choice) void setTopicFilter(choice.id);
            }}
          />
          {pasting !== undefined ? (
            <PasteDialog
              initial={pasting}
              goals={Object.fromEntries(
                (board?.days ?? []).flatMap((d) => (d.row?.note ? [[d.date, d.row.note]] : [])),
              )}
              titles={titles}
              onClose={() => setPasting(undefined)}
            />
          ) : null}
          <RowChoice
            choice={choice}
            days={days?.map((d) => d.date) ?? []}
            titles={titles}
            onClose={() => setChoice(undefined)}
          />
          {closeOpen && todayDay && room === now ? (
            <CloseSheet
              day={todayDay}
              done={todayDay.done ?? []}
              titles={titles}
              onClose={() => setCloseOpen(false)}
              onClosed={() => setCloseOpen(false)}
            />
          ) : null}
          <DaySheet
            day={board?.days.find((d) => d.date === sheetDate)}
            titles={titles}
            onClose={() => setSheetDate(undefined)}
          />
          {settingUp && board ? (
            <DaySetup
              days={board.days.slice(0, SETUP_DAYS)}
              titles={titles}
              dayEnd={data?.settings.dayEnd}
              onClose={() => setSettingUp(false)}
            />
          ) : null}
          {checking && board ? (
            <WeekCheck
              days={viewWeek ?? board.days.slice(0, SPAN)}
              biggest={biggest}
              titles={titles}
              onClose={() => setChecking(false)}
            />
          ) : null}
          {/* A module's quiet strip at the page's foot (`contributions.planPageFoot`, first user: mail in package 4c). */}
          <PlanPageFoot />
        </MeasureShown.Provider>
      </AppointmentLinks.Provider>
    </PileContext.Provider>
  );
}

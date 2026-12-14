/**
 * PlannerBoard, stage: Device state read from `_meta` (folds, closed day, pass, routines, start points), the screen-reader status, the selections, the pass offer and the field's kinds.
 * Code moved verbatim from `PlannerPage.tsx`; each stage takes the stages before it and hands on what later ones use.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { useNavigate } from 'react-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { getMeta, setMeta } from '@/core/db/metaKv';
import { getLang } from '@/core/i18n/lang';
import { knownLists, knownShoppingNames } from '@/quickCapture/targets/lookup';
import type { PlanOp } from '@/core/plan/instructions';
import { useFocusSettings } from '@/core/settings/focus';
import { addDaysStr } from '@/core/time/dates';
import { now as nowMs, today } from '@/core/time/now';
import { PHONE_QUERY } from '@/ui';
import { type FieldLead, START_KEY, type StartPoints, planSwitches } from '../../actions';
import { useLater } from '../../useLater';
import { useAbilities } from '../../components/rowMenu';
import { useAppointmentLinks } from '../../components/appointmentLinks';
import type { RowChoiceState } from '../../components/RowChoice';
import { warmLocalStage } from '../../localStage';
import { fieldKind } from '../../fieldKind';
import { instructionItems } from '../../say';
import { ROOM_FOLD_KEY, ROUTINES_FOLD_KEY, ROUTINES_OFFER_KEY } from '../../room';
import {
  leftKeys,
  listedKeys,
  offered,
  readKeys,
  PASS_DISMISSED_KEY,
  PASS_DRAFT_KEY,
  PASS_KNOWN_KEY,
} from '../../pass';
import { CLOSE_OFFER_KEY, CLOSED_DAY_KEY, closedToday } from '../../close';
import { THEN_NARROW_KEY, THEN_WIDE_KEY, WEEK_CHECK_KEY } from '../../pageKeys';
import type { Pending } from './constants';
import type { BoardBase } from './useBoardBase';

export function useBoardMeta(c: BoardBase) {
  const { addRef, data, location, mode, now, params, phone, room, states, text } = c;

  const lookSinceRef = useRef<number | undefined>(undefined);
  const holdFocusRef = useRef<{ key: string; until: number } | undefined>(undefined);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the request running at unmount (set by `add`, `useBoardEntry`)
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
  }, [arrived, addRef]);

  return {
    ...c,
    abilities,
    answerRef,
    appointmentLinks,
    ask,
    board,
    busy,
    canAssign,
    canDone,
    canLater,
    choice,
    choosingRoutines,
    closeOfferStored,
    closeOpen,
    closedStored,
    dayChosen,
    dayClosed,
    dayPicking,
    declinedRef,
    dismissPass,
    dismissedWeek,
    focus,
    holdFocusRef,
    isOffered,
    keeping,
    kindReading,
    laterList,
    lead,
    lookSinceRef,
    navigate,
    openPass,
    passOn,
    pasting,
    pending,
    previewRef,
    previewUp,
    reading,
    readingRef,
    revealThen,
    roomFold,
    routinesFold,
    routinesOfferClosed,
    sayLine,
    selected,
    selecting,
    setAsk,
    setBusy,
    setChoice,
    setChoosingRoutines,
    setCloseOpen,
    setDayChosen,
    setDayPicking,
    setKeeping,
    setLead,
    setPasting,
    setPending,
    setPlainFor,
    setReading,
    setRevealThen,
    setSayLine,
    setSelected,
    setSelecting,
    setStatus,
    setWaitSelected,
    setWaitSelecting,
    setWhy,
    startPoints,
    status,
    switches,
    thenStored,
    titles,
    todayDay,
    waitSelected,
    waitSelecting,
    why,
  };
}

export type BoardMeta = ReturnType<typeof useBoardMeta>;

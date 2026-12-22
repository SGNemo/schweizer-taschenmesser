/**
 * PlannerBoard, stage: The board's mode and view (room, week, grid), its reading, the topic shown, the field's and the round's page state.
 * Code moved verbatim from `PlannerPage.tsx`; each stage takes the stages before it and hands on what later ones use.
 */
import { useLocation } from 'react-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import { useModuleStates } from '@/core/modules/activation';
import { useAiOn } from '@/core/ai/switch';
import { addDaysStr } from '@/core/time/dates';
import { today } from '@/core/time/now';
import { PHONE_QUERY, useMediaQuery, useSplitView } from '@/ui';
import { useFocusSession } from '@/core/focus/state';
import type { SheetEntry } from '../../components/CaptureDialog';
import { filterBoard, useTopicView } from '../../components/topicView';
import { useBoard } from '../../useBoard';
import { useSettings } from '@/core/settings/settings';
import { DEFAULT_PLANNER_SETTINGS, PLANNER_SCOPE, plannerSettingsSchema } from '../../settings';
import {
  bandStart,
  lastRoom,
  modeOf,
  OVERVIEW_WORDS,
  weekOf as bandWeekOf,
  type Mode,
} from '../../room';
import { useFieldLine } from './fieldLine';
import { mondayOf, GRID_DAYS, SPAN, READ_DAYS, daysBetween } from './constants';

export function useBoardBase() {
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
  const { line, setText, giveBack, setPlainFor } = useFieldLine();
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
  const addRef = useRef<HTMLFormElement>(null);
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
  const lookForRef = useRef(params.get('run') ? undefined : (params.get('item') ?? undefined));
  // The round in the room (package 1b): the round of `core/focus`, whether its view is open at its row, „Los“ shown at a
  // row, the replace-or-keep choice at a row, and a `run` that waits for its row to be drawn. Page state only.
  const session = useFocusSession();
  /** After the stage goes: the row the focus returns to (never `body`); `done` – its row leaves, the next one takes it. */
  const refocusRef = useRef<{ itemKey: string; done: boolean } | undefined>(undefined);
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
    refocusRef.current = undefined;
  }, [room]);
  const [stepUnit, setStepUnit] = useState<string | undefined>();
  const [askUnit, setAskUnit] = useState<string | undefined>();
  /** The minutes the asked start takes when it replaces the running round („Anfangen · 5 Min“: 5). */
  const [askMinutes, setAskMinutes] = useState<number | undefined>();

  const pendingRunRef = useRef<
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

  return {
    addError,
    addRef,
    aiOn,
    askMinutes,
    askUnit,
    capturing,
    checking,
    data,
    dropSteps,
    fieldTopic,
    foldedIn,
    giveBack,
    grid,
    line,
    location,
    lookForRef,
    menuOpen,
    mode,
    now,
    openSteps,
    overview,
    params,
    pendingRunRef,
    phone,
    pickedDay,
    pileData,
    prefs,
    read,
    refocusRef,
    room,
    session,
    setAddError,
    setAskMinutes,
    setAskUnit,
    setCapturing,
    setChecking,
    setMenuOpen,
    setParams,
    setPlainFor,
    setRoundOpen,
    setSettingUp,
    setSheetDate,
    setSheetLog,
    setStepUnit,
    setText,
    setTopicChipOff,
    settingUp,
    sheetDate,
    sheetEntries,
    sheetLog,
    sheetOpen,
    start,
    startCapture,
    states,
    stepFresh,
    stepUnit,
    thisWeek,
    topicChip,
    topicEnded,
    topics,
    weekOf,
    wide,
  };
}

export type BoardBase = ReturnType<typeof useBoardBase>;

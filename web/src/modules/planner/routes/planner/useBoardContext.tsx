/**
 * PlannerBoard, stage: The sheet's empty state, the context column, the level's arrival, the round's stage and the page's keys.
 * Code moved verbatim from `PlannerPage.tsx`; each stage takes the stages before it and hands on what later ones use.
 */
import {
  type AnimationEvent,
  type MouseEvent,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from 'react';
import { singleKeyAllowed } from '@/core/keyboard/typing';
import { motionReduced } from '@/core/shell/topbarCollapse';
import { addDaysStr, formatDay } from '@/core/time/dates';
import { t } from '@/strings';
import { Button, EmptyState, Icon, ItemList } from '@/ui';
import { SignatureMark } from '@/ui/identity';
import { layHere, markDone } from '../../actions';
import { beginPlanFocus, splitUnit } from '../../focus';
import { isDayBound } from '../../days';
import type { BoardDay } from '../../board';
import { TodoHintRow } from '../../components/ThingRow';
import { hasOpenSteps } from '../../components/steps';
import { appointmentsOf, Context, nextDeadlinesOf } from '../../components/Context';
import { LateGroup } from '../../components/LateGroup';
import { firstDayWithRows } from '../../head';
import { levelOf } from '../../room';
import styles from '../planner.module.css';
import { tPlanner } from '@/strings.planner';
import { DEADLINE_HINT_DAYS, NEXT_DEADLINES_ALL } from './constants';
import type { BoardWaiting } from './useBoardWaiting';

export function useBoardContext(c: BoardWaiting) {
  const {
    askAt,
    askUnit,
    bandDays,
    boardEmpty,
    canDone,
    canPrev,
    closeStage,
    data,
    dayPick,
    dayRows,
    days,
    dropSteps,
    focus,
    goDay,
    goToday,
    late,
    location,
    lookForRef,
    mode,
    navigate,
    nothingPlanned,
    now,
    openCount,
    openDay,
    openRow,
    openSteps,
    overview,
    page,
    params,
    pending,
    pendingRunRef,
    phone,
    refocusRef,
    renderLate,
    room,
    roundShown,
    roundTitle,
    rowOf,
    openPick,
    session,
    setRoundOpen,
    setSettingUp,
    setStatus,
    shownDay,
    start,
    stepUnit,
    tab,
    titleRef,
    titles,
    toWeek,
    topicCount,
    topics,
    viewWeek,
    waiting,
    week,
    wide,
  } = c;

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
  const modeKey =
    mode.kind === 'room' ? `room:${mode.date}` : mode.kind === 'overview' ? 'overview' : undefined;
  const lastMode = useRef<string | undefined>(undefined);
  const focusTitle = useRef(false);
  // Said once per change of the mode, not per render.
  const modeChanged = useEffectEvent((key: string) => {
    const was = lastMode.current;
    lastMode.current = key;
    if (was === undefined || was === key) return;
    // A row to reveal (`?item=`, a row of the overview) takes the focus itself (A11Y „Focus after an action“).
    focusTitle.current = !params.get('item') && !lookForRef.current;
    const range = bandDays?.[0]?.date ?? start;
    setStatus(
      room
        ? tPlanner.room.saidDay(formatDay(room, 'EEEE, d. MMMM'))
        : tPlanner.room.saidWeek(formatDay(range, 'd. MMMM')),
    );
  });
  useEffect(() => {
    if (modeKey) modeChanged(modeKey);
  }, [modeKey]);
  useEffect(() => {
    if (!focusTitle.current || !shownDay) return;
    // Once the day is drawn: its heading (a passed day of the overview has none to take it – the focus stays).
    focusTitle.current = false;
    titleRef.current?.focus({ preventScroll: false });
  });
  // A `run` waits for its row: starts the round (a later day only shows one that runs), opens „Los“, or asks first.
  const startRun = useEffectEvent(() => {
    const want = pendingRunRef.current;
    if (!want || !room || !shownDay || session === undefined) return;
    pendingRunRef.current = undefined;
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
  });
  // Tried again when the room's day or the round is read; acts once per `run`.
  useEffect(() => startRun(), [room, shownDay, session]);
  useEffect(() => {
    const want = refocusRef.current;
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
    refocusRef.current = undefined;
    const to = target?.querySelector<HTMLElement>('[data-row]') ?? titleRef.current;
    to?.focus({ preventScroll: true });
  });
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
        if (pending || dayPick.date) return;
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
        if (openRow.open || pending || dayPick.date || roundShown || stepUnit || askUnit) return;
        e.preventDefault();
        toWeek(room, levelOf(location.state)?.span4 ?? false);
      } else if ((e.key === 'h' || e.key === 'H') && !e.shiftKey) {
        // H: „Heute“ of the view switch – after a round, a preview or a selection only, as W.
        if (openRow.open || pending || dayPick.date || roundShown || stepUnit || askUnit) return;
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
        if (pending || dayPick.date || openPick.on) return;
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
        if (pending || dayPick.date) return;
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

  return {
    ...c,
    context,
    dayHints,
    emptySheet,
    endArrival,
    hasContext,
    level,
    onOverviewClick,
    openDayButton,
    roomDeadline,
  };
}

export type BoardContext = ReturnType<typeof useBoardContext>;

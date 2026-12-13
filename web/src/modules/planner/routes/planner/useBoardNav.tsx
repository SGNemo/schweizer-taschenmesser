/**
 * PlannerBoard, stage: The day selection, copy, goal and start lines, the page's ⋯, and the moves between days, weeks and levels.
 * Code moved verbatim from `PlannerPage.tsx`; each stage takes the stages before it and hands on what later ones use.
 */
import { useRef } from 'react';
import { dateTimeFormat } from '@/core/i18n/format';
import { dayName } from '@/core/plan/explain';
import { addDaysStr, formatDay } from '@/core/time/dates';
import { today } from '@/core/time/now';
import { t } from '@/strings';
import { Button, SelectionBar, Icon, IconButton, Segmented, RowMenu, type RowMenuItem } from '@/ui';
import { setGoal, setStartPoint } from '../../actions';
import { beginPlanFocus, planFocusPath } from '../../focus';
import type { BoardDay } from '../../board';
import { hasOpenSteps, STEPS_FRESH, stepsPath } from '../../components/steps';
import type { EntityRef } from '@/core/entitylinks/types';
import { tileName } from '../../components/WeekBand';
import { copyInput } from '../../copyPlan';
import { planAsText } from '../../pastePlan';
import { overviewSearch, popsToWeek, roomSearch, type LevelState } from '../../room';
import { useUiStore } from '@/stores/ui';
import { getPlatform } from '@/core/platform';
import styles from '../planner.module.css';
import { tPlanner } from '@/strings.planner';
import { SPAN, GRID_DAYS, isoWeekOf } from './constants';
import type { BoardOpen } from './useBoardOpen';

export function useBoardNav(c: BoardOpen) {
  const {
    aiOn,
    bandDays,
    board,
    canLater,
    canMove,
    data,
    dayChosen,
    dayClosed,
    days,
    doneButton,
    endDayPick,
    giveTopic,
    grid,
    keeping,
    laterList,
    location,
    menuOpen,
    navigate,
    now,
    openDay,
    openPass,
    phone,
    pickedDay,
    room,
    sayLine,
    setChecking,
    setChoice,
    setChooser,
    setChoosingRoutines,
    setCloseOpen,
    setDayChosen,
    setDayPicking,
    setKeeping,
    setMenuOpen,
    setParams,
    setPasting,
    setSayLine,
    setStatus,
    shownDay,
    start,
    startPoints,
    states,
    switches,
    tab,
    thisWeek,
    titles,
    topicRefOf,
    topics,
    weekOf,
  } = c;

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

  // A mode change (room ⇄ overview, another day of the room) moves the focus to the day's heading and says the mode
  // once – never on arrival (the field keeps its first focus), never to the top of the app (A11Y „Structure“).
  const titleRef = useRef<HTMLHeadingElement>(null);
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

  return {
    ...c,
    bandRow,
    canPrev,
    daySelection,
    goDay,
    goToday,
    goalLine,
    levelBar,
    page,
    pageMenuButton,
    pick,
    setView,
    startLine,
    titleRef,
    toWeek,
  };
}

export type BoardNav = ReturnType<typeof useBoardNav>;

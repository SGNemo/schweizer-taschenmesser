/**
 * PlannerBoard, stage: One row on a day: done, lock, drag, expand, the blocker row and the row itself.
 * Code moved verbatim from `PlannerPage.tsx`; each stage takes the stages before it and hands on what later ones use.
 */
import { useEffect } from 'react';
import { setMeta } from '@/core/db/metaKv';
import { explainAssignment } from '@/core/plan/explain';
import { useNow } from '@/core/focus/useNow';
import { today } from '@/core/time/now';
import { t } from '@/strings';
import { tFocus } from '@/strings.focus';
import { Button, type RowMenuItem } from '@/ui';
import {
  addStep,
  exclude,
  moveTo,
  later,
  doneMany,
  markDone,
  setLocked,
  showInPlan,
} from '../../actions';
import { beginPlanFocus } from '../../focus';
import { RoundStage } from '../../components/RoundStage';
import { isDayBound } from '../../days';
import { StepStage } from '../../components/StepStage';
import type { PlannableEntry } from '@/core/modules/contributions';
import { useHasText } from './fieldLine';
import type { BoardBlocker, BoardDay, BoardRow } from '../../board';
import { type RowExpand, ThingRow } from '../../components/ThingRow';
import { compartmentId, RowCompartment, useOpenRow } from '../../components/RowCompartment';
import { PlanPanelHost } from '@/core/modules/PlanPanelHost';
import { hasOpenSteps } from '../../components/steps';
import { BlockRow } from '../../components/DayPage';
import { isLinkable } from '@/core/entitylinks';
import { useDragMove, type DragRow } from '../../components/dragMove';
import { ROUTINES_OFFER_KEY, roomParts, roomSearch } from '../../room';
import styles from '../planner.module.css';
import { tPlanner } from '@/strings.planner';
import { holdUntil } from './constants';
import type { BoardEntry } from './useBoardEntry';

export function useBoardRows(c: BoardEntry) {
  const {
    abilities,
    addRef,
    askMinutes,
    askUnit,
    board,
    canAssign,
    canDone,
    canMove,
    data,
    dayChosen,
    dayPicking,
    dropSteps,
    foldedIn,
    line,
    holdFocusRef,
    nameOf,
    navigate,
    now,
    openSteps,
    params,
    phone,
    refocusRef,
    room,
    routinesOfferClosed,
    rowMenu,
    session,
    setAskMinutes,
    setAskUnit,
    setCapturing,
    setChoice,
    setDayChosen,
    setLead,
    setRoundOpen,
    setStatus,
    setStepUnit,
    shownDay,
    stepFresh,
    stepUnit,
    titles,
    topicItems,
    why,
  } = c;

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
    if (room && key) holdFocusRef.current = { key, until: holdUntil() };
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

  // Under the next step, today only: „Los“ for a thing with steps, else „Anfangen · 5 Min“ (COPY R9).
  const roomNext = room && shownDay ? roomParts(shownDay).next : undefined;
  /** The round's title: a thing in parts names its part. */
  const roundTitle = (row: BoardRow) =>
    row.of > 1 ? `${row.title} · ${t.planner.row.part(row.k + 1, row.of)}` : row.title;
  function askAt(unitId: string, minutes: number) {
    setAskMinutes(minutes);
    setAskUnit(unitId);
  }
  /** „Anfangen · 5 Min“: the minimum round; another one running asks first. */
  const startShort = (row: BoardRow) => {
    if (session && session.taskId !== row.unitId) return askAt(row.unitId, 5);
    void beginPlanFocus({ unitId: row.unitId, title: roundTitle(row), minutes: 5 }).then(
      (ok) => ok && setRoundOpen(true),
    );
  };
  const roomOpenRows = room && shownDay ? roomParts(shownDay) : undefined;
  const roundRow = session
    ? [roomOpenRows?.next, ...(roomOpenRows?.later ?? [])].find((r) => r?.unitId === session.taskId)
    : undefined;

  // The round in the room (package 1b; hand-off 01b): at its row of the shown day, in place of the row's actions.
  // Today's plan rest (QA 8 H3) stands in the room too: its next step may be one of them.
  const dayRows = room && shownDay ? [...shownDay.rows, ...(shownDay.rest ?? [])] : [];
  const rowOf = (unitId: string | undefined) =>
    unitId ? dayRows.find((r) => r.unitId === unitId) : undefined;
  /** The stage goes; the focus returns to its row (S5: a tick moves it to the row that takes the place). */
  const closeStage = (done = false) => {
    const row = rowOf(stepUnit) ?? rowOf(askUnit) ?? roundRow;
    if (row) refocusRef.current = { itemKey: row.itemKey, done };
    setRoundOpen(false);
    setStepUnit(undefined);
    setAskUnit(undefined);
    if (stepUnit) dropSteps();
  };
  const roundShown = !!roundRow && foldedIn !== room;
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
                  refocusRef.current = undefined;
                  if (roundRow) setRoundOpen(true);
                  else if (session) void navigate(session.path ?? '/planner');
                }}
              />
            ),
        }
      : undefined;
  // With text in the page's field „Eintragen“ is the one filled button (QA 7 P6); the phone's field is in a sheet.
  const hasText = useHasText(line);
  const typing = hasText && !phone;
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

  return {
    ...c,
    askAt,
    closeStage,
    dayRows,
    done,
    doneButton,
    doneMember,
    dragHost,
    dueClock,
    expandOf,
    lockOf,
    mover,
    openRow,
    renderBlocker,
    renderRow,
    roomStage,
    roomStart,
    roundRow,
    roundShown,
    roundTitle,
    rowOf,
    switchRoutines,
    typing,
  };
}

export type BoardRows = ReturnType<typeof useBoardRows>;

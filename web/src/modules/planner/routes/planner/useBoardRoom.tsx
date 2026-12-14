/**
 * PlannerBoard, stage: The room: its start, hints, empty states, routines group and body.
 * Code moved verbatim from `PlannerPage.tsx`; each stage takes the stages before it and hands on what later ones use.
 */
import { useState, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { deleteMeta, getMeta, setMeta } from '@/core/db/metaKv';
import { addDaysStr } from '@/core/time/dates';
import { today } from '@/core/time/now';
import { Button, Icon, type RowMenuItem } from '@/ui';
import { setAsThing, reopenDone } from '../../actions';
import { DoneGroup } from '../../components/DoneGroup';
import { isDayBound } from '../../days';
import { RoutinesGroup } from '../../components/RoutinesGroup';
import type { BoardDay, BoardRow } from '../../board';
import { ThingRow } from '../../components/ThingRow';
import { deadlineText } from '../../components/Context';
import { DayPageLoading } from '../../components/DayPage';
import { PassedTrainings } from '../../components/PassedTrainings';
import {
  HINT_RANK,
  ROOM_FOLD_KEY,
  ROUTINES_FOLD_KEY,
  ROUTINES_OFFER_KEY,
  roomParts,
  type HintCandidate,
} from '../../room';
import { DayRoom, HintLine, RoomHint, RoundLine } from '../../components/DayRoom';
import { storeClosedDay } from '../../closeDay';
import { CHECK_IN_KEY, checkInOf, checkInOffered, energyShare, storeCheckIn } from '../../checkIn';
import { CheckInDialog } from '../../components/CheckIn';
import { CLOSE_OFFER_KEY, closeOffered, closedToday } from '../../close';
import { capacityState, compact } from '../../components/capacity';
import styles from '../planner.module.css';
import { tPlanner } from '@/strings.planner';
import type { BoardContext } from './useBoardContext';

export function useBoardRoom(c: BoardContext) {
  const {
    askUnit,
    boardEmpty,
    canDone,
    canMove,
    closeOfferStored,
    data,
    dayClosed,
    dayHints,
    dayPicking,
    daySelection,
    days,
    dismissPass,
    doneMember,
    dueClock,
    emptySheet,
    evening,
    goDay,
    goalLine,
    isOffered,
    movable,
    navigate,
    now,
    openPass,
    pageMenuButton,
    passOn,
    phone,
    previewAbove,
    renderBlocker,
    renderRow,
    revealThen,
    room,
    roomDeadline,
    roomFold,
    roomStage,
    roomStart,
    roundRow,
    roundShown,
    routinesFold,
    routinesOfferClosed,
    rowMenu,
    session,
    setChoosingRoutines,
    setCloseOpen,
    setRevealThen,
    setRoundOpen,
    setSheetDate,
    showSpread,
    shownDay,
    startKeep,
    startLine,
    switchRoutines,
    switches,
    tab,
    titleRef,
    titles,
    topicCount,
    topics,
    waitingBlock,
  } = c;

  // The daily check-in (gap review package 4): today's answer, live, device-local; the dialog opened from its line.
  const checkInRaw = useLiveQuery(async () => (await getMeta<unknown>(CHECK_IN_KEY)) ?? null, []);
  const [checkingIn, setCheckingIn] = useState(false);
  const checkInSettings = data?.settings;
  const checkInDay = data?.today ?? today();
  const checkIn = checkInRaw === undefined ? undefined : checkInOf(checkInRaw, checkInDay);
  const askMeds = checkInSettings?.checkInMeds === true;
  const lowShare = checkInSettings
    ? energyShare(checkInSettings, checkInRaw, checkInDay)
    : undefined;
  const checkInCandidates: (HintCandidate<ReactNode> | false | undefined)[] =
    checkInSettings && checkInRaw !== undefined && shownDay?.isToday
      ? [
          checkInOffered(checkInSettings, checkInRaw, checkInDay) && {
            rank: HINT_RANK.checkIn,
            id: 'checkIn',
            value: (
              <HintLine
                icon="sunrise"
                testId="check-in-offer"
                text={askMeds ? tPlanner.checkIn.offer : tPlanner.checkIn.offerNoMeds}
                action={{ label: tPlanner.checkIn.open, onClick: () => setCheckingIn(true) }}
                close={{
                  label: tPlanner.checkIn.notToday,
                  onClick: () => void storeCheckIn({ date: checkInDay, skipped: true }),
                }}
              />
            ),
          },
          // „Noch nicht“ in the morning: one quiet line until „Genommen“ (no notification, no counter).
          askMeds &&
            checkIn?.meds === 'later' && {
              rank: HINT_RANK.medsOpen,
              id: 'medsOpen',
              value: (
                <HintLine
                  icon="heart"
                  testId="check-in-meds-open"
                  text={tPlanner.checkIn.medsOpen}
                  action={{
                    label: tPlanner.checkIn.medsTaken,
                    onClick: () => void storeCheckIn({ ...checkIn, meds: 'taken' }),
                  }}
                />
              ),
            },
          lowShare !== undefined && {
            rank: HINT_RANK.lowEnergy,
            id: 'lowEnergy',
            value: (
              <HintLine
                icon="battery"
                testId="check-in-low"
                text={tPlanner.checkIn.lowLine(Math.round(lowShare * 100))}
                action={{ label: tPlanner.checkIn.change, onClick: () => setCheckingIn(true) }}
              />
            ),
          },
        ]
      : [];
  const roomHints: (HintCandidate<ReactNode> | false | undefined)[] =
    room && shownDay
      ? [
          ...checkInCandidates,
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

  const checkInDialog =
    checkingIn && checkInSettings ? (
      <CheckInDialog
        day={checkInDay}
        askMeds={askMeds}
        {...(checkIn ? { initial: checkIn } : {})}
        onClose={() => setCheckingIn(false)}
      />
    ) : null;
  return {
    ...c,
    roomBody: (
      <>
        {roomBody}
        {checkInDialog}
      </>
    ),
  };
}

export type BoardRoom = ReturnType<typeof useBoardRoom>;

import { useSearchParams } from 'react-router';
import { setMeta } from '@/core/db/metaKv';
import { Icon, IconButton, PageAction, PageHeader, SplitView } from '@/ui';
import { HeroFigure, HeroSlot } from '@/ui/identity';
import { RoutinesChooser } from '../components/RoutinesChooser';
import { CaptureDialog } from '../components/CaptureDialog';
import { PlanPageFoot } from '@/core/modules/PlanPanelHost';
import { MeasureShown } from '../components/measureShown';
import { PileContext } from '../components/pileContext';
import { DayPage, DayPageLoading } from '../components/DayPage';
import { TopicChooser } from '../components/TopicChooser';
import { setTopic, setTopicFilter, type TopicChoice } from '../topic';
import { AppointmentLinks } from '../components/appointmentLinks';
import { LateRow } from '../components/LateGroup';
import { PassedTrainings } from '../components/PassedTrainings';
import { WeekBand } from '../components/WeekBand';
import { WeekGrid } from '../components/WeekGrid';
import { WeekGoals } from '../components/WeekGoals';
import { DragGhost } from '../components/DragGhost';
import { DaySetup } from '../components/DaySetup';
import { DaySheet } from '../components/DaySheet';
import { PasteDialog } from '../components/PasteDialog';
import { RowChoice } from '../components/RowChoice';
import { SETUP_DAYS } from '../daySetup';
import { dayEndLabel, dayEndOf } from '../settings';
import { WeekCheck } from '../components/WeekCheck';
import { HintLine } from '../components/DayRoom';
import { PassView } from './PassView';
import { CloseSheet } from '../components/CloseSheet';
import styles from './planner.module.css';
import { tPlanner } from '@/strings.planner';
import { THEN_NARROW_KEY, THEN_WIDE_KEY, WEEK_CHECK_KEY } from '../pageKeys';
import { SPAN } from './planner/constants';
import { useBoardBase } from './planner/useBoardBase';
import { useBoardMeta } from './planner/useBoardMeta';
import { useBoardPreview } from './planner/useBoardPreview';
import { useBoardEntry } from './planner/useBoardEntry';
import { useBoardRows } from './planner/useBoardRows';
import { useBoardOpen } from './planner/useBoardOpen';
import { useBoardNav } from './planner/useBoardNav';
import { useBoardWaiting } from './planner/useBoardWaiting';
import { useBoardContext } from './planner/useBoardContext';
import { useBoardRoom } from './planner/useBoardRoom';

export { DAY_KEY, THEN_NARROW_KEY, THEN_WIDE_KEY, WEEK_CHECK_KEY } from '../pageKeys';

/**
 * The planner page. `?pass=1` is the pass „Einmal durchgehen“ (planner day room 3): a mode of the page that renders
 * neither band nor room (`PassView`); everything else is the board below.
 */
export default function PlannerPage() {
  const [searchParams] = useSearchParams();
  return searchParams.get('pass') === '1' ? <PassView /> : <PlannerBoard />;
}

function PlannerBoard() {
  // The board's code lives in stages (`./planner/`), chained in their order: each takes what the ones before it hold.
  const s0 = useBoardBase();
  const s1 = useBoardMeta(s0);
  const s2 = useBoardPreview(s1);
  const s3 = useBoardEntry(s2);
  const s4 = useBoardRows(s3);
  const s5 = useBoardOpen(s4);
  const s6 = useBoardNav(s5);
  const s7 = useBoardWaiting(s6);
  const s8 = useBoardContext(s7);
  const c = useBoardRoom(s8);
  const {
    answer,
    appointmentLinks,
    bandDays,
    bandRow,
    bandTiles,
    biggest,
    board,
    canMove,
    canPrev,
    capture,
    capturing,
    checking,
    choice,
    chooser,
    choosingRoutines,
    closeOpen,
    closeSheet,
    context,
    data,
    dayHints,
    dayPicking,
    daySelection,
    days,
    dismissPass,
    dragHost,
    emptySheet,
    endArrival,
    grid,
    hasContext,
    head,
    late,
    level,
    levelBar,
    mode,
    monday,
    movable,
    now,
    onOverviewClick,
    openBlock,
    openDayButton,
    openLineNode,
    openPass,
    openRows,
    page,
    pageMenuButton,
    passOn,
    pasting,
    phone,
    pick,
    pileData,
    previewAbove,
    renderBlocker,
    renderLate,
    renderRow,
    revealThen,
    room,
    roomBody,
    roomStart,
    setCapturing,
    setChecking,
    setChoice,
    setChooser,
    setChoosingRoutines,
    setCloseOpen,
    setPasting,
    setRevealThen,
    setSettingUp,
    setSheetDate,
    settingUp,
    sheetDate,
    sheetLog,
    showAll,
    showRest,
    showSpread,
    showWeekLink,
    shownDate,
    shownDay,
    startCapture,
    startKeep,
    status,
    switchRoutines,
    tab,
    tabs,
    thenOpen,
    titleRef,
    titles,
    todayDay,
    topicCount,
    topicEnded,
    topics,
    typing,
    undoSheetEntry,
    viewWeek,
    waitingBlock,
    wide,
  } = c;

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
                        {/* Wochenziele (package C): this week's weekly goals, while the band shows today. */}
                        {bandTiles.some((d) => d.isToday) ? (
                          <WeekGoals
                            goals={days?.find((d) => d.isToday)?.weekGoals ?? []}
                            today={data.today}
                          />
                        ) : null}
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

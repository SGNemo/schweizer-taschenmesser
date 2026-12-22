import { useSearchParams } from 'react-router';
import { setMeta } from '@/core/db/metaKv';
import { Icon, IconButton, PageHeader, SplitView } from '@/ui';
import { PlanPageFoot } from '@/core/modules/PlanPanelHost';
import { MeasureShown } from '../components/measureShown';
import { PileContext } from '../components/pileContext';
import { DayPage, DayPageLoading } from '../components/DayPage';
import { AppointmentLinks } from '../components/appointmentLinks';
import { LateRow } from '../components/LateGroup';
import { PassedTrainings } from '../components/PassedTrainings';
import { WeekBand } from '../components/WeekBand';
import { WeekGrid } from '../components/WeekGrid';
import { WeekGoals } from '../components/WeekGoals';
import { DragGhost } from '../components/DragGhost';
import { dayEndLabel, dayEndOf } from '../settings';
import { HintLine } from '../components/DayRoom';
import { PassView } from './PassView';
import styles from './planner.module.css';
import { tPlanner } from '@/strings.planner';
import { THEN_NARROW_KEY, THEN_WIDE_KEY, WEEK_CHECK_KEY } from '../pageKeys';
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
import { PlannerHead } from './planner/PlannerHead';
import { PlannerDialogs } from './planner/PlannerDialogs';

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
    canMove,
    canPrev,
    capture,
    capturing,
    context,
    data,
    dayHints,
    dayPick,
    daySelection,
    days,
    dismissPass,
    dragHost,
    emptySheet,
    endArrival,
    grid,
    hasContext,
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
    setChecking,
    setRevealThen,
    setSheetDate,
    showAll,
    showRest,
    showSpread,
    showWeekLink,
    shownDate,
    shownDay,
    startKeep,
    status,
    tab,
    tabs,
    thenOpen,
    titleRef,
    titles,
    topics,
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
          <PlannerHead c={c} />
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

                    {shownDay && dayPick.date === shownDay.date ? daySelection(shownDay) : null}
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
                          dayPick.date === shownDay.date ||
                          (!!revealThen && shownDay.rows.some((r) => r.itemKey === revealThen))
                        }
                        choosing={dayPick.date === shownDay.date}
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

          <PlannerDialogs c={c} />
          {/* A module's quiet strip at the page's foot (`contributions.planPageFoot`, first user: mail in package 4c). */}
          <PlanPageFoot />
        </MeasureShown.Provider>
      </AppointmentLinks.Provider>
    </PileContext.Provider>
  );
}

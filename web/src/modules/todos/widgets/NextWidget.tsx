import { useLiveQuery } from 'dexie-react-hooks';
import { useId, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Link, useNavigate } from 'react-router';
import { resetSkipped, skipSuggestion, useSkippedToday } from '@/core/focus/state';
import { useNow } from '@/core/focus/useNow';
import { useModuleStates } from '@/core/modules/activation';
import { useCalendarItems, usePlanToday, useTodayGroups } from '@/core/modules/contributions';
import { useOverviewBlocks } from '@/core/modules/overviewBlocks';
import { useAmountMask } from '@/core/focus/maskAmounts';
import { bus } from '@/core/events';
import { useFocusSettings } from '@/core/settings/focus';
import { addDaysStr, formatDay } from '@/core/time/dates';
import { pastDay } from '@/core/time/dates';
import { dueState } from '@/core/time/due';
import { useUiStore } from '@/stores/ui';
import { now, pad2, toDateString } from '@/core/time/now';
import { undoableWithToast } from '@/core/undo/withToast';
import { t } from '@/strings';
import { tFocus } from '@/strings.focus';
import { leaveState } from '@/core/time/leave';
import { markAct } from '@/ui/scene';
import {
  Button,
  Dialog,
  DoneTick,
  RowMenu,
  StateBadge,
  useCardActionVariant,
  useHiddenWidgets,
  useWidePlace,
  useWidgetSize,
  WidgetBody,
} from '@/ui';
import { AFTER_ROWS, AFTER_WIDE_PX, todoCard } from '../card';
import { beginFocus, focusMinutesFor, focusPath } from '../focus';
import { allDone, nextTier, type PickTask } from '../next';
import { EVENING_HOUR, leftToday, weekReview, type ProgressTask } from '../progress';
import { listRepo, setDone, taskRepo } from '../repo';
import { postponePatch } from '../postpone';
import { dueMark, userPlannedFor, type DueMark } from '../views';
import { buildToday } from '../today';
import { CardPicture } from '@/ui/scene';
import styles from './NextWidget.module.css';
import { GROUP_CARD, hasTodayRows, TODAY_GROUP_ROWS, TodayGroupsPart } from './TodayGroups';
import { tTodos } from '@/strings.todos';

/** The round a plan step starts with (the room's „Anfangen · 5 Min“, planner day room 1b). */
const PLAN_ROUND_MIN = 5;

/** A deadline that is today's matter in words (QA 8 H1): „heute fällig“, „war am Di. fällig“ – never red. */
const dueWords = (m: DueMark | undefined, day: string): string | undefined =>
  !m ? undefined : m.kind === 'today' ? t.time.dueToday : t.time.overdueOn(pastDay(m.date, day));

/** "in 20 Min", "in 1 Std 5 Min", "Jetzt" for the time to the next appointment. */
const untilText = (minutes: number): string =>
  minutes <= 0
    ? tFocus.today.now
    : minutes < 60
      ? tFocus.today.inMinutes(minutes)
      : tFocus.today.inHours(Math.floor(minutes / 60), minutes % 60);

/**
 * Whether the card (its wrapper on the overview) is at least `px` wide, kept current; false until the first layout
 * reports it. Only a crossing of `px` renders the card again: a window resize step does not (resize, phase 2 package 3).
 */
function useCardWide(ref: RefObject<HTMLElement | null>, px: number): boolean {
  const [wide, setWide] = useState(false);
  useLayoutEffect(() => {
    const el = ref.current?.closest<HTMLElement>('[data-size]') ?? ref.current?.parentElement;
    if (!el) return;
    // the ResizeObserver's own entries (its first one comes with the first layout): no forced layout while the
    // overview builds up
    if (typeof ResizeObserver !== 'function') return;
    const ro = new ResizeObserver((entries) => {
      const last = entries?.at(-1);
      if (last)
        setWide(Math.round(last.borderBoxSize?.[0]?.inlineSize ?? last.contentRect.width) >= px);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, px]);
  return wide;
}

/**
 * The one ToDo card of the overview (pictures round 2, handoff 1): what now, what today, what after that – the time to
 * the next appointment, „Jetzt dran“ (one main button), „Heute“ (the day plan), „Danach“ (the open ToDos that stand
 * nowhere above) and today's appointments. No ToDo stands twice; the day's count stands in the text exactly once and
 * never at 0 (the lake carries no text). Narrow (not in the overview's wide place): the line, „Jetzt dran“ and one
 * summary line. The parts have switches in Settings → Fokus & Aufmerksamkeit; nothing here counts days.
 */
export default function NextWidget() {
  // Phone: the plus owns the one filled accent (decision #856).
  const startVariant = useCardActionVariant();
  const size = useWidgetSize();
  // size s is never in the wide place; checked here too because outside the overview the flag defaults to true
  const narrow = !useWidePlace() || size === 's';
  const toast = useUiStore((s) => s.toast);
  const rootRef = useRef<HTMLDivElement>(null);
  const cardWide = useCardWide(rootRef, AFTER_WIDE_PX);
  const navigate = useNavigate();
  const [settings] = useFocusSettings();
  const calm = settings.calmAttention;
  // a minute tick always (30 s while the line to the next appointment shows): the day's count starts again with the
  // date at midnight, together with the lake's own vars
  const tick = useNow(settings.timeToNext ? 30_000 : 60_000);
  const day = toDateString(new Date(tick));
  const tasks = useLiveQuery(() => taskRepo.active().toArray(), []);
  const lists = useLiveQuery(() => listRepo.active().toArray(), []);
  const skipped = useSkippedToday(day);
  const [choosing, setChoosing] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const clock = new Date(tick);
  const items = useCalendarItems({ from: day, to: day });
  // „Heute dran“ and „Gewohnheiten“ (QA round 7 H3): the routines' and habits' rows of the day, through `plannable`
  const allGroups = useTodayGroups(day);
  // a group whose own card the person hid („Ausblenden“) stays away here too: that is its off switch
  const hiddenCards = useHiddenWidgets();
  const groups = useMemo(() => {
    if (!allGroups) return allGroups;
    const out = { ...allGroups };
    if (hiddenCards.includes(GROUP_CARD.due)) delete out.due;
    if (hiddenCards.includes(GROUP_CARD.habits)) delete out.habits;
    return out;
  }, [allGroups, hiddenCards]);

  const all = useMemo(
    () => (tasks ?? []) as (PickTask & { title: string; listId: string })[],
    [tasks],
  );
  // Unknown on the first render: honour the marks, so the card does not reorder once the states arrive
  // (while the planner is off its marks are cleaned away anyway).
  const states = useModuleStates();
  const plannerOn = states === undefined || states.planner === true;
  // Today's plan (planner day room 4, L7): with the planner on, the next step and the count come from the room – a
  // routine or an invoice may be next. Without a planner (`null`) the card is exactly as before.
  const planDay = usePlanToday();
  const fromPlan = plannerOn && planDay ? planDay : undefined;
  const roomPath = `/planner?day=${day}`;
  const planSteps = fromPlan ? fromPlan.rows + fromPlan.routinesOpen : 0;
  const planTitleId = useId();
  // With the plan's next step on the card the ToDo pick steps aside – the planned ToDos stay in the fold below.
  // The plan's next is a routine (or only routines are open): the group „Heute dran“ lists them, so „Jetzt dran“ is
  // the ToDo pick (QA round 7 H3).
  const routinesInCard = size !== 's' && (groups?.due?.length ?? 0) > 0;
  const planLeads =
    !!fromPlan &&
    planSteps > 0 &&
    !(routinesInCard && (!fromPlan.next || fromPlan.next.key.startsWith('routines:')));
  const { next, plan, planRows, until, appointments } = buildToday({
    tasks: all,
    items: items ?? [],
    day,
    nowHhmm: `${pad2(clock.getHours())}:${pad2(clock.getMinutes())}`,
    skipped: skipped ?? [],
    planLimit: settings.planLimit,
    showNext: settings.nextOne && !planLeads,
    // The planner's order counts only while the planner is on (CONCEPT §2: inactive = the mark is ignored).
    planMarks: plannerOn,
  });
  // The plan's next step is a ToDo with a deadline of today or earlier: said in words below its name (QA 8 H1).
  const planNextTask = planLeads
    ? all.find((x) => fromPlan?.next?.key === `todos:${x.id}`)
    : undefined;
  const planNextDue = planNextTask ? dueWords(dueMark(planNextTask, day), day) : undefined;
  // The fold below the step: the planned ToDos – the plan's next one not a second time.
  const stepShown = settings.nextOne && planLeads && fromPlan?.next;
  const foldRows = stepShown
    ? planRows.filter((p) => `todos:${p.id}` !== fromPlan!.next!.key)
    : planRows;
  // The day's appointments are listed here only when the overview says so (`'today'`: the agenda block is not on
  // the page): nothing stands on the overview twice. The one the "in 20 Min" line names is not repeated.
  const blocks = useOverviewBlocks();
  const mask = useAmountMask();
  const listAppointments = blocks?.includes('today') === true;
  // the head's line „Heute“ of „Kurz“ names the time to the next appointment (QA 8 T2): not a second time here
  const untilOn = settings.timeToNext && blocks?.includes('dayLines') !== true;
  const untilShown = untilOn ? until?.item : undefined;
  const leave =
    until?.item.travelMinutes && settings.leaveHint
      ? leaveState(
          `${pad2(clock.getHours())}:${pad2(clock.getMinutes())}`,
          until.item.time!,
          until.item.travelMinutes,
          settings.leaveBuffer,
        )
      : undefined;
  const dayRowsAll = listAppointments ? appointments.shown.filter((a) => a !== untilShown) : [];
  // „Termine“ holds at most three rows like every group of the card (QA round 7 H3); „Alle Termine“ leads to the rest
  const dayRows = dayRowsAll.slice(0, TODAY_GROUP_ROWS);
  const moreAppointments = appointments.hidden > 0 || dayRowsAll.length > dayRows.length;
  const noTasks = all.length === 0;
  // the size s card stays the one line it is
  const showGroups = size !== 's' && hasTodayRows(groups);
  // With the modules' groups the card is the four groups (QA round 7 H3): the ToDos beside them stay as compact as the
  // narrow card – „Jetzt dran“ and one summary line to the rest; the day plan and „Danach“ live on the ToDos page.
  const compact = narrow || showGroups;
  const showPlan = settings.dayPlan && !compact && !noTasks;
  const bothOff = !settings.nextOne && !settings.dayPlan;
  const card = todoCard({
    tasks: all as (PickTask & {
      title: string;
      listId: string;
      createdAt: number;
      priority: number;
    })[],
    day,
    // what stands under „Jetzt dran“: the picked ToDo, or the plan's next step when it is a ToDo
    next: !settings.nextOne ? undefined : planLeads ? planNextTask : next,
    planShown: showPlan,
    narrow: compact,
    rows: bothOff || cardWide ? AFTER_ROWS.wide : AFTER_ROWS.base,
    doneToday: plan.doneToday,
  });
  // calm: what is due today or earlier is „fällig“ (QA 8 H1), never „warten“
  const dueCount = card.open.filter((x) => !!dueMark(x, day)).length;
  const summary =
    card.open.length > 0
      ? calm
        ? t.widgets.todosSummaryCalm(card.open.length, dueCount)
        : t.widgets.todosSummary(card.open.length, card.overdue)
      : undefined;
  const doneLong = card.countAt ? t.widgets.todosDoneToday(plan.doneToday) : undefined;
  // the open ones as „Danach“ and the summary count them, so the words never contradict the list
  const openCount = card.open.length;
  const review = useMemo(
    () => (settings.weekReview ? weekReview(all as unknown as ProgressTask[], day) : undefined),
    [settings.weekReview, all, day],
  );
  const evening = settings.eveningWrapUp && new Date(now()).getHours() >= EVENING_HOUR;
  const left = evening ? leftToday(all as unknown as ProgressTask[], day) : [];
  const listName = (id: string) => lists?.find((l) => l.id === id)?.name;

  async function start() {
    if (!next) return;
    // A round that runs for another task is not replaced here: the focus screen asks first.
    await beginFocus(next, settings.focusMinutes);
    void navigate(focusPath(next.id));
  }
  // Out of today: moved to tomorrow and not suggested again today (a date within three days would bring it back).
  const later = async () => {
    if (!next) return;
    await undoableWithToast(tFocus.next.laterDone, tFocus.next.laterDone, () =>
      taskRepo.update(next.id, postponePatch(next, day)),
    );
    await skipSuggestion(next.id, day);
  };
  const wrapUp = () =>
    undoableWithToast(tFocus.progress.wrapDone, tFocus.progress.wrapDone, async () => {
      for (const x of left) await taskRepo.update(x.id, userPlannedFor(x, addDaysStr(day, 1)));
    });
  // With the planner on, „Tag abschließen“ asks it over the bus (no module import): the planner opens its preview of
  // „Rest verteilen“, and nothing moves before „Übernehmen“ there. „Auf morgen schieben“ is the way without it.
  const restInPlan = states?.planner === true;
  const askPlanner = () => bus.emit('plan.restRequested', { open: (path) => void navigate(path) });
  const toggle = (id: string, done: boolean) => {
    const task = all.find((x) => x.id === id);
    if (!task) return;
    const message = done ? tTodos.markedDone : tTodos.markedOpen;
    // the user's own tick: the lake may let its new boat sail in (living scenes, package 6)
    if (done) markAct('todos');
    void undoableWithToast(message, message, async () => {
      const full = await taskRepo.get(id);
      if (full) await setDone(full, done);
    });
  };
  // a row under „Danach“ ticks as the open list did: „Erledigt“ with „Rückgängig“ (never an act on the un-tick)
  const tickAfter = async (id: string, done: boolean) => {
    const full = await taskRepo.get(id);
    if (!full) return;
    if (done) markAct('todos');
    await setDone(full, done);
    if (done)
      toast(t.widgets.done, { label: t.widgets.undo, run: () => void tickAfter(id, false) });
  };
  const after = card.after;
  // Beside the modules' groups the summary and „Alle ToDos“ stand on „Jetzt dran“'s heading line (QA round 7 H3).
  const sumInHead =
    showGroups && !planLeads && settings.nextOne && !noTasks && (summary || doneLong) ? (
      <span className={styles.headRest} data-testid="todos-summary">
        <span>{[summary, doneLong].filter(Boolean).join(' · ')}</span>
        <Link to="/todos" className={styles.headLink}>
          {t.widgets.todosAll}
        </Link>
      </span>
    ) : undefined;

  // nothing else would stand in the card (no „Jetzt dran“, no list, no count, no wrap-up): say so, never an empty card.
  // Without „Jetzt dran“ and without „Danach“ nothing is open, so the words are always „Alles erledigt.“
  // Ü6: „Alles erledigt“ only when nothing is open – never beside „3 offen“.
  const clear =
    !noTasks &&
    openCount === 0 &&
    !settings.nextOne &&
    !showPlan &&
    !after &&
    !card.countAt &&
    !(compact && summary) &&
    !(evening && !compact);

  return (
    <div ref={rootRef} className={styles.root}>
      <WidgetBody
        // The day's appointments belong to the card's first paint: without them it would grow a moment later.
        loading={
          !tasks ||
          items === undefined ||
          groups === undefined ||
          (plannerOn && planDay === undefined)
        }
        // Appointments of today are content too: without a single ToDo the card still names them – and so is the plan,
        // and so are the routines and habits of the day.
        isEmpty={noTasks && dayRows.length === 0 && !untilShown && planSteps === 0 && !showGroups}
        empty={tFocus.next.empty}
        emptyAction={{ label: tFocus.next.emptyAction, to: '/todos?new=1' }}
      >
        <div className={showGroups && !narrow ? styles.split : undefined}>
          <div className={styles.main}>
            {untilOn && until ? (
              <p className={styles.until} data-testid="today-until">
                {/* „Losgehen“: with a travel time the figure counts down to leaving (same rule as the calendar). */}
                <strong>
                  {leave?.phase === 'go'
                    ? tFocus.today.leaveNow
                    : untilText(leave ? leave.minutes : until.minutes)}
                </strong>
                {leave?.phase === 'wait' ? ` · ${tFocus.today.leaveAt(leave.leaveAt)}` : ''}
                {` · ${until.item.time} `}
                {mask(until.item.title)}
              </p>
            ) : null}

            {dayRows.length > 0 ? (
              <p className={styles.groupHead}>
                <span className={styles.caps}>{tFocus.today.appointments}</span>
                {/* the rest one link away, on the heading's line (QA round 7 H3: the card stays short) */}
                {moreAppointments ? (
                  <Link to="/calendar" className={styles.headLink}>
                    {t.home.agenda.all}
                  </Link>
                ) : null}
              </p>
            ) : null}
            {dayRows.length > 0 ? (
              <ul className={styles.dayRows} data-testid="today-appointments">
                {dayRows.map((a) => (
                  <li key={`${a.source}:${a.id}`} className={styles.row}>
                    <Link to={a.to ?? '/calendar'} className={styles.dayLink}>
                      {mask(a.title)}
                    </Link>
                    <span className={styles.est}>
                      {a.allDay || !a.time ? t.calendar.allDay : a.time}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
            {listAppointments && moreAppointments && dayRows.length === 0 ? (
              <Link to="/calendar" className={styles.allLink}>
                {t.home.agenda.all}
              </Link>
            ) : null}

            {settings.nextOne && planLeads ? (
              <div className={styles.card} data-testid="next-card" data-from="plan">
                <span className={styles.caps}>{tFocus.next.title}</span>
                {fromPlan.next ? (
                  <>
                    <Link
                      className={`${styles.title} ${styles.planLink}`}
                      to={`${roomPath}&item=${encodeURIComponent(fromPlan.next.key)}`}
                    >
                      {/* The name is the masked title plus where it goes – never the raw title (amounts stay hidden). */}
                      <span id={planTitleId}>{mask(fromPlan.next.title)}</span>
                      <span className="sr-only">{`. ${tFocus.next.planOpens}`}</span>
                    </Link>
                    {planNextDue ? (
                      <span className={styles.meta} data-testid="next-due">
                        {planNextDue}
                      </span>
                    ) : null}
                    <div className={styles.actions}>
                      <Button
                        variant={startVariant}
                        // A11Y: the button is named by its words and described by the step it starts.
                        aria-describedby={planTitleId}
                        onClick={() =>
                          void navigate(
                            `${roomPath}&item=${encodeURIComponent(fromPlan.next!.key)}&run=1`,
                          )
                        }
                      >
                        {tFocus.next.startMin(PLAN_ROUND_MIN)}
                      </Button>
                    </div>
                  </>
                ) : (
                  // Only routines open: the next step's place names them (CONCEPT §3), one tap to the room.
                  <Link to={roomPath} className={`${styles.title} ${styles.planLink}`}>
                    {tFocus.next.planRoutines(fromPlan.routinesOpen)}
                    <span className="sr-only">{`. ${tFocus.next.planOpens}`}</span>
                  </Link>
                )}
                {(() => {
                  // The count under the step: today's things, and the routines when a step stands above them.
                  const count = [
                    fromPlan.rows > 0 ? tFocus.next.planCount(fromPlan.rows) : undefined,
                    fromPlan.next && fromPlan.routinesOpen > 0
                      ? tFocus.next.planRoutines(fromPlan.routinesOpen)
                      : undefined,
                  ].filter(Boolean);
                  return count.length > 0 ? (
                    <Link
                      to={roomPath}
                      className={`${styles.meta} ${styles.planLink}`}
                      data-testid="plan-count"
                    >
                      {count.join(' · ')}
                    </Link>
                  ) : null;
                })()}
              </div>
            ) : null}

            {noTasks && planSteps === 0 ? (
              <p className={styles.hint}>
                {tFocus.next.empty} <Link to="/todos?new=1">{tFocus.next.emptyAction}</Link>
              </p>
            ) : null}

            {settings.nextOne && !noTasks && !planLeads ? (
              next ? (
                <div className={styles.card} data-testid="next-card">
                  {sumInHead ? (
                    <p className={styles.groupHead}>
                      <span className={styles.caps}>{tFocus.next.title}</span>
                      {sumInHead}
                    </p>
                  ) : (
                    <span className={styles.caps}>{tFocus.next.title}</span>
                  )}
                  <span className={styles.title}>{mask(next.title)}</span>
                  <span className={styles.meta}>
                    {[
                      // the deadline first, in words: it is why this one is „dran“ (QA 8 H1)
                      dueWords(dueMark(next, day), day),
                      listName(next.listId),
                      next.estimateMin ? tFocus.next.about(next.estimateMin) : undefined,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </span>
                  <div className={styles.actions}>
                    <Button variant={startVariant} onClick={() => void start()} data-focus-start>
                      {tFocus.next.startMin(focusMinutesFor(next, settings.focusMinutes))}
                    </Button>
                    <Button variant="ghost" onClick={() => void later()}>
                      {tFocus.next.later}
                    </Button>
                    <RowMenu
                      label={tFocus.next.menu}
                      open={menuOpen}
                      onOpenChange={setMenuOpen}
                      items={[
                        {
                          id: 'other',
                          label: tFocus.next.other,
                          onSelect: () => void skipSuggestion(next.id, day),
                        },
                      ]}
                    />
                  </div>
                </div>
              ) : (
                <div className={styles.card}>
                  <span className={styles.caps}>{tFocus.next.title}</span>
                  <span className={styles.title}>
                    {openCount === 0 ? tFocus.next.allDone : tFocus.next.nothingMore}
                  </span>
                  {openCount > 0 ? (
                    <div className={styles.actions}>
                      <Link to="/todos">{tTodos.title}</Link>
                      {(skipped?.length ?? 0) > 0 ? (
                        <Button variant="ghost" onClick={() => void resetSkipped()}>
                          {tFocus.next.resetSkipped}
                        </Button>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              )
            ) : null}

            {clear ? (
              <p className={styles.hint} data-testid="todos-clear">
                {tFocus.next.allDone}
              </p>
            ) : null}

            {card.countAt === 'own' ? (
              <p className={styles.countLine} data-testid="todos-count">
                {doneLong}
              </p>
            ) : null}

            {compact && !noTasks && (summary || doneLong) && !(sumInHead && next) ? (
              <p className={styles.sumLine} data-testid="todos-summary">
                <span>{[summary, doneLong].filter(Boolean).join(' · ')}</span>
                <Link to="/todos">{t.widgets.todosAll}</Link>
              </p>
            ) : null}

            {showPlan ? (
              <div className={styles.plan} data-testid="day-plan">
                <p className={styles.secHead}>
                  <span className={styles.caps}>{tFocus.plan.title}</span>
                  {card.countAt === 'plan' ? (
                    <span className={styles.secRest} data-testid="todos-count">
                      {` · ${t.widgets.todosDoneShort(plan.doneToday)}`}
                    </span>
                  ) : null}
                </p>
                {foldRows.length > 0 ? (
                  <ul className={styles.rows}>
                    {foldRows.map((p) => {
                      const full = all.find((x) => x.id === p.id)!;
                      return (
                        <li key={p.id} className={styles.row}>
                          <DoneTick
                            labelVisible
                            label={mask(full.title)}
                            checked={false}
                            onChange={() => toggle(p.id, true)}
                          />
                          {p.estimateMin ? (
                            <span className={styles.est}>{tTodos.estimateMin(p.estimateMin)}</span>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
                {plan.hidden > 0 ? (
                  <p className={styles.hint}>{tFocus.plan.more(plan.hidden)}</p>
                ) : null}
                <p className={styles.hint}>
                  {plan.free > 0 ? (
                    <>
                      {tFocus.plan.free(plan.free)}{' '}
                      <button
                        type="button"
                        className={styles.linkButton}
                        onClick={() => setChoosing(true)}
                      >
                        {tFocus.plan.choose}
                      </button>
                    </>
                  ) : (
                    tFocus.plan.full(settings.planLimit)
                  )}
                </p>
              </div>
            ) : null}

            {after ? (
              <div className={styles.plan} data-testid="todos-after">
                <p className={styles.secHead}>
                  <span className={styles.caps}>{t.widgets.todosAfter}</span>
                  <span className={styles.secRest}>
                    {summary ? ` · ${summary}` : ''}
                    {card.countAt === 'after' ? (
                      <span data-testid="todos-count">{` · ${doneLong}`}</span>
                    ) : null}
                  </span>
                </p>
                <ul className={styles.rows}>
                  {after.rows.map((task) => {
                    const s = task.dueDate ? dueState(task.dueDate, day) : undefined;
                    // calm: a passed deadline is said in words („war am Di. fällig“, QA 8 H1), not the overdue tone
                    const since = calm && s?.tone === 'overdue';
                    const tone = since ? ('later' as const) : s?.tone;
                    const label = since ? dueWords(dueMark(task, day), day) : s?.label;
                    return (
                      <li key={task.id} className={styles.row}>
                        <DoneTick
                          labelVisible
                          label={mask(task.title)}
                          checked={false}
                          onChange={() => void tickAfter(task.id, true)}
                        />
                        {tone && label ? <StateBadge tone={tone} label={label} /> : null}
                      </li>
                    );
                  })}
                </ul>
                {after.more > 0 ? (
                  <p className={styles.hint}>{t.widgets.more(after.more)}</p>
                ) : null}
              </div>
            ) : null}

            {evening && !compact ? (
              <div className={styles.plan} data-testid="wrap-up">
                <span className={styles.planTitle}>{tFocus.progress.wrapTitle}</span>
                {left.length > 0 ? (
                  <>
                    <p className={styles.hint}>
                      {restInPlan
                        ? tFocus.progress.wrapRestLine
                        : tFocus.progress.wrapLeft(left.length)}
                    </p>
                    <div className={styles.actions}>
                      {restInPlan ? (
                        <Button onClick={() => void askPlanner()}>
                          {tFocus.progress.wrapRest}
                        </Button>
                      ) : (
                        <Button onClick={() => void wrapUp()}>{tFocus.progress.wrapAction}</Button>
                      )}
                    </div>
                  </>
                ) : (
                  <p className={styles.hint}>{tFocus.progress.wrapClear}</p>
                )}
              </div>
            ) : null}

            {review && !compact ? (
              <div className={styles.plan} data-testid="week-review">
                <div className={styles.planHead}>
                  <span className={styles.planTitle}>{tFocus.progress.weekTitle}</span>
                  {review.doneThisWeek > 0 ? (
                    <span className={styles.est}>
                      {tFocus.progress.weekDone(review.doneThisWeek)}
                    </span>
                  ) : null}
                </div>
                <p className={styles.hint}>
                  {review.tone === 'more'
                    ? tFocus.progress.weekMore(review.doneThisWeek - review.donePrevWeek)
                    : review.tone === 'same'
                      ? tFocus.progress.weekSame
                      : review.tone === 'less'
                        ? tFocus.progress.weekLess
                        : tFocus.progress.weekNone}
                  {review.bestDay
                    ? ` ${tFocus.progress.weekBest(formatDay(review.bestDay.date, 'EEEE'), review.bestDay.count)}`
                    : ''}
                </p>
              </div>
            ) : null}

            <Dialog
              open={choosing}
              onClose={() => setChoosing(false)}
              title={tFocus.plan.chooseTitle}
            >
              {(() => {
                const options = all
                  .filter(
                    (x) =>
                      !x.done &&
                      !x.someday &&
                      !x.parentId &&
                      !(x.plannedFor && x.plannedFor <= day),
                  )
                  .sort((a, b) => nextTier(a, day) - nextTier(b, day) || a.order - b.order)
                  .slice(0, 12);
                return options.length === 0 ? (
                  <p>{tFocus.plan.chooseNone}</p>
                ) : (
                  <ul className={styles.rows}>
                    {options.map((o) => (
                      <li key={o.id} className={styles.row}>
                        <span>{mask(o.title)}</span>
                        <Button
                          onClick={() => {
                            void undoableWithToast(tFocus.plan.planned, tFocus.plan.planned, () =>
                              taskRepo.update(o.id, userPlannedFor(o, day)),
                            );
                            if (plan.free <= 1) setChoosing(false);
                          }}
                        >
                          {tFocus.plan.add}
                        </Button>
                      </li>
                    ))}
                  </ul>
                );
              })()}
            </Dialog>
          </div>
          {showGroups && groups ? (
            <div className={narrow ? styles.stack : styles.side}>
              <TodayGroupsPart groups={groups} day={day} narrow={narrow} />
            </div>
          ) : null}
        </div>
      </WidgetBody>
      {/* the lake (pictures round 2): outside the body, so the empty card shows it beside its words; beside the list
          only once nothing is open (QA round 7) – the vars stay as they are, so the sign and the panorama keep it */}
      {tasks && allDone(all) ? <CardPicture widgetKey="todos:next" /> : null}
    </div>
  );
}

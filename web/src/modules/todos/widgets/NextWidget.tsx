import { useLiveQuery } from 'dexie-react-hooks';
import { useId, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { resetSkipped, skipSuggestion, useSkippedToday } from '@/core/focus/state';
import { useNow } from '@/core/focus/useNow';
import { useModuleStates } from '@/core/modules/activation';
import { useCalendarItems, usePlanToday } from '@/core/modules/contributions';
import { useOverviewBlocks } from '@/core/modules/overviewBlocks';
import { useAmountMask } from '@/core/focus/maskAmounts';
import { bus } from '@/core/events';
import { useFocusSettings } from '@/core/settings/focus';
import { addDaysStr, formatDay, today } from '@/core/time/dates';
import { now, pad2 } from '@/core/time/now';
import { undoableWithToast } from '@/core/undo/withToast';
import { t } from '@/strings';
import { markAct } from '@/ui/scene';
import {
  Button,
  Checkbox,
  Dialog,
  RowMenu,
  useCardActionVariant,
  useWidgetSize,
  WidgetBody,
} from '@/ui';
import { beginFocus, focusMinutesFor, focusPath } from '../focus';
import { nextTier, type PickTask } from '../next';
import { EVENING_HOUR, leftToday, weekReview, type ProgressTask } from '../progress';
import { listRepo, setDone, taskRepo } from '../repo';
import { postponePatch } from '../postpone';
import { userPlannedFor } from '../views';
import { buildToday } from '../today';
import { CardPicture } from '@/ui/scene';
import styles from './NextWidget.module.css';

/** The round a plan step starts with (the room's „Anfangen · 5 Min“, planner day room 1b). */
const PLAN_ROUND_MIN = 5;

/** "in 20 Min", "in 1 Std 5 Min", "Jetzt" for the time to the next appointment. */
const untilText = (minutes: number): string =>
  minutes <= 0
    ? t.focus.today.now
    : minutes < 60
      ? t.focus.today.inMinutes(minutes)
      : t.focus.today.inHours(Math.floor(minutes / 60), minutes % 60);

/**
 * The "Heute" card of the home screen, one place instead of three overlapping lists: the time to
 * the next appointment, "Jetzt dran" (one main button), the day plan and today's appointments.
 * The parts have switches in Settings → Fokus & Aufmerksamkeit; nothing here is red, nothing
 * counts days.
 */
export default function NextWidget() {
  // Phone: the plus owns the one filled accent (decision #856).
  const startVariant = useCardActionVariant();
  const size = useWidgetSize();
  const navigate = useNavigate();
  const [settings] = useFocusSettings();
  const day = today();
  const tasks = useLiveQuery(() => taskRepo.active().toArray(), []);
  const lists = useLiveQuery(() => listRepo.active().toArray(), []);
  const skipped = useSkippedToday(day);
  const [choosing, setChoosing] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const tick = useNow(30_000, settings.timeToNext);
  const clock = new Date(tick);
  const items = useCalendarItems({ from: day, to: day });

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
  const planLeads = !!fromPlan && planSteps > 0;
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
  const untilShown = settings.timeToNext ? until?.item : undefined;
  const dayRows = listAppointments ? appointments.shown.filter((a) => a !== untilShown) : [];
  const noTasks = all.length === 0;
  const openCount = all.filter((x) => !x.done && !x.someday && !x.parentId).length;
  const showPlan = settings.dayPlan && size !== 's';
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
    await undoableWithToast(t.focus.next.laterDone, t.focus.next.laterDone, () =>
      taskRepo.update(next.id, postponePatch(next, day)),
    );
    await skipSuggestion(next.id, day);
  };
  const wrapUp = () =>
    undoableWithToast(t.focus.progress.wrapDone, t.focus.progress.wrapDone, async () => {
      for (const x of left) await taskRepo.update(x.id, userPlannedFor(x, addDaysStr(day, 1)));
    });
  // With the planner on, „Tag abschließen“ asks it over the bus (no module import): the planner opens its preview of
  // „Rest verteilen“, and nothing moves before „Übernehmen“ there. „Auf morgen schieben“ is the way without it.
  const restInPlan = states?.planner === true;
  const askPlanner = () => bus.emit('plan.restRequested', { open: (path) => void navigate(path) });
  const toggle = (id: string, done: boolean) => {
    const task = all.find((x) => x.id === id);
    if (!task) return;
    const message = done ? t.todos.markedDone : t.todos.markedOpen;
    // the user's own tick: the lake on "Offene ToDos" may let its new boat sail in (living scenes, package 6)
    if (done) markAct('todos');
    void undoableWithToast(message, message, async () => {
      const full = await taskRepo.get(id);
      if (full) await setDone(full, done);
    });
  };

  if (!settings.nextOne && !settings.dayPlan)
    return (
      <WidgetBody loading={false} isEmpty={false}>
        <p className={styles.hint}>{t.focus.next.off}</p>
        <Link to="/settings/darstellung#focus">{t.focus.next.offAction}</Link>
      </WidgetBody>
    );

  return (
    <WidgetBody
      // The day's appointments belong to the card's first paint: without them it would grow a moment later.
      loading={!tasks || items === undefined || (plannerOn && planDay === undefined)}
      // Appointments of today are content too: without a single ToDo the card still names them – and so is the plan.
      isEmpty={noTasks && dayRows.length === 0 && !untilShown && planSteps === 0}
      empty={t.focus.next.empty}
      emptyAction={{ label: t.focus.next.emptyAction, to: '/todos?new=1' }}
    >
      {settings.timeToNext && until ? (
        <p className={styles.until} data-testid="today-until">
          <strong>{untilText(until.minutes)}</strong>
          {` · ${until.item.time} `}
          {mask(until.item.title)}
        </p>
      ) : null}

      {dayRows.length > 0 ? (
        <ul className={styles.dayRows} data-testid="today-appointments">
          {dayRows.map((a) => (
            <li key={`${a.source}:${a.id}`} className={styles.row}>
              <Link to={a.to ?? '/calendar'} className={styles.dayLink}>
                {mask(a.title)}
              </Link>
              <span className={styles.est}>{a.allDay || !a.time ? t.calendar.allDay : a.time}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {listAppointments && appointments.hidden > 0 ? (
        <Link to="/calendar" className={styles.allLink}>
          {t.home.agenda.all}
        </Link>
      ) : null}

      {settings.nextOne && planLeads ? (
        <div className={styles.card} data-testid="next-card" data-from="plan">
          {fromPlan.next ? (
            <>
              <Link
                className={`${styles.title} ${styles.planLink}`}
                to={`${roomPath}&item=${encodeURIComponent(fromPlan.next.key)}`}
              >
                {/* The name is the masked title plus where it goes – never the raw title (amounts stay hidden). */}
                <span id={planTitleId}>{mask(fromPlan.next.title)}</span>
                <span className="sr-only">{`. ${t.focus.next.planOpens}`}</span>
              </Link>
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
                  {t.focus.next.startMin(PLAN_ROUND_MIN)}
                </Button>
              </div>
            </>
          ) : (
            // Only routines open: the next step's place names them (CONCEPT §3), one tap to the room.
            <Link to={roomPath} className={`${styles.title} ${styles.planLink}`}>
              {t.focus.next.planRoutines(fromPlan.routinesOpen)}
              <span className="sr-only">{`. ${t.focus.next.planOpens}`}</span>
            </Link>
          )}
          {(() => {
            // The count under the step: today's things, and the routines when a step stands above them.
            const count = [
              fromPlan.rows > 0 ? t.focus.next.planCount(fromPlan.rows) : undefined,
              fromPlan.next && fromPlan.routinesOpen > 0
                ? t.focus.next.planRoutines(fromPlan.routinesOpen)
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
          {t.focus.next.empty} <Link to="/todos?new=1">{t.focus.next.emptyAction}</Link>
        </p>
      ) : null}

      {settings.nextOne && !noTasks && !planLeads ? (
        next ? (
          <div className={styles.card} data-testid="next-card">
            <span className={styles.title}>{mask(next.title)}</span>
            <span className={styles.meta}>
              {[
                listName(next.listId),
                next.estimateMin ? t.focus.next.about(next.estimateMin) : undefined,
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
            <div className={styles.actions}>
              <Button variant={startVariant} onClick={() => void start()} data-focus-start>
                {t.focus.next.startMin(focusMinutesFor(next, settings.focusMinutes))}
              </Button>
              <Button variant="ghost" onClick={() => void later()}>
                {t.focus.next.later}
              </Button>
              <RowMenu
                label={t.focus.next.menu}
                open={menuOpen}
                onOpenChange={setMenuOpen}
                items={[
                  {
                    id: 'other',
                    label: t.focus.next.other,
                    onSelect: () => void skipSuggestion(next.id, day),
                  },
                ]}
              />
            </div>
          </div>
        ) : (
          <div className={styles.card}>
            <span className={styles.title}>
              {openCount === 0 ? t.focus.next.allDone : t.focus.next.nothingMore}
            </span>
            {openCount > 0 ? (
              <div className={styles.actions}>
                <Link to="/todos">{t.todos.title}</Link>
                {(skipped?.length ?? 0) > 0 ? (
                  <Button variant="ghost" onClick={() => void resetSkipped()}>
                    {t.focus.next.resetSkipped}
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
        )
      ) : null}

      {showPlan && !noTasks ? (
        <div className={styles.plan} data-testid="day-plan">
          {foldRows.length > 0 ? (
            <ul className={styles.rows}>
              {foldRows.map((p) => {
                const full = all.find((x) => x.id === p.id)!;
                return (
                  <li key={p.id} className={styles.row}>
                    <Checkbox
                      label={mask(full.title)}
                      checked={false}
                      onChange={() => toggle(p.id, true)}
                    />
                    {p.estimateMin ? (
                      <span className={styles.est}>{t.todos.estimateMin(p.estimateMin)}</span>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : null}
          {plan.hidden > 0 ? <p className={styles.hint}>{t.focus.plan.more(plan.hidden)}</p> : null}
          <p className={styles.hint}>
            {plan.free > 0 ? (
              <>
                {t.focus.plan.free(plan.free)}{' '}
                <button
                  type="button"
                  className={styles.linkButton}
                  onClick={() => setChoosing(true)}
                >
                  {t.focus.plan.choose}
                </button>
              </>
            ) : (
              t.focus.plan.full(settings.planLimit)
            )}
          </p>
          {plan.doneToday > 0 ? (
            <p className={styles.done}>{t.focus.plan.doneToday(plan.doneToday)}</p>
          ) : null}
        </div>
      ) : null}

      {evening && size !== 's' ? (
        <div className={styles.plan} data-testid="wrap-up">
          <span className={styles.planTitle}>{t.focus.progress.wrapTitle}</span>
          {left.length > 0 ? (
            <>
              <p className={styles.hint}>
                {restInPlan
                  ? t.focus.progress.wrapRestLine
                  : t.focus.progress.wrapLeft(left.length)}
              </p>
              <div className={styles.actions}>
                {restInPlan ? (
                  <Button onClick={() => void askPlanner()}>{t.focus.progress.wrapRest}</Button>
                ) : (
                  <Button onClick={() => void wrapUp()}>{t.focus.progress.wrapAction}</Button>
                )}
              </div>
            </>
          ) : (
            <p className={styles.hint}>{t.focus.progress.wrapClear}</p>
          )}
        </div>
      ) : null}

      {review && size !== 's' ? (
        <div className={styles.plan} data-testid="week-review">
          <div className={styles.planHead}>
            <span className={styles.planTitle}>{t.focus.progress.weekTitle}</span>
            {review.doneThisWeek > 0 ? (
              <span className={styles.est}>{t.focus.progress.weekDone(review.doneThisWeek)}</span>
            ) : null}
          </div>
          <p className={styles.hint}>
            {review.tone === 'more'
              ? t.focus.progress.weekMore(review.doneThisWeek - review.donePrevWeek)
              : review.tone === 'same'
                ? t.focus.progress.weekSame
                : review.tone === 'less'
                  ? t.focus.progress.weekLess
                  : t.focus.progress.weekNone}
            {review.bestDay
              ? ` ${t.focus.progress.weekBest(formatDay(review.bestDay.date, 'EEEE'), review.bestDay.count)}`
              : ''}
          </p>
        </div>
      ) : null}

      <Dialog open={choosing} onClose={() => setChoosing(false)} title={t.focus.plan.chooseTitle}>
        {(() => {
          const options = all
            .filter(
              (x) => !x.done && !x.someday && !x.parentId && !(x.plannedFor && x.plannedFor <= day),
            )
            .sort((a, b) => nextTier(a, day) - nextTier(b, day) || a.order - b.order)
            .slice(0, 12);
          return options.length === 0 ? (
            <p>{t.focus.plan.chooseNone}</p>
          ) : (
            <ul className={styles.rows}>
              {options.map((o) => (
                <li key={o.id} className={styles.row}>
                  <span>{mask(o.title)}</span>
                  <Button
                    onClick={() => {
                      void undoableWithToast(t.focus.plan.planned, t.focus.plan.planned, () =>
                        taskRepo.update(o.id, userPlannedFor(o, day)),
                      );
                      if (plan.free <= 1) setChoosing(false);
                    }}
                  >
                    {t.focus.plan.add}
                  </Button>
                </li>
              ))}
            </ul>
          );
        })()}
      </Dialog>
      {/* the calendar's birds on the wire, folded in with its appointments (living scenes, package 7; shown only where
          the overview lends this card the calendar's picture) */}
      <CardPicture widgetKey="calendar:today" />
    </WidgetBody>
  );
}

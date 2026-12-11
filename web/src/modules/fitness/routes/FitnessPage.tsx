import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useBackToPlan } from '@/core/entitylinks/returnTo';
import { useSearchParams } from 'react-router';
import { formatMinutes } from '@/core/i18n/format';
import { useWeekStart } from '@/core/settings/core';
import { addDaysStr, formatDay, nowTime, relativeDayLabel, today } from '@/core/time/dates';
import { now } from '@/core/time/now';
import { notDeleted } from '@/core/db/repo';
import type { Stored } from '@/core/db/types';
import { StartDataMenu } from '@/core/importer/StartDataMenu';
import { undoableWithToast } from '@/core/undo/withToast';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import {
  Button,
  EmptyState,
  GroupedList,
  Icon,
  ItemList,
  ItemRow,
  LeadPlate,
  MetaChips,
  PageAction,
  PageHeader,
  Tabs,
  useAdvancedMenuItem,
  useOpenParam,
} from '@/ui';
import { HeroFigure, HeroSlot, SignatureMark } from '@/ui/identity';
import { GoalDialog } from '../components/GoalDialog';
import { MealEditor, type MealTarget } from '../components/MealEditor';
import { SessionEditor, type SessionTarget } from '../components/SessionEditor';
import { WeekPlates } from '../components/WeekPlates';
import { WeekView } from '../components/WeekView';
import { ExercisesView } from '../components/ExercisesView';
import { LiveSession } from '../components/LiveSession';
import { PlanDialog } from '../components/PlanDialog';
import { planDays } from '../plan';
import { loadLive, saveLive, startLive, type LiveState } from '../live';
import {
  builtInExercises,
  kcalLine,
  kcalText,
  sessionTitle,
  useFitnessSettings,
  useMeals,
  useSessions,
  useTemplates,
} from '../data';
import {
  byDay,
  daySum,
  doneToday,
  exerciseSuggestions,
  isAhead,
  isLogged,
  latestSession,
  repeatSession,
  sessionMinutes,
  weekOf,
  weekSummary,
} from '../logic';
import { byWeek, daypartOf, mealsByDaypart, sessionPattern, stripDays } from './stage';
import { DayRing, NextUp, SessionCard, daypartIcon } from './StageParts';
import stage from './FitnessPage.module.css';
import { mealRepo, sessionRepo } from '../repo';
import type { Meal, Session } from '../schema';
import { tFitness } from '@/strings.fitness';

type View = 'training' | 'food' | 'week' | 'exercises';
/** How far back the lists and the week view go; older sessions come with „Ältere anzeigen“, 90 days a tap. */
const WINDOW_DAYS = 90;

/**
 * The logged sessions from before the window (their dates, newest first), each marked `fresh` when it was not there
 * when the page opened: one saved or moved back into the past while the page is open. A batch of more than three at
 * once (an import, a sync) is no „just saved“ and stays unmarked, so the list never jumps through someone's history.
 */
function useOlderSessions(from: string) {
  const known = useRef<{ from: string; ids: Set<string>; fresh: Set<string> } | undefined>(
    undefined,
  );
  return useLiveQuery(async () => {
    const rows = (await sessionRepo.table.where('date').below(from).toArray())
      .filter(notDeleted)
      .filter(isLogged);
    // A new day moves the window: what slid out of it is not new.
    if (known.current?.from !== from) {
      known.current = { from, ids: new Set(rows.map((r) => r.id)), fresh: new Set() };
    }
    const { ids, fresh } = known.current;
    const added = rows.filter((r) => !ids.has(r.id) && !fresh.has(r.id));
    for (const r of added) (added.length > 3 ? ids : fresh).add(r.id);
    return rows
      .map((r) => ({ date: r.date, fresh: fresh.has(r.id) }))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [from]);
}

/** How many 90-day windows (counted from today) reach back to `date`. */
function windowsFor(day: string, date: string): number {
  const days = (Date.parse(day) - Date.parse(date)) / 86_400_000;
  return Math.max(1, Math.ceil(days / WINDOW_DAYS));
}

export default function FitnessPage() {
  const [params, setParams] = useSearchParams();
  const prefs = useFitnessSettings();
  const raw = params.get('view');
  // `undefined` while `?view=food` cannot be decided yet: the stored preferences are still loading.
  const view: View | undefined =
    raw === 'week' || raw === 'exercises'
      ? raw
      : raw !== 'food'
        ? 'training'
        : prefs
          ? prefs.nutrition
            ? 'food'
            : 'training'
          : undefined;
  const day = today();
  const from = addDaysStr(day, -WINDOW_DAYS);
  // F6: „Ältere anzeigen“ loads 90 more days of the list; a session saved further back pulls the list to it.
  const older = useOlderSessions(from);
  const [more, setMore] = useState(1);
  const fresh = older?.filter((o) => o.fresh) ?? [];
  const reach = windowsFor(day, fresh.at(-1)?.date ?? day);
  const windows = Math.max(more, reach);
  const listFrom = addDaysStr(day, -WINDOW_DAYS * windows);
  const listed = useSessions(listFrom);
  // The week, the figures and „Wie letztes Mal“ stay on the window of today.
  const sessions = listed?.filter((s) => s.date >= from);
  const hasOlder = !!older?.some((o) => o.date < listFrom);
  const templates = useTemplates();
  const meals = useMeals(from);
  const weekStart = useWeekStart();
  // A week holding a session that was just saved opens, so the new entry is in sight.
  const freshWeeks = [...new Set(fresh.map((o) => weekOf(o.date, weekStart).from))].join();
  const opened = useRef(new Set<string>());
  useEffect(() => {
    // Once per week: a stored key unfolds a default-closed group, and the reader's fold works as usual afterwards.
    for (const from of freshWeeks ? freshWeeks.split(',') : []) {
      if (opened.current.has(from)) continue;
      opened.current.add(from);
      const key = `fitness-sessions:week-${from}`;
      if (!useUiStore.getState().closedGroups.includes(key))
        useUiStore.getState().toggleGroupOpen(key);
    }
  }, [freshWeeks]);
  const [session, setSession] = useState<SessionTarget>(null);
  const [meal, setMeal] = useState<MealTarget>(null);
  const [goalOpen, setGoalOpen] = useState(false);
  // „Einheit starten“: the running session of this device (kept across reloads) and whether it is shown.
  // A session left running on an earlier day is over: its sets are saved, only the local state goes.
  const [live, setLive] = useState<LiveState | undefined>(() => {
    const stored = loadLive();
    if (stored && stored.date < today()) return void saveLive(undefined);
    return stored;
  });
  const [liveOpen, setLiveOpen] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  /** Every change of the running session is kept on this device at once (reload, app switch). */
  const putLive = (next: LiveState | undefined) => {
    saveLive(next);
    setLive(next);
  };
  function start(from?: Pick<Session, 'title' | 'exercises'>, planId?: string) {
    setSession(null);
    // One running session per device: a second start opens the one that runs.
    if (!live) putLive(startLive(from, { date: day, time: nowTime(), now: now() }, planId));
    setLiveOpen(true);
    close();
  }
  useOpenParam(
    async (id) => (await sessionRepo.get(id)) ?? (await mealRepo.get(id)),
    (r) => {
      if ('kcal' in r) setMeal(r);
      else setSession(r);
    },
  );

  // `?new=session|meal|1` (Quick-Add, widget) opens the matching editor; closing drops the parameter.
  const wanted = params.get('new');
  const sessionTarget: SessionTarget =
    session ?? (wanted === 'session' || (wanted && wanted !== 'meal') ? 'new' : null);
  const mealTarget: MealTarget = meal ?? (wanted === 'meal' && prefs?.nutrition ? 'new' : null);
  // L6: opened from the plan's „Ganz öffnen“, the first close returns to that day's room.
  const { back: backToPlan } = useBackToPlan();
  const close = () => {
    setSession(null);
    setMeal(null);
    if (wanted) {
      const next = new URLSearchParams(params);
      next.delete('new');
      setParams(next, { replace: true });
    }
    // Last: the page's own parameters first, so its relative navigation never replaces the way back.
    backToPlan();
  };
  const setView = (v: View) => {
    const next = new URLSearchParams(params);
    if (v === 'training') next.delete('view');
    else next.set('view', v);
    setParams(next, { replace: true });
  };

  const week = weekSummary(sessions ?? [], weekOf(day, weekStart));
  const todayKcal = daySum(meals ?? [], day);
  // Only what already happened; a session planned for later is no „last time“.
  const last = latestSession((sessions ?? []).filter((s) => s.date <= day));

  // „Wie letztes Mal“ only while today has no session yet: a second tap would only log a copy.
  const canRepeat = !!last && !(sessions ?? []).some((s) => s.date === day && isLogged(s));
  const plans = (sessions ?? [])
    .filter((s) => !isLogged(s))
    .sort((a, b) => `${a.date} ${a.time ?? ''}`.localeCompare(`${b.date} ${b.time ?? ''}`));
  const planned = plans.filter((s) => isAhead(s, day));
  // Plans whose day has passed: folded away under „Wartet noch“, never a list of misses.
  const waiting = plans.filter((s) => !isAhead(s, day));
  const logged = (listed ?? []).filter(isLogged);
  const todayPlan = sessions && templates ? planDays(templates, sessions, day, day) : [];

  /** A planned session is done: it counts from now on, on today when it was planned for later. */
  async function markDone(s: Stored<Session>) {
    const done = tFitness.planned.logged(sessionTitle(s));
    await undoableWithToast(done, done, () => sessionRepo.update(s.id, doneToday(day)));
  }

  const advancedItem = useAdvancedMenuItem('fitness');
  // F2: a plate of the week strip filters the list to its day; a second tap shows every day again.
  const [chosen, setChosen] = useState<string | undefined>(undefined);
  const thisWeek = weekOf(day, weekStart);
  const planWeek = sessions && templates ? planDays(templates, sessions, day, thisWeek.to) : [];
  const strip = stripDays(thisWeek.from, sessions ?? [], planWeek, day, sessionTitle);
  // A day of another week (the week rolled over) or of a hidden stage is no filter any more.
  const picked =
    chosen && sessions?.length && strip.some((d) => d.date === chosen) ? chosen : undefined;
  const weekPlanned = strip.filter((d) => d.state === 'planned').length;
  const when = (s: Pick<Session, 'date' | 'time' | 'planned'>) => {
    const at = tFitness.card.when(relativeDayLabel(s.date, day), s.time ?? '');
    // A planned card says so in words: the dashed plate is a picture only (and gone under "Aufgeräumt").
    return s.planned ? tFitness.card.planned(at) : at;
  };
  const doneButton = (s: Stored<Session>) => (
    <Button
      size="sm"
      variant="ghost"
      aria-label={tFitness.planned.doneFor(sessionTitle(s))}
      onClick={() => void markDone(s)}
    >
      {tFitness.planned.done}
    </Button>
  );
  const cards = (items: readonly Stored<Session>[], foot?: (s: Stored<Session>) => ReactNode) => (
    <ul className={stage.cards} aria-label={tFitness.card.list}>
      {items.map((s) => (
        <li key={s.id} className={stage.cell}>
          <SessionCard
            title={sessionTitle(s)}
            when={when(s)}
            pattern={sessionPattern(s)}
            session={s}
            planned={!!s.planned}
            onOpen={() => setSession(s)}
            foot={foot?.(s)}
          />
        </li>
      ))}
    </ul>
  );

  // „Als Nächstes“: the running session, else today's plan day, else the next planned session (CONCEPT F2).
  const nextTemplate = !live ? todayPlan[0]?.template : undefined;
  const nextPlanned = !live && !nextTemplate ? planned[0] : undefined;
  const startLabel = (
    <>
      <Icon name="play" size={18} />
      {tFitness.plan.start}
    </>
  );
  const nextUp = live ? (
    <NextUp
      kind="live"
      testId="fitness-live-banner"
      title={live.title ?? live.exercises[0]?.name ?? tFitness.untitled}
      when={tFitness.live.banner(live.time)}
      pattern={sessionPattern(live)}
      session={live}
      steps={live.exercises.map((e, i) =>
        i === live.index ? 'part' : e.log?.length ? 'done' : 'open',
      )}
      actions={
        <Button variant="secondary" onClick={() => setLiveOpen(true)}>
          <Icon name="play" size={18} />
          {tFitness.live.resume}
        </Button>
      }
    />
  ) : nextTemplate ? (
    <NextUp
      kind="plan"
      testId="fitness-today-plan"
      title={nextTemplate.title}
      when={tFitness.next.plan}
      pattern={sessionPattern(nextTemplate)}
      session={nextTemplate}
      actions={
        <Button
          variant="secondary"
          aria-label={tFitness.plan.startFor(nextTemplate.title)}
          onClick={() => start(nextTemplate)}
        >
          {startLabel}
        </Button>
      }
    />
  ) : nextPlanned ? (
    <NextUp
      kind="planned"
      testId="fitness-next"
      title={sessionTitle(nextPlanned)}
      when={tFitness.next.when(relativeDayLabel(nextPlanned.date, day), nextPlanned.time ?? '')}
      pattern={sessionPattern(nextPlanned)}
      session={nextPlanned}
      actions={
        <>
          {/* Started today only: the live view writes into this plan, on today. */}
          {nextPlanned.date === day ? (
            <Button
              variant="secondary"
              aria-label={tFitness.plan.startFor(sessionTitle(nextPlanned))}
              onClick={() => start(nextPlanned, nextPlanned.id)}
            >
              {startLabel}
            </Button>
          ) : null}
          <Button
            size="sm"
            variant="secondary"
            aria-label={tFitness.planned.doneFor(sessionTitle(nextPlanned))}
            onClick={() => void markDone(nextPlanned)}
          >
            {tFitness.planned.done}
          </Button>
        </>
      }
    />
  ) : null;
  const plannedRest = planned.filter((s) => s.id !== nextPlanned?.id);
  const showStage = !!sessions && (sessions.length > 0 || !!live || planWeek.length > 0);
  const pickedItems = picked
    ? (sessions ?? [])
        .filter((s) => s.date === picked)
        .sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''))
    : [];
  const pickedPlan = picked ? strip.find((d) => d.date === picked)?.plan : undefined;
  const todayParts = mealsByDaypart(meals ?? [], day);
  const mealRow = (m: Stored<Meal>) => (
    <ItemRow
      key={m.id}
      title={m.text}
      lead={<LeadPlate icon={daypartIcon(daypartOf(m.time))} />}
      meta={
        <MetaChips
          items={[
            ...(m.time ? [{ icon: 'clock' as const, label: m.time }] : []),
            { icon: 'flame' as const, label: t.fitness.line.kcal(kcalText(m.kcal)) },
          ]}
        />
      }
      onOpen={() => setMeal(m)}
    />
  );
  async function repeatLast() {
    if (!last) return;
    const done = tFitness.repeated(sessionTitle(last));
    await undoableWithToast(done, done, () => sessionRepo.create(repeatSession(last, day)));
  }

  const noSessions = !!listed && !!older && listed.length === 0 && !hasOlder;
  const noMeals = !!meals && meals.length === 0;
  const views: readonly View[] = prefs?.nutrition
    ? ['training', 'exercises', 'food', 'week']
    : ['training', 'exercises', 'week'];
  return (
    <>
      <PageHeader
        title={t.fitness.meta.name}
        // „Woche“ and „Übungen“ start with a short row at the left (the week switch, the search): the phone's "⋯" menu
        // lies beside it. „Training“ and „Essen“ start with their full-width stage (F2), so the menu keeps its own row.
        besideContent={view === 'week' || view === 'exercises'}
        views={
          // The tabs depend on the preferences („Essen“ only with calorie tracking), so they wait for them.
          prefs && view ? (
            <Tabs
              label={tFitness.tabs.label}
              value={view}
              options={views.map((v) => ({ value: v, label: tFitness.tabs[v] }))}
              onChange={setView}
            />
          ) : undefined
        }
      >
        {!view ? null : view !== 'food' ? (
          <PageAction
            short={t.nav.plusThings.session}
            variant={view === 'training' && noSessions ? 'secondary' : 'primary'}
            onClick={() => setSession('new')}
          >
            <Icon name="plus" size={18} />
            {tFitness.addSession}
          </PageAction>
        ) : (
          <PageAction
            short={t.nav.plusThings.meal}
            variant={noMeals ? 'secondary' : 'primary'}
            onClick={() => setMeal('new')}
          >
            <Icon name="plus" size={18} />
            {tFitness.addMeal}
          </PageAction>
        )}
        {/* ⋯: what is occasional (repeat the last session, the calorie goal), then Importieren and the setup. */}
        <StartDataMenu
          moduleId="fitness"
          items={[
            ...(view === 'training'
              ? [
                  {
                    id: 'start',
                    label: live ? tFitness.live.resume : tFitness.live.start,
                    onSelect: () => start(),
                  },
                ]
              : []),
            ...(view === 'training' || view === 'week'
              ? [{ id: 'plan', label: tFitness.plan.open, onSelect: () => setPlanOpen(true) }]
              : []),
            ...(view === 'training' && canRepeat && last
              ? [
                  {
                    id: 'repeat',
                    label: tFitness.repeat(sessionTitle(last)),
                    onSelect: () => void repeatLast(),
                  },
                ]
              : []),
            ...(view === 'food'
              ? [{ id: 'goal', label: tFitness.goal.open, onSelect: () => setGoalOpen(true) }]
              : []),
            advancedItem,
          ]}
        />
      </PageHeader>
      {sessions && meals && view && view !== 'week' ? (
        <HeroSlot area="figure">
          {view !== 'food' ? (
            <HeroFigure
              label={tFitness.figure.week}
              value={String(week.count)}
              unit={tFitness.figure.sessions(week.count)}
              detail={week.minutes ? formatMinutes(week.minutes, { compact: true }) : undefined}
              testId="fitness-week"
            />
          ) : (
            <HeroFigure
              label={tFitness.figure.today}
              value={kcalText(todayKcal)}
              unit="kcal"
              detail={prefs?.kcalGoal ? kcalLine(todayKcal, prefs.kcalGoal) : undefined}
              testId="fitness-kcal"
            />
          )}
        </HeroSlot>
      ) : null}
      {!prefs || !view ? null : view === 'week' ? (
        <WeekView
          day={day}
          weekStart={weekStart}
          sessions={sessions ?? []}
          meals={meals ?? []}
          nutrition={prefs.nutrition}
          loadedFrom={from}
          templates={templates ?? []}
        />
      ) : view === 'exercises' ? (
        <ExercisesView day={day} />
      ) : view === 'training' ? (
        <div className={stage.wrap}>
          {showStage ? (
            <div className={stage.stage} data-next={nextUp ? '' : undefined}>
              <section className={stage.week} aria-labelledby="fitness-stage-head">
                <h2 id="fitness-stage-head" className={stage.stageHead}>
                  {tFitness.stage.label}
                  <span className={stage.stageSum}>
                    {tFitness.week.range(
                      formatDay(thisWeek.from, 'd. MMM'),
                      formatDay(thisWeek.to, 'd. MMM'),
                    )}
                  </span>
                </h2>
                <WeekPlates
                  days={strip}
                  day={day}
                  selected={picked}
                  // Without a session yet (a plan only) there is no list to filter: the strip is a picture.
                  onSelect={sessions?.length ? setChosen : undefined}
                  label={tFitness.stage.strip}
                  testId="fitness-week-strip"
                />
                {week.count || weekPlanned ? (
                  <ul className={stage.weekChips}>
                    {week.count ? (
                      <li className={stage.chip}>
                        <Icon name="dumbbell" size={16} />
                        <span>
                          {tFitness.week.sessions(
                            week.count,
                            week.minutes ? formatMinutes(week.minutes, { compact: true }) : '',
                          )}
                        </span>
                      </li>
                    ) : null}
                    {weekPlanned ? (
                      <li className={stage.chip}>
                        <Icon name="calendar" size={16} />
                        <span>{tFitness.week.planned(weekPlanned)}</span>
                      </li>
                    ) : null}
                  </ul>
                ) : null}
              </section>
              {nextUp}
            </div>
          ) : null}
          {noSessions ? (
            <EmptyState
              title={tFitness.empty.training}
              testId="fitness-empty"
              motif={<SignatureMark id="dumbbell" size={64} />}
            >
              <p>{tFitness.empty.trainingHint}</p>
              <Button variant="primary" onClick={() => setSession('new')}>
                {tFitness.empty.trainingAdd}
              </Button>
            </EmptyState>
          ) : null}
          {picked ? (
            <section
              aria-label={tFitness.stage.dayList(formatDay(picked, 'EEEE, d. MMM'))}
              data-testid="fitness-day"
            >
              <div className={stage.dayBar}>
                <h2>{formatDay(picked, 'EEEE, d. MMM')}</h2>
                <Button size="sm" variant="ghost" onClick={() => setChosen(undefined)}>
                  {tFitness.stage.showAll}
                </Button>
              </div>
              {pickedItems.length ? (
                cards(pickedItems, (s) => (s.planned && !isAhead(s, day) ? doneButton(s) : null))
              ) : (
                <p className={stage.hint}>
                  {pickedPlan ? tFitness.plan.week(pickedPlan.title) : tFitness.stage.dayEmpty}
                </p>
              )}
            </section>
          ) : listed && (listed.length > 0 || hasOlder) ? (
            <>
              <GroupedList
                listId="fitness-sessions"
                label={tFitness.list.training}
                groups={[
                  ...(plannedRest.length
                    ? [
                        {
                          id: 'planned',
                          label: tFitness.planned.group,
                          count: plannedRest.length,
                          children: cards(plannedRest),
                        },
                      ]
                    : []),
                  ...(waiting.length
                    ? [
                        {
                          id: 'waiting',
                          label: tFitness.planned.waiting,
                          count: waiting.length,
                          defaultClosed: true,
                          children: cards(waiting, doneButton),
                        },
                      ]
                    : []),
                  ...byWeek(logged, day, weekStart).map((w) => {
                    const minutes = w.items.reduce((m, s) => m + sessionMinutes(s), 0);
                    return {
                      id: `week-${w.from}`,
                      label:
                        w.which === 'this'
                          ? tFitness.weeks.this
                          : w.which === 'last'
                            ? tFitness.weeks.last
                            : tFitness.week.range(
                                formatDay(w.from, 'd. MMM'),
                                formatDay(w.to, 'd. MMM'),
                              ),
                      count: w.items.length,
                      // Older weeks wait folded: the page opens with this week and the last.
                      ...(w.which === 'older' ? { defaultClosed: true } : {}),
                      ...(minutes ? { detail: formatMinutes(minutes, { compact: true }) } : {}),
                      children: cards(w.items),
                    };
                  }),
                ]}
              />
              {hasOlder ? (
                <div className={stage.older}>
                  <Button variant="secondary" onClick={() => setMore(windows + 1)}>
                    {tFitness.list.older}
                  </Button>
                </div>
              ) : null}
            </>
          ) : null}
        </div>
      ) : (
        <div className={stage.wrap}>
          {noMeals ? (
            <EmptyState
              title={tFitness.empty.food}
              testId="fitness-food-empty"
              motif={<SignatureMark id="dumbbell" size={64} />}
            >
              <p>{tFitness.empty.foodHint}</p>
              <Button variant="primary" onClick={() => setMeal('new')}>
                {tFitness.empty.foodAdd}
              </Button>
            </EmptyState>
          ) : meals ? (
            <DayRing
              parts={todayParts}
              kcal={todayKcal}
              goal={prefs.kcalGoal}
              foot={
                prefs.kcalGoal ? undefined : (
                  <Button size="sm" variant="ghost" onClick={() => setGoalOpen(true)}>
                    {tFitness.food.setGoal}
                  </Button>
                )
              }
            />
          ) : null}
          {meals && meals.length > 0 ? (
            <GroupedList
              listId="fitness-meals"
              label={tFitness.list.food}
              groups={[
                // Today by time of day (the ring's parts), every earlier day as one group.
                ...todayParts.map((p) => ({
                  id: `today-${p.part}`,
                  label: tFitness.food.parts[p.part],
                  count: p.items.length,
                  detail: tFitness.list.dayKcal(kcalText(p.kcal)),
                  children: <ItemList>{p.items.map(mealRow)}</ItemList>,
                })),
                ...byDay(meals.filter((m) => m.date !== day)).map(([date, items]) => ({
                  id: date,
                  label: relativeDayLabel(date, day),
                  count: items.length,
                  detail: tFitness.list.dayKcal(kcalText(daySum(items, date))),
                  children: <ItemList>{items.map(mealRow)}</ItemList>,
                })),
              ]}
            />
          ) : null}
        </div>
      )}

      <SessionEditor
        target={sessionTarget}
        sessions={sessions ?? []}
        templates={templates ?? []}
        onClose={close}
        // While a session runs, the form offers no second start (its fields would be lost).
        onStart={live ? undefined : start}
      />
      <LiveSession
        state={liveOpen ? live : undefined}
        sessions={sessions ?? []}
        restSec={prefs?.restSec ?? 90}
        own={exerciseSuggestions(sessions ?? [], builtInExercises()).filter(
          (n) => !builtInExercises().includes(n),
        )}
        onChange={putLive}
        onClose={() => setLiveOpen(false)}
        onEnd={() => {
          putLive(undefined);
          setLiveOpen(false);
        }}
      />
      <MealEditor target={mealTarget} meals={meals ?? []} onClose={close} />
      <PlanDialog
        open={planOpen}
        templates={templates ?? []}
        weekStart={weekStart}
        onClose={() => setPlanOpen(false)}
      />
      <GoalDialog
        open={goalOpen}
        current={prefs?.kcalGoal ?? 0}
        onClose={() => setGoalOpen(false)}
      />
    </>
  );
}

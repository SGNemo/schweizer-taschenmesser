import { PlanMarkLink, usePlanMarks } from '@/core/entitylinks/PlanMark';
import type { PlanMarkState } from '@/core/entitylinks/planMarkRead';
import { useBackToPlan } from '@/core/entitylinks/returnTo';
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import { StartDataMenu } from '@/core/importer/StartDataMenu';
import { describeRecurrence } from '@/core/recurrence/describe';
import { relativeDayLabel, today } from '@/core/time/dates';
import { t } from '@/strings';
import {
  Badge,
  Button,
  EmptyState,
  GroupedList,
  Icon,
  LeadPlate,
  MetaChips,
  PageAction,
  PageHeader,
  StepDots,
  Tabs,
  useOpenParam,
  type DotState,
  type IconName,
  type MetaChip,
} from '@/ui';
import { HeroFigure, HeroSlot, SignatureMark } from '@/ui/identity';
import { markDone } from '../actions';
import { RoutineEditor, type RoutineTarget } from '../components/RoutineEditor';
import { DAYPART_ICONS, RoutineRun } from '../components/RoutineRun';
import {
  doneSteps,
  groupByRoom,
  isDue,
  sortRoutines,
  stepsOf,
  whoseTurn,
  type StoredRoutine,
  turnDayOf,
} from '../logic';
import { routineRepo } from '../repo';
import { DAYPARTS, type Daypart } from '../schema';
import { isStartId } from '../starts';
import styles from './RoutinesPage.module.css';
import { tRoutines } from '@/strings.routines';

// comfort-custom-row: routines are step cards (plate, step dots, „Los“; R1) and rooms are tiles, not one-line rows.
type View = 'due' | 'all';
type Slot = Daypart | 'any';

/**
 * The icon of a room by its name (R1: rooms as tiles). Room names are free text, so a few common words in German and
 * English pick a picture of the kind of room; anything else is a place pin.
 */
const ROOM_ICONS: [RegExp, IconName][] = [
  [/bad|bath|wc|dusche|shower|toilet/i, 'droplets'],
  [/küche|kitchen|koch/i, 'flame'],
  [/schlaf|bed/i, 'moon'],
  [/wohn|living|lounge/i, 'home'],
  [/flur|diele|hall|eingang|entrance/i, 'footprints'],
  [/garten|balkon|terrasse|garden|balcony|terrace|yard/i, 'sun'],
  [/keller|abstell|dachboden|speicher|cellar|basement|storage|attic/i, 'package'],
  [/büro|arbeits|office|study/i, 'monitor'],
  [/kinder|kids|nursery|spiel/i, 'puzzle'],
  [/wasch|wäsche|laundry/i, 'wind'],
  [/auto|garage|car/i, 'car'],
];

export function roomIcon(room: string): IconName {
  if (!room) return 'grid';
  return ROOM_ICONS.find(([re]) => re.test(room))?.[1] ?? 'mapPin';
}

/** „Dran“ by time of day (R1): morning · midday · evening · any time, empty slots left out, order kept within. */
export function groupByDaypart<T extends { daypart?: Daypart }>(
  list: readonly T[],
): { slot: Slot; items: T[] }[] {
  return [...DAYPARTS, 'any' as const]
    .map((slot) => ({
      slot,
      items: list.filter((r) => (r.daypart ?? 'any') === slot),
    }))
    .filter((g) => g.items.length > 0);
}

/** The step dots of a turn: a ticked step is done, the rest open. */
export function stepStates(r: StoredRoutine): DotState[] {
  const done = doneSteps(r);
  return stepsOf(r).map((s) => (done.has(s.id) ? 'done' : 'open'));
}

export default function RoutinesPage() {
  const routines = useLiveQuery(() => routineRepo.active().toArray(), []);
  const [view, setView] = useState<View>('due');
  const [room, setRoom] = useState<string | null>(null);
  const [target, setTarget] = useState<RoutineTarget>(null);
  const [running, setRunning] = useState<string | null>(null);
  // A link to a routine (search, plan) opens its steps when it has some, else its form.
  useOpenParam(
    (id) => routineRepo.get(id),
    (r) => (stepsOf(r).length > 0 ? setRunning(r.id) : setTarget(r)),
  );
  const [params, setParams] = useSearchParams();
  const day = today();

  // `?new=1` (Quick-Add, the widget's empty state) opens the dialog, `?new=morning` with a start filled in.
  const newParam = params.get('new');
  const openTarget =
    target ??
    (newParam ? { draft: true as const, start: isStartId(newParam) ? newParam : undefined } : null);
  // L6: opened from the plan's „Ganz öffnen“, the first close returns to that day's room.
  const { back: backToPlan } = useBackToPlan();
  const close = () => {
    setTarget(null);
    if (params.get('new')) setParams({}, { replace: true });
    backToPlan();
  };

  const sorted = useMemo(() => sortRoutines(routines ?? [], day), [routines, day]);
  const due = sorted.filter((r) => isDue(r, day));
  const byRoom = useMemo(() => groupByRoom(sorted), [sorted]);
  const rooms = useMemo(() => byRoom.flatMap((g) => (g.room ? [g.room] : [])), [byRoom]);
  // A room that went away (its last routine moved or deleted) no longer filters.
  const picked = room !== null && byRoom.some((g) => g.room === room) ? room : null;
  const none = !!routines && routines.length === 0;
  // „Im Plan · Mi“ (planner hub 2, 10b): one read for every routine (its turns are planned as `<id>:<due>`).
  // Planner day room 2a (CONCEPT-LINKS L5): a turn stands in the plan by the routine's rule – no row needed for the
  // day mark; it leads to the turn's row key.
  const marks = usePlanMarks(
    'routines',
    sorted.map((r) => {
      const on = turnDayOf(r, day);
      return on
        ? { id: r.id, fallbackDay: on, fallbackKey: `routines:${r.id}:${r.dueDate}` }
        : { id: r.id };
    }),
  );

  const cards = (list: readonly StoredRoutine[], label: string) => (
    <ul className={styles.cards} aria-label={label}>
      {list.map((r) => (
        <li key={r.id} className={styles.cell}>
          <RoutineCard
            r={r}
            day={day}
            mark={marks?.get(r.id)}
            onOpen={() => setTarget(r)}
            onRun={() => setRunning(r.id)}
          />
        </li>
      ))}
    </ul>
  );

  return (
    <>
      <PageHeader
        title={t.routines.meta.name}
        // Each view starts with a group heading or a short line at the left: the phone's "⋯" lies beside it.
        besideContent={!none}
        views={
          <Tabs
            label={tRoutines.views.label}
            value={view}
            options={[
              { value: 'due' as const, label: tRoutines.views.due },
              { value: 'all' as const, label: tRoutines.views.all },
            ]}
            onChange={setView}
          />
        }
      >
        {/* While there is no routine, the empty state holds the one filled step. */}
        <PageAction
          short={t.routines.meta.quickAdd}
          variant={none ? 'secondary' : 'primary'}
          onClick={() => setTarget({ draft: true })}
        >
          <Icon name="plus" size={18} />
          {tRoutines.add}
        </PageAction>
        <StartDataMenu moduleId="routines" />
      </PageHeader>
      {routines && !none ? (
        <HeroSlot area="figure">
          <HeroFigure
            value={String(due.length)}
            unit={tRoutines.due}
            detail={tRoutines.figureDetail(routines.length)}
            testId="routines-due"
          />
        </HeroSlot>
      ) : null}

      {none ? (
        <EmptyState
          title={tRoutines.empty}
          testId="routines-empty"
          motif={<SignatureMark id="cycle" size={64} />}
        >
          <Button variant="primary" onClick={() => setTarget({ draft: true })}>
            {tRoutines.addFirst}
          </Button>
        </EmptyState>
      ) : view === 'due' ? (
        due.length === 0 ? (
          <EmptyState title={tRoutines.nothingDue} testId="routines-nothing-due" />
        ) : (
          <GroupedList
            listId="routines-due"
            label={tRoutines.views.due}
            groups={groupByDaypart(due).map((g) => ({
              id: g.slot,
              label: tRoutines.slots[g.slot],
              count: g.items.length,
              children: cards(g.items, tRoutines.slots[g.slot]),
            }))}
          />
        )
      ) : (
        <>
          {routines ? (
            // The view starts with a short heading at the left: the phone's "⋯" lies beside it.
            <>
              <h2 className={styles.roomsHead}>{tRoutines.rooms.label}</h2>
              <div className={styles.rooms} role="group" aria-label={tRoutines.rooms.label}>
                {byRoom.map((g) => (
                  <RoomTile
                    key={g.room || 'none'}
                    room={g.room}
                    items={g.items}
                    day={day}
                    pressed={picked === g.room}
                    onPick={() => setRoom(picked === g.room ? null : g.room)}
                  />
                ))}
              </div>
            </>
          ) : null}
          <GroupedList
            listId="routines-rooms"
            label={tRoutines.views.all}
            groups={byRoom
              .filter((g) => picked === null || g.room === picked)
              .map((g) => ({
                id: g.room || 'none',
                label: g.room || tRoutines.noRoom,
                count: g.items.length,
                children: cards(g.items, g.room || tRoutines.noRoom),
              }))}
          />
        </>
      )}

      <RoutineEditor target={openTarget} rooms={rooms} onClose={close} />
      <RoutineRun
        id={running}
        onClose={() => {
          setRunning(null);
          backToPlan();
        }}
        onEdit={(r) => {
          setRunning(null);
          setTarget(r);
        }}
      />
    </>
  );
}

/**
 * A routine as a step card (R1, P4–P6): the plate says whose turn it is (initials) or, with nobody named, the time of
 * day; two chips with an icon carry the facts, the step dots how far this turn got; the foot holds the state word and
 * the one action – „Los“ into the steps, or „Erledigt“ for a chore without steps. The title opens the form.
 */
function RoutineCard({
  r,
  day,
  mark,
  onOpen,
  onRun,
}: {
  r: StoredRoutine;
  day: string;
  mark?: PlanMarkState | null;
  onOpen: () => void;
  onRun: () => void;
}) {
  const who = whoseTurn(r);
  const dueNow = isDue(r, day);
  const states = stepStates(r);
  const ticked = states.filter((s) => s === 'done').length;
  const chips: MetaChip[] = [
    ...(who ? [{ icon: 'users' as const, label: tRoutines.turnOf(who) }] : []),
    ...(r.daypart
      ? [{ icon: DAYPART_ICONS[r.daypart], label: tRoutines.dayparts[r.daypart] }]
      : []),
    { icon: 'repeat', label: describeRecurrence(r.repeat) },
  ];
  return (
    <article className={styles.card} data-testid="routine-card" data-due={dueNow ? '' : undefined}>
      <div className={styles.head}>
        {who ? (
          <LeadPlate name={who} label={tRoutines.turnOf(who)} />
        ) : (
          <LeadPlate icon={DAYPART_ICONS[r.daypart ?? 'any']} />
        )}
        <button type="button" className={styles.title} onClick={onOpen}>
          <span className={styles.name}>{r.name}</span>
        </button>
      </div>
      <p className={styles.meta}>
        <MetaChips items={chips} />
      </p>
      {states.length > 0 ? (
        <p className={styles.dots}>
          <StepDots steps={states} />
        </p>
      ) : null}
      {mark ? (
        <p className={styles.meta}>
          <PlanMarkLink state={mark} />
        </p>
      ) : null}
      <div className={styles.foot}>
        {/* "dran" is a calm word on a neutral badge: no red, no count of days. */}
        {dueNow ? (
          <Badge>{tRoutines.due}</Badge>
        ) : (
          <span className={styles.when}>
            {/* Said for screen readers: the date is the next time, not the last. */}
            <span className="sr-only">{tRoutines.fields.dueDate}: </span>
            {relativeDayLabel(r.dueDate, day)}
          </span>
        )}
        {/* A routine with steps is gone through step by step; one without is ticked as a whole. */}
        {states.length ? (
          <Button
            size="sm"
            variant={dueNow ? 'secondary' : 'ghost'}
            aria-label={tRoutines.run.startFor(r.name)}
            onClick={onRun}
          >
            <Icon name="play" size={16} />
            {ticked ? tRoutines.run.resume : tRoutines.run.start}
          </Button>
        ) : (
          <Button
            size="sm"
            variant={dueNow ? 'secondary' : 'ghost'}
            aria-label={tRoutines.doneFor(r.name)}
            onClick={() => void markDone(r)}
          >
            {tRoutines.done}
          </Button>
        )}
      </div>
    </article>
  );
}

/**
 * A room as a tile (R1, P3): its picture, its name, how many routines live there and the one that comes next. A press
 * shows only that room's cards below; a second press shows all again.
 */
function RoomTile({
  room,
  items,
  day,
  pressed,
  onPick,
}: {
  room: string;
  items: readonly StoredRoutine[];
  day: string;
  pressed: boolean;
  onPick: () => void;
}) {
  // `items` come sorted: due ones first, then by day and time of day.
  const next = items[0];
  const name = room || tRoutines.noRoom;
  return (
    <button
      type="button"
      className={styles.room}
      aria-pressed={pressed}
      data-testid="routine-room"
      onClick={onPick}
    >
      <LeadPlate icon={roomIcon(room)} />
      <span className={styles.roomText}>
        <span className={styles.roomName}>{name}</span>
        <span className={styles.roomCount}>{tRoutines.rooms.count(items.length)}</span>
        {next ? (
          <span className={styles.roomNext}>
            {isDue(next, day)
              ? tRoutines.rooms.dueNow(next.name)
              : tRoutines.rooms.next(next.name, relativeDayLabel(next.dueDate, day))}
          </span>
        ) : null}
      </span>
    </button>
  );
}

/** The actions of one row: later, break, estimate, move, lock, show/leave out, deadline marks. */
import { recordWrite } from '@/core/db/recorder';
import { randomId } from '@/core/db/util';
import { formatMinutes } from '@/core/i18n/format';
import { plannableSource, type PlannableEntry } from '@/core/modules/contributions';
import { addDays } from '@/core/plan/dates';
import { dayName, partWord } from '@/core/plan/explain';
import type { DayPart } from '@/core/plan/types';
import { today } from '@/core/time/now';
import { bus } from '@/core/events';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { assignmentRepo, dayRepo, itemKeyOf, itemRepo, putRow } from '../repo';
import { activeSources } from '../services';
import { tPlanner } from '@/strings.planner';
import { dayPatch } from './days';
import { dayNote } from './field';
import { PLANNER } from './requested';
import { act, itemPatch, layOn, rowOf, rowsOf, short, source } from './run';

/**
 * „Später“: the thing's row moves to the day after the one it lies on, never before tomorrow. Nothing else moves and
 * „fest“ stays with it. False for a source without a date.
 */
export async function later(e: PlannableEntry, titles: Record<string, string>): Promise<boolean> {
  const s = await source(e.moduleId);
  if (!s?.onAssign) return false;
  // The thing's row moves to the day after the one it lies on, never before tomorrow; nothing else moves and
  // „fest“ stays with it.
  // A dated turn without a row lies on its source's day.
  const on = (await rowsOf(itemKeyOf(e.moduleId, e.id))).map((r) => r.date).sort()[0] ?? e.day;
  const to = addDays(on && on > today() ? on : today(), 1);
  return act(tPlanner.toast.later, await laidLine(e, to), titles, () => layOn(e, to));
}

/** The lengths „Als Pause …“ offers (minutes): 1 h · 2 h · 3 h. */
export const BREAK_CHOICES = [60, 120, 180] as const;
/** The estimates „Dauer …“ offers: the ToDo editor's values (`todos/components/TaskEditor.tsx` `ESTIMATES`). */
export const ESTIMATE_CHOICES = [5, 15, 30, 60] as const;

/**
 * „Als Pause …“ (use case „Wochenende retten“, package 4a): the thing becomes a blocker of `min` minutes on
 * `date` with its title, and the source removes it (`onRemove`) – leisure never waits as an open task. No
 * planner field and no engine case: a blocker is what the plan already knows. One undo brings back the thing,
 * its plan and takes the blocker out again. False for a source that cannot remove (an invoice stays).
 */
export async function asBreak(
  e: PlannableEntry,
  date: string,
  min: number,
  titles: Record<string, string>,
): Promise<boolean> {
  const s = await source(e.moduleId);
  if (!s?.onRemove) return false;
  const length = formatMinutes(min, { compact: true });
  return act(
    t.planner.row.asBreak,
    tPlanner.toast.asBreak(short(e.title), dayName(date), length),
    titles,
    async () => {
      // The thing goes first: a second tap or a thing removed on another device adds no second blocker.
      const restore = await s.onRemove!(e.id);
      if (!restore) return;
      // The source's own undo joins this action: a source whose removal is no recorded write comes back too – also
      // when the blocker's write fails (`undoable` replays the recorded steps): never removed without its blocker.
      recordWrite(restore);
      const row = await dayRepo.get(date);
      await dayPatch(date, {
        blockers: [...(row?.blockers ?? []), { id: randomId(), label: e.title, min }],
      });
    },
    { leadOnly: true },
  );
}

/** „Dauer …“: the thing's estimate through its source (like the sentence op `duration`). */
export async function setEstimate(
  e: PlannableEntry,
  min: number,
  titles: Record<string, string>,
): Promise<boolean> {
  // A pile row (package 2) is the planner's own thing: its length lives on its own item row.
  if (e.moduleId === PLANNER)
    return act(
      t.planner.row.estimate,
      tPlanner.toast.estimate(short(e.title), formatMinutes(min, { compact: true })),
      titles,
      () => itemPatch(e, { durationMin: min, measured: undefined }),
    );
  const s = await source(e.moduleId);
  if (!s?.onEstimate) return false;
  return act(
    t.planner.row.estimate,
    tPlanner.toast.estimate(short(e.title), formatMinutes(min, { compact: true })),
    titles,
    async () => {
      await s.onEstimate!(e.id, min);
      // A length the plan held itself would hide the new estimate (`run.ts`: the item row wins).
      const key = itemKeyOf(e.moduleId, e.id);
      if ((await itemRepo.get(key))?.durationMin !== undefined)
        await itemPatch(e, { durationMin: undefined, measured: undefined });
    },
  );
}

/**
 * „Tagesabschnitt …“ (package 4b): Vormittag / Nachmittag / Abend or none, on the planner's own row. Orders
 * the thing inside its day (and, with a window, where it sits); the engine never moves its day for it.
 */
export const setPart = (
  e: PlannableEntry,
  part: DayPart | undefined,
  titles: Record<string, string>,
) =>
  act(
    t.planner.row.dayPart,
    part
      ? tPlanner.toast.part(short(e.title), partWord(part))
      : tPlanner.toast.partCleared(short(e.title)),
    titles,
    () => itemPatch(e, { part }),
    { leadOnly: true },
  );

/**
 * „Verschieben …“, `M` and a drop on a day (package 5): the thing lies on that day and nothing else moves; one undo. A
 * full or kept-free target says so in the toast – the one live message of the move.
 */
export async function moveTo(e: PlannableEntry, date: string, titles: Record<string, string>) {
  const line = await laidLine(e, date);
  const plain = line === tPlanner.toast.laid(dayName(date));
  return act(t.planner.row.move, line, titles, () => layOn(e, date), {
    leadAfter: (run) => dayNote(date, run, plain ? undefined : line),
  });
}

/**
 * The toast of a move by hand: „Liegt auf Mi“ – or, for a thing that is „fest“, „Steuer liegt auf Mi · fest“: the lock
 * moved with it (it binds proposals, not him), never released silently.
 */
async function laidLine(e: Pick<PlannableEntry, 'moduleId' | 'id' | 'title'>, date: string) {
  const locked = (await rowsOf(itemKeyOf(e.moduleId, e.id))).some((r) => r.locked);
  return locked
    ? tPlanner.toast.laidLocked(short(e.title), dayName(date))
    : tPlanner.toast.laid(dayName(date));
}

/**
 * „Verschieben …“ of an appointment (QA 7 P28): the calendar lays its event on `to` (`calendar.moveRequested`); the
 * planner writes nothing of its own. The toast names it and carries the undo – the same request back. The calendar may
 * decline (the event moved or went meanwhile); the menu offers single events of today or later only, so that is rare.
 */
export async function moveAppointment(title: string, eventId: string, from: string, to: string) {
  await bus.emit('calendar.moveRequested', { eventId, from, to });
  useUiStore.getState().toast(tPlanner.appointment.moved(short(title), dayName(to)), {
    label: t.ui.undo,
    run: () => {
      void bus
        .emit('calendar.moveRequested', { eventId, from: to, to: from })
        .then(() => useUiStore.getState().toast(t.ui.undone));
    },
  });
}

/**
 * „Hierher legen“ (the muted row „In ToDos: Do“) and „Übernehmen“ of a chip „Vorschlag: Do“: the thing lies on that
 * day. The same move as „Verschieben …“ – one row, one undo; the ToDo hears the day as for every laid thing.
 */
export async function layHere(e: PlannableEntry, date: string, titles: Record<string, string>) {
  const line = await laidLine(e, date);
  const plain = line === tPlanner.toast.laid(dayName(date));
  // A full or kept-free day says so, as when entering in the field.
  return act(tPlanner.chips.place, line, titles, () => layOn(e, date), {
    leadAfter: (run) => dayNote(date, run, plain ? undefined : line),
  });
}

/** „Fest an diesem Tag“ / „Nicht mehr fest“: the lock on the thing's rows. No proposal takes a thing that is fest. */
export async function setLocked(
  e: PlannableEntry,
  locked: boolean,
  titles: Record<string, string>,
  /** The day the row shows on: a dated turn without a stored row gets its row there (CONCEPT-MIGRATION §6). */
  shownOn?: string,
): Promise<boolean> {
  // The toast names the day the thing lies on („Fest am Mi“).
  const on = (await rowsOf(itemKeyOf(e.moduleId, e.id))).map((r) => r.date).sort()[0] ?? shownOn;
  // Nothing lies anywhere: nothing to lock, no toast, no undo entry.
  if (on === undefined) return false;
  return act(
    locked ? t.planner.row.pin(dayName(on)) : t.planner.row.unpin,
    locked ? tPlanner.toast.pinned(dayName(on ?? today())) : tPlanner.toast.unpinned,
    titles,
    async () => {
      const key = itemKeyOf(e.moduleId, e.id);
      const rows = await rowsOf(key);
      if (rows.length === 0 && locked && shownOn) {
        await layOn(e, shownOn);
        for (const r of await rowsOf(key))
          await putRow(assignmentRepo, r.id, { ...rowOf(r), locked: true });
        return { touched: [key] };
      }
      for (const r of rows) {
        const { locked: _was, ...rest } = rowOf(r);
        void _was;
        await putRow(assignmentRepo, r.id, locked ? { ...rest, locked: true } : rest);
      }
    },
  );
}

/**
 * „Als Nächstes“ on a member of the routines group (planner day room 2a): the turn stands among `date`'s rows – for that
 * day only (`asThing` is a date: a turn keeps its key for days). One undo; nothing else is stored.
 */
export const setAsThing = (e: PlannableEntry, date: string, titles: Record<string, string>) =>
  act(
    tPlanner.routines.asNext,
    tPlanner.routines.asNextDone(short(e.title), date === today() ? undefined : dayName(date)),
    titles,
    () => itemPatch(e, { asThing: date }),
    { leadOnly: true },
  );

/** One switch of the chooser „Im Plan zeigen …“ (package 2a): a thing of a module, its title and whether it shows. */
export interface PlanSwitch {
  moduleId: string;
  entityId: string;
  title: string;
  shown: boolean;
  daily: boolean;
}

/** Every switch of the active modules that have one (`planSwitches`), by module, then as each module orders them. */
export async function planSwitches(): Promise<PlanSwitch[]> {
  const lists = await Promise.all(
    (await activeSources()).map(async (m) => {
      const s = await plannableSource(m).catch(() => undefined);
      if (!s?.planSwitches) return [];
      return (await s.planSwitches()).map((x) => ({ ...x, moduleId: m.id }));
    }),
  );
  return lists.flat();
}

/**
 * „Nicht im Plan zeigen“ (G6), a switch of the chooser, or the offer's „Zeigen“ (G10): each module writes its own switch
 * (`onShowInPlan`) inside one undoable action. False when no source takes it.
 */
export async function showInPlan(
  things: readonly Pick<PlanSwitch, 'moduleId' | 'entityId' | 'title'>[],
  show: boolean,
  titles: Record<string, string>,
): Promise<boolean> {
  const steps = await Promise.all(
    things.map(async (x) => ({ x, s: await source(x.moduleId).catch(() => undefined) })),
  );
  const able = steps.filter(({ s }) => !!s?.onShowInPlan);
  if (able.length === 0) return false;
  const lead =
    able.length > 1
      ? tPlanner.routines.offerShown(able.length)
      : show
        ? tPlanner.routines.shown(short(able[0]!.x.title))
        : tPlanner.routines.hidden(short(able[0]!.x.title));
  return act(
    show ? tPlanner.routines.chooser : tPlanner.routines.hide,
    lead,
    titles,
    async () => {
      for (const { x, s } of able) await s!.onShowInPlan!(x.entityId, show);
    },
    { leadOnly: true },
  );
}

export const exclude = (e: PlannableEntry, titles: Record<string, string>) =>
  act(t.planner.row.exclude, tPlanner.toast.excluded, titles, () =>
    itemPatch(e, { excluded: true }),
  );

/**
 * „Weglassen“ of a training whose day passed unlogged (`passed.ts`): the planner's own item row keeps that day as
 * `skipped`, so today's page asks no more. The source keeps the session as it is; one undo brings the question back.
 */
export const skipPassed = (e: PlannableEntry, date: string, titles: Record<string, string>) =>
  act(
    tPlanner.passed.skip,
    tPlanner.passed.skipped,
    titles,
    () => itemPatch(e, { skipped: date }),
    {
      leadOnly: true,
    },
  );

export const include = (e: PlannableEntry, titles: Record<string, string>) =>
  act(t.planner.row.include, tPlanner.toast.included, titles, () =>
    itemPatch(e, { excluded: undefined }),
  );

export const markDue = (e: PlannableEntry, date: string, titles: Record<string, string>) =>
  act(t.planner.row.markDue, tPlanner.toast.markedDue(dayName(date)), titles, () =>
    // The source's own hour of that day comes along („Frist So 18:00“); another day has none.
    itemPatch(e, {
      due: {
        date,
        hard: true,
        ...(e.due?.time && e.due.date === date ? { time: e.due.time } : {}),
      },
    }),
  );

export const unmarkDue = (e: PlannableEntry, titles: Record<string, string>) =>
  act(t.planner.row.unmarkDue, tPlanner.toast.unmarkedDue, titles, () =>
    itemPatch(e, { due: undefined }),
  );

/**
 * Routines as a source of the planner (`contributions.plannable`): what is due until the planner's horizon,
 * offered from its day on. The date is soft (a routine waits, it is never "missed"); ticked off in the plan is
 * "Erledigt" on the page: next day, next name. An edited estimate is kept as the routine's minutes. A routine
 * switched off for the planner („Im Planer zeigen“) is not offered. Every turn is `recurring` (planner day room 2a): it
 * stands in the day's routines group.
 */
import { doneAtOn } from '@/core/plan/doneAt';
import { notDeleted } from '@/core/db/repo';
import { recordAs } from '@/core/db/recorder';
import { type PlannableItem, type PlannableSource } from '@/core/modules/types';
import { today } from '@/core/time/dates';
import {
  DEFAULT_MINUTES,
  donePatch,
  doneSteps,
  isDaily,
  isDue,
  sortRoutines,
  type StoredRoutine,
  stepsOf,
  toggleStepPatch,
  whoseTurn,
} from './logic';
import { routineRepo } from './repo';
import { DAYPARTS } from './schema';
import { tRoutines } from '@/strings.routines';

/** `<id>:<due day>` → its parts, split at the last colon. */
export const split = (key: string): { id: string; due: string } => {
  const at = key.lastIndexOf(':');
  return at < 0 ? { id: key, due: '' } : { id: key.slice(0, at), due: key.slice(at + 1) };
};

/**
 * One step of the turn `<id>:<due day>`, read fresh (package 5a): a turn ticked elsewhere meanwhile is over, a step
 * already in that state writes nothing. Its undo flips only this step back (`progress` is one field: see `recordAs`).
 */
export async function setTurnStep(key: string, stepId: string, done: boolean): Promise<void> {
  const { id, due } = split(key);
  const r = await routineRepo.get(id);
  if (!r || r.dueDate !== due || doneSteps(r).has(stepId) === done) return;
  await recordAs(
    () => setTurnStep(key, stepId, !done),
    () => routineRepo.update(id, toggleStepPatch(r, stepId, done)),
  );
}

const source: PlannableSource = {
  async list(ctx) {
    const due = await routineRepo.table
      .where('dueDate')
      .belowOrEqual(ctx.until)
      .filter((r) => notDeleted(r) && r.planner !== false)
      .toArray();
    // The planner's routines group keeps this order (CONCEPT §3): by daypart, then the reminder's time, then name.
    const rank = (r: StoredRoutine) => (r.daypart ? DAYPARTS.indexOf(r.daypart) : DAYPARTS.length);
    due.sort(
      (a, b) =>
        rank(a) - rank(b) ||
        (a.remindAt ?? '99:99').localeCompare(b.remindAt ?? '99:99') ||
        a.name.localeCompare(b.name),
    );
    // Turns done today (planner day room 2a): listed `done` on today, only for the routines group's count.
    const doneToday = (
      await routineRepo.table
        // Its open turn moved on past today: the key `<id>:<today>` cannot be the open turn's own.
        .filter(
          (r) =>
            notDeleted(r) &&
            r.planner !== false &&
            r.lastDoneOn === ctx.today &&
            r.dueDate > ctx.today,
        )
        .toArray()
    ).map((r): PlannableItem => ({
      id: `${r.id}:${ctx.today}`,
      entityId: r.id,
      kind: 'routine',
      title: r.name,
      to: `/routines?open=${encodeURIComponent(r.id)}`,
      day: ctx.today,
      done: true,
      recurring: true,
    }));
    const open = due.map((r): PlannableItem => ({
      // One item per turn (`<id>:<due day>`): a pin or "Nicht planen" of this turn never carries over to the next.
      id: `${r.id}:${r.dueDate}`,
      // The row is one turn of the routine: a link from or to it stores the routine.
      entityId: r.id,
      kind: 'routine',
      title: tRoutines.planTitle(r.name, whoseTurn(r)),
      to: `/routines?open=${encodeURIComponent(r.id)}`,
      durationMin: r.minutes ?? DEFAULT_MINUTES,
      earliest: r.dueDate > ctx.today ? r.dueDate : ctx.today,
      // The turn's day (planner rethink): shown there without a row; a turn that is due already shows on today.
      day: r.dueDate > ctx.today ? r.dueDate : ctx.today,
      due: { date: r.dueDate > ctx.today ? r.dueDate : ctx.today, hard: false },
      // The steps of the run due now (package 5a): a later turn has none yet.
      ...(stepsOf(r).length && r.dueDate <= ctx.today
        ? {
            steps: stepsOf(r).map((st) => ({
              id: st.id,
              title: st.text,
              done: doneSteps(r).has(st.id),
            })),
          }
        : {}),
      createdAt: r.createdAt,
      recurring: true,
    }));
    return [...open, ...doneToday];
  },
  async onDone(key) {
    const { id, due } = split(key);
    const r = await routineRepo.get(id);
    // A turn that was ticked elsewhere meanwhile is over: nothing to do for it.
    if (r && r.dueDate === due) await routineRepo.update(id, donePatch(r, today()));
  },
  onStepDone: setTurnStep,
  /**
   * The card „Heute“'s group „Heute dran“ (QA round 7 H3): every routine due on `day` – as the routines card, also those
   * not shown in the plan – in the card's order, ticked in place.
   */
  async todayRows(day) {
    const all = await routineRepo.active().toArray();
    return sortRoutines(all, day)
      .filter((r) => isDue(r, day))
      .map((r) => {
        const who = whoseTurn(r);
        return {
          id: r.id,
          group: 'due' as const,
          title: who ? `${r.name} · ${who}` : r.name,
          tap: 'tick' as const,
          to: `/routines?open=${encodeURIComponent(r.id)}`,
        };
      });
  },
  /** A tick on the card „Heute“: „Erledigt“ as on the page (next day, next name); a turn done meanwhile writes nothing. */
  async onTodayTap(id, day) {
    const r = await routineRepo.get(id);
    if (r && notDeleted(r) && isDue(r, day)) await routineRepo.update(id, donePatch(r, day));
  },
  // „Geschafft“ (planner day room 5): the routines last done on `day` (`lastDoneOn`) – no `onReopen`: a routine keeps
  // no due day it had, so a tick is taken back on its page or by the plan's own undo.
  async listDone(day) {
    const done = await routineRepo.table
      .filter((r) => notDeleted(r) && r.planner !== false && r.lastDoneOn === day)
      .toArray();
    return done.map((r) => {
      // the way's cairn (living scenes, package 3): the ticked routine row's own time, when it is of that day
      const at = doneAtOn(r.updatedAt, day);
      return {
        key: `${r.id}:${day}`,
        entityId: r.id,
        title: r.name,
        ...(r.minutes ? { minutes: r.minutes } : {}),
        ...(at !== undefined ? { doneAt: at } : {}),
      };
    });
  },
  // „Nicht im Plan zeigen“ / „Im Plan zeigen …“ (planner day room 2a): the routine's own switch, one truth.
  async onShowInPlan(id, show) {
    const r = await routineRepo.get(id);
    if (r && notDeleted(r) && (r.planner !== false) !== show)
      await routineRepo.update(id, { planner: show });
  },
  async planSwitches() {
    const all = await routineRepo.table.filter(notDeleted).toArray();
    return all
      .map((r) => ({
        entityId: r.id,
        title: r.name,
        shown: r.planner !== false,
        daily: isDaily(r),
      }))
      .sort((a, b) => a.title.localeCompare(b.title));
  },
  async onEstimate(key, minutes) {
    await routineRepo.update(split(key).id, {
      minutes: Math.max(1, Math.min(1440, Math.round(minutes))),
    });
  },
};

export default source;

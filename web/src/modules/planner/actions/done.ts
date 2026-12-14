/** Ticking things done (one, several, undone) and the steps of a thing in parts. */
import type { PlanDoneEntry, PlannableEntry } from '@/core/modules/contributions';
import { UndoReplayError } from '@/core/undo';
import { t } from '@/strings';
import { measureKey, recordMeasure } from '../measure';
import { markAct } from '@/ui/scene';
import { tPlanner } from '@/strings.planner';
import { act, short, source, toast } from './run';

/** The toast of one tick: „Erledigt“, or what the source says happened beyond it (an invoice: P18c). */
const doneLine = (s: { doneNote?: () => { one: string } }): string =>
  s.doneNote ? tPlanner.toast.doneNote(s.doneNote().one) : tPlanner.toast.done;

/**
 * „Erledigt“: only for a source with `onDone` (a ToDo, a routine, an invoice – paid as of today since planner day room
 * 3, CONCEPT-LINKS L1; a cancellation has none: false, nothing happens).
 */
export async function markDone(
  e: PlannableEntry,
  titles: Record<string, string>,
  /** The minutes a focus round ran (package 8): recorded in this same act, so its undo takes the record back too. */
  ran?: number,
): Promise<boolean> {
  const s = await source(e.moduleId);
  if (!s?.onDone) return false;
  return act(tPlanner.toast.done, doneLine(s), titles, async () => {
    await s.onDone!(e.id);
    if (ran !== undefined) await recordMeasure(measureKey(e), ran);
    // the person's own tick, once its writes succeeded: the way's new cairn may settle (living scenes, package 3)
    markAct('planner');
  });
}

/**
 * „Schon erledigt“ for several (planner day room 3, the pass's step 1 and the selection bar's „{n} erledigt“): each
 * entry's source `onDone`, in the given (the board's) order, inside **one** undoable action – all or nothing for the
 * recorded writes (a bus subscriber that fails on its own is logged by the bus and not rolled back, as for every tick). A throw
 * stops at that entry; `undoable` takes back every write recorded before it, so every table is as before and no journal
 * entry stays. Events already emitted on the way (`todos.task.completed`, `invoice.paid`) are not retracted – which is
 * why the order is fixed and the action stops at the first throw. Entries whose source has no `onDone` are skipped
 * (the caller offers only `tickable` ones). No planner table is written: done rows hide.
 */
export async function doneMany(
  entries: readonly PlannableEntry[],
  titles: Record<string, string>,
): Promise<boolean> {
  const steps = await Promise.all(entries.map(async (e) => ({ e, s: await source(e.moduleId) })));
  const able = steps.filter(({ s }) => !!s?.onDone);
  if (able.length === 0) return false;
  // A batch with an invoice says P18b („…, Rechnungen als heute bezahlt.“) – never the single tick's words, which
  // would read as if every thing in it was paid.
  const notes = [...new Set(able.flatMap(({ s }) => (s!.doneNote ? [s!.doneNote().many] : [])))];
  // A batch of one is a single tick: its words (P18c „Erledigt, als heute bezahlt.“).
  const lead =
    able.length === 1
      ? doneLine(able[0]!.s!)
      : notes.length
        ? tPlanner.toast.doneManyNotes(able.length, notes.join(', '))
        : tPlanner.toast.doneMany(able.length);
  try {
    return await act(lead, lead, titles, async () => {
      for (const { e, s } of able) await s!.onDone!(e.id);
      markAct('planner');
    });
  } catch (err) {
    // The rollback of `undoable` took the recorded writes back; should taking one back fail, the toast says so.
    toast(err instanceof UndoReplayError ? t.ui.undoFailed : tPlanner.toast.doneManyFailed);
    console.error('[planner] doneMany failed', err instanceof Error ? err.name : 'error');
    return false;
  }
}

/**
 * „Wieder öffnen“ in „Geschafft“ (planner day room 5): the source's own undo of done (`onReopen`), in one `act` – one
 * journal entry, one toast. Only for an entry the source may reopen (`reopen`); nothing in the planner's tables.
 */
export async function reopenDone(
  d: PlanDoneEntry,
  titles: Record<string, string>,
): Promise<boolean> {
  if (!d.reopen) return false;
  const s = await source(d.moduleId);
  if (!s?.onReopen) return false;
  const key = d.itemKey.slice(d.moduleId.length + 1);
  return act(tPlanner.done.reopen, tPlanner.done.reopened(short(d.title)), titles, async () => {
    await s.onReopen!(key);
  });
}

/** What a „Los“ step ran (package 8): the step's key and minutes, recorded inside the act that ticks it. */
export type StepRan = { key: string | undefined; minutes: number };

/**
 * One step of a thing ticked or unticked from the plan („Los“, package 5a): the source's `onStepDone` in its own `act`
 * – one undo entry, the quiet toast B26 „Schritt erledigt. · Rückgängig“. False for a source without steps.
 */
export async function markStep(
  e: PlannableEntry,
  stepId: string,
  done: boolean,
  titles: Record<string, string>,
  ran?: StepRan,
): Promise<boolean> {
  const s = await source(e.moduleId);
  if (!s?.onStepDone) return false;
  return act(
    tPlanner.steps.stepDone,
    tPlanner.steps.stepDone,
    titles,
    async () => {
      await s.onStepDone!(e.id, stepId, done);
      if (ran) await recordMeasure(ran.key, ran.minutes);
    },
    { leadOnly: true },
  );
}

/**
 * „Schritt dazu“ in the thing's open row (QA 7 W4, P7): the source's `onStepAdd` in its own `act` – one undo entry, the
 * toast „Schritt dazu: {title}“. False for a source without the method or an empty title; a source that refuses (its
 * limit `STEPS_MAX`, the thing gone or done meanwhile) gets the line „Der Schritt kam nicht dazu.“ The planner stores
 * nothing of the step.
 */
export async function addStep(
  e: PlannableEntry,
  title: string,
  titles: Record<string, string>,
): Promise<boolean> {
  const s = await source(e.moduleId);
  const step = title.trim();
  if (!s?.onStepAdd || !step) return false;
  let added = false;
  const ok = await act(
    tPlanner.steps.field,
    tPlanner.steps.added(short(step)),
    titles,
    async () => {
      added = await s.onStepAdd!(e.id, step);
    },
    { leadOnly: true, leadAfter: async () => (added ? undefined : tPlanner.steps.refused) },
  );
  return ok && added;
}

/**
 * B23 „Fertig“ on the last open step („Los“, package 5a): the step and the thing that carries it in **one** `act` – one
 * undo entry brings back both – with the thing's own toast („Erledigt.“). A thing its source does not tick (a list) only
 * finishes the step.
 */
export async function finishSteps(
  e: PlannableEntry,
  stepId: string,
  titles: Record<string, string>,
  ran?: StepRan,
): Promise<boolean> {
  const s = await source(e.moduleId);
  if (!s?.onStepDone) return false;
  const label = s.onDone ? tPlanner.toast.done : tPlanner.steps.stepDone;
  return act(label, s.onDone ? doneLine(s) : label, titles, async () => {
    await s.onStepDone!(e.id, stepId, true);
    if (s.onDone) await s.onDone(e.id);
    if (ran) await recordMeasure(ran.key, ran.minutes);
    // the thing ticked, once its writes succeeded: the way's new cairn may settle (living scenes, package 3)
    if (s.onDone) markAct('planner');
  });
}

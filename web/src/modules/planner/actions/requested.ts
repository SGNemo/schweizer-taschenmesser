/** Things other modules ask the planner to plan (`plan.requested`), and what each source can do. */
import { plannableSource } from '@/core/modules/contributions';
import { availableManifests } from '@/core/modules/available';
import { dayName } from '@/core/plan/explain';
import { today } from '@/core/time/now';
import { undoEntry } from '@/core/undo';
import { NEVER_LINKED, type EntityRef } from '@/core/entitylinks/types';
import type { EventMap } from '@/core/events/events';
import type { CaptureFields } from '@/quickCapture/parser';
import { saveCapture, type SavedCapture } from '@/quickCapture/targets';
import { t } from '@/strings';
import { assignmentRepo, itemKeyOf, itemRepo } from '../repo';
import { PlannerOffError, runUser, type UserRun } from '../services';
import { tPlanner } from '@/strings.planner';
import {
  act,
  itemPatch,
  layOn,
  overloadNotice,
  type Report,
  rowsOf,
  short,
  source,
  toast,
  withOverload,
} from './run';

/**
 * `plan.requested` (a note's „In den Plan“): a ToDo through the quick-capture target `plan` (with the
 * link back), its planner item (a hard due when asked) and the run, as one undoable action; the toast says
 * on which day it landed: „Im Plan: Vermieter antworten · Di · Rückgängig“. With `ref` the thing is a plan item
 * itself and no ToDo is made (`placeRequested`).
 */
export async function addRequested(req: EventMap['plan.requested']): Promise<boolean> {
  if (req.refs) return placeMany(req.refs, req.day === undefined ? today() : req.day);
  if (req.ref) return placeRequested(req.ref, req);
  const title = req.title.trim();
  if (!title) return false;
  const fields: CaptureFields = {
    title,
    ...(req.durationMin && req.durationMin > 0 ? { estimateMin: Math.round(req.durationMin) } : {}),
    ...(req.priority ? { priority: req.priority } : {}),
    ...(req.due ? { date: req.due.date, hardDue: req.due.hard } : {}),
    ...(req.link ? { link: req.link } : {}),
  };
  let saved: SavedCapture | undefined;
  let run: UserRun;
  try {
    run = await runUser(tPlanner.toast.added, async () => {
      saved = await saveCapture('plan', fields);
      // Asked into the plan: it lies on today (a deadline is no day).
      return layOn(
        { moduleId: saved.moduleId, id: saved.id, durationMin: fields.estimateMin },
        today(),
      );
    });
  } catch (e) {
    if (!(e instanceof PlannerOffError)) throw e;
    toast(tPlanner.toast.off);
    return false;
  }
  const key = saved ? itemKeyOf(saved.moduleId, saved.id) : undefined;
  const first = run.outcome.result?.assignments
    .filter((a) => a.itemKey === key)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const line = first
    ? tPlanner.toast.requested(short(title), dayName(first.date))
    : tPlanner.toast.requestedWaits(short(title));
  toast(withOverload(line, await overloadNotice(run)), run);
  return true;
}

/**
 * `plan.requested` with `ref` („In den Plan“ on a thing that is a plan item itself: a list, an invoice;
 * CONCEPT-SOURCES §3.3): no ToDo. The planner writes only its own item row for `<module>:<id>` – `excluded` off, a
 * hard due when asked – and runs, as one undoable action with the usual toast. For a thing without a date that row
 * is also the request: the run hands its id to the source as `ctx.requested` (`run.ts requestedIds`), and „Nicht
 * planen“ or the undo takes it out again. The ref is untrusted (any module can emit): never the vault, only a
 * module that is a plan source; a thing its source does not list (nothing open, module off) leaves no row behind.
 */
export async function placeRequested(
  ref: EntityRef,
  req: Pick<EventMap['plan.requested'], 'title' | 'due'>,
  report: Report = toast,
): Promise<boolean> {
  if (ref.module === NEVER_LINKED || !ref.id || ref.id.length > 128) return false;
  if (!(await source(ref.module).catch(() => undefined))) return false;
  const key = itemKeyOf(ref.module, ref.id);
  let run: UserRun;
  try {
    run = await runUser(tPlanner.toast.added, async () => {
      await itemPatch(
        { moduleId: ref.module, id: ref.id },
        {
          excluded: undefined,
          ...(req.due?.hard ? { due: { date: req.due.date, hard: true } } : {}),
        },
      );
      // A thing that already lies somewhere stays there; one without a day lies on today.
      if ((await rowsOf(key)).length > 0) return { touched: [key] };
      return layOn({ moduleId: ref.module, id: ref.id }, today());
    });
  } catch (e) {
    if (!(e instanceof PlannerOffError)) throw e;
    toast(tPlanner.toast.off);
    return false;
  }
  const title = run.outcome.inputs.titles[key];
  if (title === undefined) {
    // Not a thing of the plan (nothing open on the list, its module is off): the request is taken back.
    if (run.entry) await undoEntry(run.entry.id);
    return false;
  }
  const first = run.outcome.result?.assignments
    .filter((a) => a.itemKey === key)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const line = first
    ? tPlanner.toast.requested(short(title), dayName(first.date))
    : tPlanner.toast.requestedWaits(short(title));
  report(withOverload(line, await overloadNotice(run)), run);
  return true;
}

/** A ref another module may ask into the plan: never the vault, a sane id, a module that is a plan source. */
async function plannableRef(ref: EntityRef): Promise<boolean> {
  if (ref.module === NEVER_LINKED || !ref.id || ref.id.length > 128) return false;
  return !!(await source(ref.module).catch(() => undefined));
}

/**
 * `plan.requested` with `refs`: „In den Plan …“ of one or several ToDos (todos-plan-state). Every named thing
 * is asked in (its item row live, `excluded` off) and lies on `day` – moved there when it lay elsewhere, each keeps its
 * lock – or, with `null`, has no day („Noch ohne Tag“: a row it had is removed). Nothing else is touched; one action,
 * one undo, one toast. The refs are untrusted like in `placeRequested`; a thing its source does not list leaves its
 * (hidden) row behind – when none is listed, the action is taken back.
 */
export async function placeMany(refs: readonly EntityRef[], day: string | null): Promise<boolean> {
  // A day from today on: the bus is open to every module, a passed day would lay rows straight into „Noch offen“.
  if (day !== null && (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < today())) return false;
  const valid: EntityRef[] = [];
  const seen = new Set<string>();
  for (const ref of refs.slice(0, 500)) {
    const key = ref.module && ref.id ? itemKeyOf(ref.module, ref.id) : '';
    if (!key || seen.has(key) || !(await plannableRef(ref))) continue;
    seen.add(key);
    valid.push(ref);
  }
  if (valid.length === 0) return false;
  const n = valid.length;
  const line =
    day === null ? tPlanner.toast.noDayMany(n) : tPlanner.open.movedMany(n, dayName(day));
  let run: UserRun;
  try {
    run = await runUser(t.planner.row.move, async () => {
      const touched: string[] = [];
      for (const ref of valid) {
        const entry = { moduleId: ref.module, id: ref.id };
        const key = itemKeyOf(ref.module, ref.id);
        const item = await itemRepo.get(key);
        // Asked in: a „Nicht planen“ is lifted (the person named the thing); an item row is written only when needed.
        if (!item || item.deletedAt !== null || item.excluded)
          await itemPatch(entry, { excluded: undefined });
        if (day !== null) touched.push(...((await layOn(entry, day)).touched ?? []));
        else {
          for (const r of await rowsOf(key)) await assignmentRepo.remove(r.id);
          touched.push(key);
        }
      }
      return { touched };
    });
  } catch (e) {
    if (!(e instanceof PlannerOffError)) throw e;
    toast(tPlanner.toast.off);
    return false;
  }
  if (
    !valid.some((ref) => run.outcome.inputs.titles[itemKeyOf(ref.module, ref.id)] !== undefined)
  ) {
    if (run.entry) await undoEntry(run.entry.id);
    return false;
  }
  toast(withOverload(line, await overloadNotice(run)), run);
  return true;
}

/**
 * `plan.unrequested` („Nicht mehr planen“ on a list): the request ends. Same path as the row's „Nicht planen“
 * (`exclude`): the item row `<module>:<id>` gets `excluded`, so `requestedIds` no longer hands the id to its source;
 * one undo. The ref is untrusted like in `placeRequested`: never the vault, only a module that is a plan source.
 */
export async function unrequest(req: EventMap['plan.unrequested']): Promise<boolean> {
  const ref = req.ref;
  if (ref.module === NEVER_LINKED || !ref.id || ref.id.length > 128) return false;
  if (!(await source(ref.module).catch(() => undefined))) return false;
  const entry = { moduleId: ref.module, id: ref.id };
  return act(
    t.planner.row.exclude,
    tPlanner.toast.excluded,
    { [itemKeyOf(ref.module, ref.id)]: req.title },
    () => itemPatch(entry, { excluded: true }),
  );
}

/** What a source takes back from a row of the plan (`PlannableSource`). */
export interface SourceAbility {
  /** A tick („Erledigt“). */
  done: boolean;
  /** „Später“. */
  assign: boolean;
  /** „Als Pause …“: the thing can be removed and brought back. */
  remove: boolean;
  /** „Dauer …“. */
  estimate: boolean;
  /** „Nächste Wochen“ (`onLater`). */
  later: boolean;
  /** „Kleiner machen …“ (`onSplitOff`). */
  split: boolean;
  /** „Schritt dazu“ in the open row (`onStepAdd`, QA 7 W4). */
  stepAdd: boolean;
}

/** The planner's own module id: its source lists the collective rows (package 2). */
export const PLANNER = 'planner';

/** Which sources take a tick or „Später“ back (an invoice or a cancellation does not: that stays in its module). */
export async function sourceAbilities(): Promise<Record<string, SourceAbility>> {
  const out: Record<string, SourceAbility> = {};
  await Promise.all(
    availableManifests().map(async (m) => {
      const s = await plannableSource(m).catch(() => undefined);
      if (s)
        out[m.id] = {
          done: !!s.onDone,
          assign: !!s.onAssign,
          remove: !!s.onRemove,
          // A pile row's length is the planner's own (`setEstimate`).
          estimate: !!s.onEstimate || m.id === PLANNER,
          later: !!s.onLater,
          split: !!s.onSplitOff,
          stepAdd: !!s.onStepAdd,
        };
    }),
  );
  return out;
}

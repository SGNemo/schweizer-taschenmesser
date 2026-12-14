/** The run behind every planner action: `act`, the toast line and the row helpers the actions share. */
import { plannableSource, type PlannableEntry } from '@/core/modules/contributions';
import { availableManifests } from '@/core/modules/available';
import { DEFAULT_MIN } from '@/core/plan/types';
import { unitId } from '@/core/plan/units';
import { today } from '@/core/time/now';
import { undoEntry } from '@/core/undo';
import { useUiStore } from '@/stores/ui';
import { t } from '@/strings';
import { assignmentRepo, itemKeyOf, itemRepo, putRow } from '../repo';
import { planLength, type AssignmentRow, type PlanItemRow } from '../schema';
import { overloadLine } from '../overload';
import { getPlannerSettings } from '../prefs';
import { PlannerOffError, runUser, type RunScope, type UserRun } from '../services';
import { runToast } from '../toast';
import { tPlanner } from '@/strings.planner';

/**
 * Where the line after an entry goes: the toast, or – from the phone's capture sheet – the sheet's own list (a toast
 * would lie behind the modal).
 */
export type Report = (
  message: string,
  run?: UserRun,
  lead?: { label: string; run: () => void },
) => void;

export const toast: Report = (message, run, lead) => {
  useUiStore.getState().toast(
    message,
    run?.entry
      ? {
          label: t.ui.undo,
          run: () => {
            void undoEntry(run.entry!.id).then((ok) =>
              useUiStore.getState().toast(ok ? t.ui.undone : t.ui.undoFailed),
            );
          },
        }
      : undefined,
    undefined,
    lead,
  );
};

/** The default `Report`, for a caller that falls back to it. */
export const entryToast = toast;

/**
 * Runs `act` as one undoable user action with its run and shows the one toast line. False when the
 * module was switched off meanwhile (a stale page): nothing happened, the toast says so.
 */
export async function act(
  label: string,
  lead: string,
  titles: Record<string, string>,
  fn: () => Promise<void | RunScope>,
  opts: {
    reshuffle?: boolean;
    leadOnly?: boolean;
    /** A line read after the run (the day a new thing landed on is full or kept free): it replaces `lead`. */
    leadAfter?: (run: UserRun) => Promise<string | undefined>;
    /** The action hands things to the proposer itself (its scope): a thing without room is named. */
    proposes?: boolean;
    /** A second action before „Rückgängig“ („Ansehen“ of B16, package 5a). */
    view?: { label: string; run: () => void };
    /** Where the line goes instead of the toast. */
    say?: Report;
  } & RunScope = {},
): Promise<boolean> {
  let run: UserRun;
  try {
    run = await runUser(label, fn, opts);
  } catch (e) {
    if (!(e instanceof PlannerOffError)) throw e;
    toast(tPlanner.toast.off);
    return false;
  }
  const titleOf = (unitId: string) => {
    const key = unitId.slice(0, unitId.lastIndexOf('#'));
    return titles[key] ?? run.outcome.inputs.titles[key] ?? key;
  };
  // `leadOnly`: one calm sentence (a template); the board shows where things went. An action that hands nothing
  // to the engine moved nothing else, so its line is that one fact as well.
  const proposes = opts.proposes || opts.reshuffle || !!opts.loose?.length || !!opts.ops?.length;
  const after = opts.leadAfter ? await opts.leadAfter(run) : undefined;
  const first =
    after ?? (opts.leadOnly || !proposes ? lead : runToast(run.outcome.result, titleOf, lead));
  // A proposal that found no room for a thing says so after „Übernehmen“ too (the thing kept its day).
  const held = proposes ? (run.outcome.result?.heldBack?.length ?? 0) : 0;
  const line = held > 0 ? `${first}\n${tPlanner.toast.heldBack(held)}` : first;
  (opts.say ?? toast)(withOverload(line, await overloadNotice(run)), run, opts.view);
  return true;
}

/**
 * The overload line after a user run (`overload.ts`): only when the overflow went from 0 to above 0, once
 * per ISO week, with `overloadToast` on. It is the second line of the run's one toast (the toast keeps one
 * message, so a toast of its own would push the undo away).
 */
export async function overloadNotice(run: UserRun): Promise<string | undefined> {
  const settings = await getPlannerSettings();
  return overloadLine({
    enabled: settings.overloadToast,
    prevMin: run.outcome.prevOverflowMin,
    nextMin: run.outcome.result?.overflowMin,
    today: today(),
  });
}

/** The run's line plus the overload line below it (the toast keeps line breaks). */
export const withOverload = (line: string, overload: string | undefined): string =>
  overload ? `${line}\n${overload}` : line;

/** A title in a toast line stays short (the line keeps under `TOAST_MAX`). */
export const short = (title: string, max = 32) =>
  title.length > max ? `${title.slice(0, max - 1).trimEnd()}…` : title;

export const source = (moduleId: string) =>
  plannableSource(availableManifests().find((m) => m.id === moduleId));

/** The item row of a thing, with its stored facts kept. */
export async function itemPatch(
  entry: Pick<PlannableEntry, 'moduleId' | 'id'>,
  patch: Partial<PlanItemRow>,
): Promise<void> {
  const key = itemKeyOf(entry.moduleId, entry.id);
  const row = await itemRepo.get(key);
  const data: PlanItemRow = {
    source: { module: entry.moduleId, id: entry.id },
    order: 0,
    ...row,
    ...patch,
  };
  const clean = Object.fromEntries(
    Object.entries(data).filter(
      ([k, v]) =>
        v !== undefined &&
        !['id', 'createdAt', 'updatedAt', 'deviceId', 'deletedAt', '_f'].includes(k),
    ),
  ) as PlanItemRow;
  await putRow(itemRepo, key, clean);
}

const ENVELOPE = ['id', 'createdAt', 'updatedAt', 'deviceId', 'deletedAt', '_f'];
export const rowOf = (r: AssignmentRow): AssignmentRow =>
  Object.fromEntries(
    Object.entries(r).filter(([k, v]) => v !== undefined && !ENVELOPE.includes(k)),
  ) as AssignmentRow;

/** The stored rows of a thing (a thing in parts from the engine's time has several). */
export async function rowsOf(key: string): Promise<(AssignmentRow & { id: string })[]> {
  const rows = (await assignmentRepo.active().toArray()) as (AssignmentRow & { id: string })[];
  return rows.filter((r) => r.itemKey === key);
}

/**
 * Lays a thing on a day (docs/design/planner-rethink/CONCEPT.md §1): its row gets that date – nothing else is
 * touched, the run that follows leaves every other thing where it lies. A thing without a row gets one; a thing in
 * parts moves whole. „fest“ stays with the row. Returns the scope for the run (`touched`: the source hears the day).
 */
export async function layOn(
  e: Pick<PlannableEntry, 'moduleId' | 'id'> & { durationMin?: number | undefined },
  date: string,
): Promise<RunScope> {
  const key = itemKeyOf(e.moduleId, e.id);
  const rows = await rowsOf(key);
  if (rows.length === 0)
    await putRow(assignmentRepo, unitId(key, 0), {
      itemKey: key,
      k: 0,
      of: 1,
      date,
      // The length the board showed: the plan's own over the source's.
      minutes: planLength(await itemRepo.get(key), e.durationMin) ?? DEFAULT_MIN,
      order: 0,
      reason: 'new',
    });
  else for (const r of rows) await putRow(assignmentRepo, r.id, rowOf({ ...r, date }));
  return { touched: [key] };
}

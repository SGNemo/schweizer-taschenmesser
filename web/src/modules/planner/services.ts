/**
 * Runs the planner while the module is enabled (CONCEPT §2 "Runs and write-back"):
 *  - a live query over the inputs (the sources' things, the timed calendar items, the own tables, the
 *    settings, the module states) starts a background run whenever something changed – not through
 *    `core/db/writeHook` (that one listener belongs to the automation engine and never sees sync-applied
 *    writes). A sync-applied change of the assignment rows is a change too: the run then rewrites only
 *    the rows that differ.
 *  - user actions from the planner UI run inside one `undoable` together with their run and write-backs
 *    (`runUser`); every other run is background: serialised behind any open user action, not undoable.
 *  - `plan.requested` (a note's „In den Plan“) becomes a ToDo plus planner item and one undoable run
 *    (`actions.addRequested`, loaded on demand: `actions/` itself imports this file); `plan.unrequested`
 *    excludes the item row of a thing asked in by ref (`actions.unrequest`).
 *  - `module.disabling` for the planner stops the runs and hands every planner-own date back to its
 *    source (both policies), before the state is written and before any wipe.
 */
import { liveQuery } from 'dexie';
import { logError } from '@/core/diagnostics/logError';
import { deleteMeta, getMeta } from '@/core/db/metaKv';
import { bus } from '@/core/events';
import { loadModuleStates, loadStoredModuleState } from '@/core/modules/activation';
import { availableManifests } from '@/core/modules/available';
import {
  activeManifests,
  collectCalendarItems,
  collectPlanBlocks,
  collectPlannable,
} from '@/core/modules/contributions';
import type { ModuleManifest } from '@/core/modules/types';
import { addDays } from '@/core/plan/dates';
import { getFocusSettings } from '@/core/settings/focus';
import { PULL_COMPLETE_KEY } from '@/core/storage/dexie';
import { LAST_SYNC_KEY, syncSettled } from '@/core/sync/service';
import { now, today } from '@/core/time/now';
import { forgetUndo, undoable, type UndoEntry } from '@/core/undo';
import { assignmentRepo, dayRepo, itemRepo, MODULE_ID, plannerRepos } from './repo';
import type { PlanOp } from '@/core/plan/instructions';
import type { PlanItem } from '@/core/plan/types';
import {
  buildInputs,
  LAST_RUN_KEY,
  previewPlanner,
  proposeDays,
  requestedIds,
  restoreSources,
  runPlanner,
  type PreviewOutcome,
  type RunDeps,
  type RunInputs,
  type RunOutcome,
} from './run';
import { dayEnergy, loadCheckIn } from './checkIn';
import { ensureAutoReplanOff } from './migrateModel';
import { getPlannerSettings } from './prefs';
import { CLOSE_PATH } from './close';

let chain: Promise<unknown> = Promise.resolve();
let stopped = false;
/** Bumped by every `start()`: a run from an earlier life of the service writes nothing more. */
let generation = 0;
/** Set while the test data is removed (`suspendRuns`/`resumeRuns`): background runs skip, user runs wait. */
let suspended = false;
let resumed: Promise<void> = Promise.resolve();
let release: () => void = () => undefined;

/** `runUser` while the module is switched off (a stale page in another tab): the UI says so, calmly. */
export class PlannerOffError extends Error {
  constructor() {
    super('planner: switched off');
    this.name = 'PlannerOffError';
  }
}
/** Set while the service is started (tests call `runUser` without one). */
let manifestsFor: (() => Promise<readonly ModuleManifest[]>) | undefined;

const enqueue = <T>(fn: () => Promise<T>): Promise<T> => {
  const next = chain.then(fn, fn);
  chain = next.catch(() => undefined);
  return next;
};

/** Every run waits for the runs queued before it (tests). */
export const runsSettled = (): Promise<unknown> => chain;

/** The modules switched on (or the test's fixed sources). */
export async function activeSources(): Promise<readonly ModuleManifest[]> {
  if (manifestsFor) return manifestsFor();
  return activeManifests(await loadModuleStates());
}

/** `wait`: a background run lets a running sync round end first; a user action never waits. */
async function depsNow(wait: boolean): Promise<RunDeps> {
  const gen = generation;
  const [settings, focus, manifests, settled, checkIn] = await Promise.all([
    getPlannerSettings(),
    getFocusSettings(),
    activeSources(),
    syncSettled(undefined, { wait }),
    loadCheckIn(),
  ]);
  const day = today();
  const energy = dayEnergy(settings, checkIn, day);
  return {
    today: day,
    ...(energy ? { energy } : {}),
    manifests,
    settings,
    planLimit: focus.planLimit,
    settled,
    aborted: () => stopped || generation !== gen,
  };
}

/** Switched off meanwhile (this tab, another tab, another device)? Then no run may touch the rows again. */
async function switchedOff(): Promise<boolean> {
  if (stopped) return true;
  const stored = await loadStoredModuleState(MODULE_ID);
  return stored !== undefined && !stored.enabled;
}

/**
 * A background run: serialised, not undoable, skipped while nothing changed or the module is off.
 * `force` (the seed's first run) runs even when nothing changed; `reshuffle` lays the seed's things out once.
 */
export function runBackground(
  opts: {
    force?: boolean;
    reshuffle?: boolean;
    looseIf?: (itemKey: string) => boolean;
    touched?: readonly string[];
  } = {},
): Promise<RunOutcome | undefined> {
  return enqueue(async () => {
    if ((suspended && !opts.force) || (await switchedOff())) return undefined;
    const deps = await depsNow(true);
    // For the sake of a device still on the old version (once per app start, no read of its own unless needed).
    await ensureAutoReplanOff(deps.settings).catch(logError('planner.migrate'));
    // Only a background run tidies (once a day): never inside a user action and its undo entry.
    return runPlanner(deps, { ...opts, tidy: true });
  });
}

/**
 * The seed's removal: no background run until `resumeRuns`; resolves when the running one is done.
 * `start()` lifts the flag too. Two removals at once share one suspension (a dev-only double click).
 */
export async function suspendRuns(): Promise<void> {
  if (!suspended) {
    suspended = true;
    resumed = new Promise((r) => (release = r));
  }
  await chain;
}

/** … and one run afterwards, so the rows follow what is left. */
export function resumeRuns(): void {
  suspended = false;
  release();
  if (!stopped) void runBackground().catch(logError('planner.run'));
}

/**
 * What a user action names (docs/design/planner-rethink): the things it hands to the engine (`loose`), the things
 * it laid itself (`touched`: their source hears the day) and the ops of an applied sentence. Everything else stays.
 */
export interface RunScope {
  loose?: readonly string[];
  touched?: readonly string[];
  ops?: readonly PlanOp[];
  /** „Rest verteilen“ of one day: the handed-over things go nowhere before it. */
  notBefore?: string;
}

export interface UserRun {
  outcome: RunOutcome;
  entry?: UndoEntry;
}

/**
 * A user action of the planner UI: `act` and the run it causes (write-backs included) are one undoable
 * action, so the undo in the toast restores everything. Returns the run and the undo entry.
 */
export function runUser(
  label: string,
  act: () => Promise<void | RunScope>,
  opts: { reshuffle?: boolean } & RunScope = {},
): Promise<UserRun> {
  return resumed.then(() =>
    enqueue(async () => {
      if (await switchedOff()) throw new PlannerOffError();
      const { result, entry } = await undoable(
        label,
        async () => {
          // What the action names is only known once it has run (a new thing has no id before).
          const scope = (await act()) ?? {};
          return runPlanner(await depsNow(false), {
            force: true,
            ...(opts.reshuffle ? { reshuffle: true } : {}),
            loose: [...(opts.loose ?? []), ...(scope.loose ?? [])],
            touched: [...(opts.touched ?? []), ...(scope.touched ?? [])],
            ops: [...(opts.ops ?? []), ...(scope.ops ?? [])],
            ...((scope.notBefore ?? opts.notBefore)
              ? { notBefore: scope.notBefore ?? opts.notBefore }
              : {}),
          });
        },
        MODULE_ID,
      );
      return { outcome: result, ...(entry ? { entry } : {}) };
    }),
  );
}

/**
 * The run's inputs as they are now, read inside a user action (no queue of its own: the action already holds it).
 * QA 7 P2: the field reads the room of the days before it lays a new thing.
 */
export async function inputsNow(): Promise<RunInputs> {
  return buildInputs(await depsNow(false), plannerRepos());
}

/**
 * The preview of a sentence or of „Neu verteilen“: a dry run on the current inputs, queued like a run
 * (so it never reads half of a write), writing nothing. Throws `PlannerOffError` while switched off.
 * `extra`: plan items not stored yet (the day setup sheet's unsaved lines).
 */
export function previewUser(
  ops: readonly PlanOp[],
  extra: readonly PlanItem[] = [],
  spread?: { loose: readonly string[]; notBefore: string },
): Promise<PreviewOutcome> {
  return enqueue(async () => {
    if (await switchedOff()) throw new PlannerOffError();
    return previewPlanner(await depsNow(false), ops, extra, spread);
  });
}

/**
 * The days of the chips „Vorschlag: Do“: one dry run over the given things, queued like a preview, writing nothing.
 * Switched off: no chips.
 */
export function proposeUser(
  keys: readonly string[],
  /** Things without a deadline („Neues automatisch vorschlagen“): proposed after `keys`. */
  later: readonly string[] = [],
): Promise<Record<string, string>> {
  return enqueue(async () => {
    if (await switchedOff()) return {};
    return proposeDays(await depsNow(false), keys, later);
  });
}

/**
 * Everything a run reads, as one string: the live query re-emits when any of it changes. The sync
 * gate is part of it (the pull flag and the last round's time), so a run that was gated while a sync
 * ran is tried again when the round ends. The stored `LastRun` is left out: the run writes it.
 */
async function inputSnapshot(): Promise<string> {
  const states = await loadModuleStates();
  const manifests = activeManifests(states);
  const settings = await getPlannerSettings();
  const day = today();
  const until = addDays(day, Number(settings.horizonDays) - 1);
  const items = await itemRepo.active().toArray();
  const [things, calendar, blocks, days, assignments, focus, pull, lastSync] = await Promise.all([
    // With the requests, as the run reads them (`buildInputs`): a list asked into the plan is an input.
    collectPlannable({ today: day, until }, manifests, requestedIds(items)),
    settings.calendarBlocks ? collectCalendarItems({ from: day, to: until }, manifests) : [],
    // A habit's kept time (S4): a changed goal replans.
    collectPlanBlocks({ today: day, until }, manifests),
    dayRepo.active().toArray(),
    assignmentRepo.active().toArray(),
    getFocusSettings(),
    getMeta(PULL_COMPLETE_KEY),
    getMeta(LAST_SYNC_KEY),
  ]);
  return JSON.stringify([
    day,
    // Steps (package 5a) and a shared address (package 1) are display only: they never wake the background run.
    things.map(({ steps: _steps, url: _url, ...thing }) => thing),
    calendar.filter((c) => c.source !== 'planner'),
    blocks,
    days,
    items,
    assignments,
    settings,
    focus.planLimit,
    pull,
    lastSync,
  ]);
}

/** Milliseconds from `at` to the next local midnight (plus a second, so `today()` has turned). */
export function msUntilNextDay(at: number): number {
  const d = new Date(at);
  d.setHours(24, 0, 1, 0);
  return Math.max(1000, d.getTime() - at);
}

/** How long the disabling handler waits for a running run before it hands the dates back anyway. */
export const DISABLE_WAIT_MS = 5000;

/** Loads the lazy sources once, so the live query's first run only awaits cached imports (keeps Dexie's tracking). */
async function preload(): Promise<void> {
  const manifests = activeManifests(await loadModuleStates());
  await Promise.all(
    manifests.flatMap((m) => [m.contributions?.plannable?.(), m.contributions?.calendarItems?.()]),
  );
}

export default function start(): () => void {
  stopped = false;
  if (suspended) resumeRuns();
  generation++;
  manifestsFor = undefined;
  let active = true;
  let sub: { unsubscribe(): void } | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let midnight: ReturnType<typeof setTimeout> | undefined;
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(() => void runBackground().catch(logError('planner.run')), 50);
  };
  // The day changes while the app is open: the pass refreshes what the board reads (nothing is moved – what lay
  // on yesterday is „Noch offen“ now).
  const armMidnight = () => {
    clearTimeout(midnight);
    midnight = setTimeout(() => {
      schedule();
      armMidnight();
    }, msUntilNextDay(now()));
  };
  const onVisible = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') schedule();
  };
  void preload()
    .catch(() => undefined)
    .then(() => {
      if (!active) return;
      sub = liveQuery(inputSnapshot).subscribe({
        next: schedule,
        error: (e) => console.error('[planner] input stream failed', e),
      });
      armMidnight();
      if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisible);
    });
  const offRequested = bus.on('plan.requested', (req) =>
    import('./actions')
      .then((m) => m.addRequested(req))
      .then(() => undefined, logError('planner.request')),
  );
  // „Nicht mehr planen“ on a thing asked in by ref: its item row is excluded (`actions.unrequest`).
  const offUnrequested = bus.on('plan.unrequested', (req) =>
    import('./actions')
      .then((m) => m.unrequest(req))
      .then(() => undefined, logError('planner.unrequest')),
  );
  // The ToDo widget's evening action: the planner opens its own preview of the evening ops (nothing moves yet).
  // The evening button of the card (package 5): opens the sheet to close the day, in the room of today.
  const offRest = bus.on('plan.restRequested', (req) => req.open(CLOSE_PATH));
  // „Erledigt“ / „Später“ on an „Erinnern um“ reminder (`reminders.ts`): tick the things or move their time.
  const offAnswered = bus.on('reminder.answered', (answer) =>
    import('./actions')
      .then((m) => m.answerReminder(answer))
      .then(() => undefined, logError('planner.remind')),
  );
  const offDisabling = bus.on('module.disabling', async ({ moduleId, policy }) => {
    if (moduleId !== MODULE_ID) return;
    stopped = true;
    active = false;
    offRequested();
    offUnrequested();
    offRest();
    offAnswered();
    clearTimeout(timer);
    clearTimeout(midnight);
    sub?.unsubscribe();
    // The planner's undo entries must not be replayed into a module that is off.
    forgetUndo(MODULE_ID);
    // A hung run must not keep the switch-off waiting: `stopped` makes it write nothing more (`RunDeps.aborted`).
    let wait: ReturnType<typeof setTimeout> | undefined;
    await Promise.race([chain, new Promise((r) => (wait = setTimeout(r, DISABLE_WAIT_MS)))]);
    clearTimeout(wait);
    await restoreSources({ today: today(), manifests: availableManifests() });
    if (policy === 'delete') await deleteMeta(LAST_RUN_KEY);
  });
  return () => {
    stopped = true;
    active = false;
    forgetUndo(MODULE_ID);
    clearTimeout(timer);
    clearTimeout(midnight);
    sub?.unsubscribe();
    if (typeof document !== 'undefined')
      document.removeEventListener('visibilitychange', onVisible);
    offRequested();
    offUnrequested();
    offRest();
    offAnswered();
    offDisabling();
  };
}

/** Tests: run against fixed sources instead of the module states. */
export function setManifestsForTests(
  fn: (() => Promise<readonly ModuleManifest[]>) | undefined,
): void {
  manifestsFor = fn;
  stopped = false;
}

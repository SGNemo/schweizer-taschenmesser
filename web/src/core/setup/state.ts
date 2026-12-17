/**
 * Setup progress. Device-local (`_meta`, key `setup.state`): never synced, never in a backup.
 * It holds step ids only – no values, no secrets.
 */
import { z } from 'zod';
import { rwTransaction } from '@/core/db/tx';
import { db as defaultDb, type TaschenmesserDB } from '@/core/db/db';
import { logLine } from '@/core/diagnostics/errorLog';
import { SETUP_VERSION } from './types';

export const SETUP_STATE_KEY = 'setup.state';

export const SETUP_STATUSES = ['notStarted', 'inProgress', 'dismissed', 'completed'] as const;
export type SetupStatus = (typeof SETUP_STATUSES)[number];

export const setupStateSchema = z.strictObject({
  status: z.enum(SETUP_STATUSES),
  doneSteps: z.array(z.string()),
  skippedSteps: z.array(z.string()),
  /** `SETUP_VERSION` the user last went through; newer steps are offered afterwards. */
  version: z.number().int().min(0),
  lastStep: z.string().optional(),
  /**
   * Where "Fortsetzen" opens: the step on screen at "Später fortsetzen", or the next first-run question once one
   * was answered (so a reload continues at the same question, QA round 8, E2).
   */
  pausedAt: z.string().optional(),
  /** It is one of the first-run questions, so they continue as questions. */
  pausedQuick: z.boolean().optional(),
  checklistHidden: z.boolean(),
});
export type SetupState = z.infer<typeof setupStateSchema>;

export function initialState(status: SetupStatus = 'notStarted'): SetupState {
  return {
    status,
    doneSteps: [],
    skippedSteps: [],
    version: SETUP_VERSION,
    checklistHidden: false,
  };
}

const meta = (database: TaschenmesserDB) =>
  database.table<{ key: string; value: unknown }, string>('_meta');

/** The stored state of a `_meta` row's value; `null` when missing or unreadable. */
function parseState(value: unknown): SetupState | null {
  const parsed = setupStateSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

/** `null` when never written (or unreadable – then the migration writes a fresh one). */
export async function readSetupState(
  database: TaschenmesserDB = defaultDb,
): Promise<SetupState | null> {
  return parseState((await meta(database).get(SETUP_STATE_KEY))?.value);
}

/**
 * Read-modify-write in one transaction, so every change of progress is atomic. Only Dexie promises are awaited inside
 * (`update` is synchronous). Brave on the PC can end the transaction before its write ("Transaction committed too
 * early", as in `detect.ts`); the same read and write then run without it: one device-local row, so the only loss is
 * the guarantee against a write in between. Without that fallback every "Weiter" and "Später fortsetzen" of the
 * assistant failed there and left it stuck (2026-12-17).
 */
export async function updateSetupState(
  update: (state: SetupState) => SetupState,
  database: TaschenmesserDB = defaultDb,
): Promise<SetupState> {
  const table = meta(database);
  const write = (row: { value: unknown } | undefined) => {
    const next = setupStateSchema.parse(update(parseState(row?.value) ?? initialState()));
    // A cleared pause leaves no empty keys behind: the row holds only what is set.
    for (const key of Object.keys(next) as (keyof SetupState)[])
      if (next[key] === undefined) delete next[key];
    return table.put({ key: SETUP_STATE_KEY, value: next }).then(() => next);
  };
  try {
    return await rwTransaction(database, [table], () => table.get(SETUP_STATE_KEY).then(write));
  } catch (e) {
    if ((e as { name?: unknown } | null)?.name !== 'PrematureCommitError') throw e;
    logLine('warn', 'db', 'updateSetupState: transaction committed too early, write without it');
    return write(await table.get(SETUP_STATE_KEY));
  }
}

/** Marks progress on the first change so an app that is closed mid-way offers to resume. */
const started = (s: SetupState): SetupStatus =>
  s.status === 'notStarted' ? 'inProgress' : s.status;

/** Answering a step (or finishing, ending) ends the remembered pause. */
const unpaused = { pausedAt: undefined, pausedQuick: undefined };

/** Where to continue after an answer: `at` (the next first-run question), else nowhere in particular. */
export interface ContinueAt {
  step: string;
  quick: boolean;
}
const resumeAtNext = (at?: ContinueAt) =>
  at ? { pausedAt: at.step, pausedQuick: at.quick } : unpaused;

const without = (list: string[], id: string) => list.filter((x) => x !== id);
const withId = (list: string[], id: string) => (list.includes(id) ? list : [...list, id]);

export const markStepDone = (id: string, database?: TaschenmesserDB, next?: ContinueAt) =>
  updateSetupState(
    (s) => ({
      ...s,
      status: started(s),
      doneSteps: withId(s.doneSteps, id),
      skippedSteps: without(s.skippedSteps, id),
      lastStep: id,
      ...resumeAtNext(next),
    }),
    database,
  );

export const markStepSkipped = (id: string, database?: TaschenmesserDB, next?: ContinueAt) =>
  updateSetupState(
    (s) => ({
      ...s,
      status: started(s),
      skippedSteps: withId(s.skippedSteps, id),
      doneSteps: without(s.doneSteps, id),
      lastStep: id,
      ...resumeAtNext(next),
    }),
    database,
  );

/** "Später fortsetzen": keeps all progress and remembers the step on screen (ids only). */
export const pauseSetup = (database?: TaschenmesserDB, at?: { step: string; quick: boolean }) =>
  updateSetupState(
    (s) =>
      s.status === 'completed'
        ? s
        : {
            ...s,
            status: 'inProgress',
            ...(at ? { pausedAt: at.step, pausedQuick: at.quick } : unpaused),
          },
    database,
  );

/** "Einrichtung beenden": progress stays, the rest lives on in the checklist. */
export const dismissSetup = (database?: TaschenmesserDB) =>
  updateSetupState(
    (s) => (s.status === 'completed' ? s : { ...s, status: 'dismissed', ...unpaused }),
    database,
  );

export const completeSetup = (database?: TaschenmesserDB) =>
  updateSetupState(
    (s) => ({ ...s, status: 'completed', version: SETUP_VERSION, ...unpaused }),
    database,
  );

export const setChecklistHidden = (hidden: boolean, database?: TaschenmesserDB) =>
  updateSetupState((s) => ({ ...s, checklistHidden: hidden }), database);

export interface StepLike {
  id: string;
  since: number;
}
export type StepProgress = 'done' | 'skipped' | 'open';

export function stepProgress(state: SetupState, id: string, autoDone = false): StepProgress {
  if (state.doneSteps.includes(id) || autoDone) return 'done';
  return state.skippedSteps.includes(id) ? 'skipped' : 'open';
}

/** Steps introduced after the version the user last completed. */
export function newSteps<T extends StepLike>(steps: readonly T[], state: SetupState): T[] {
  return steps.filter((s) => s.since > state.version && !state.doneSteps.includes(s.id));
}

/** First step that is neither done nor skipped, or `undefined` when everything was handled. */
export function resumeStep<T extends StepLike>(
  steps: readonly T[],
  state: SetupState,
): T | undefined {
  return steps.find((s) => stepProgress(state, s.id) === 'open');
}

/**
 * Where "Fortsetzen" opens: the step that was on screen at the pause while it is still open (in the
 * questions when it was paused there), else the first open step.
 */
export function resumeTarget<T extends StepLike>(
  steps: readonly T[],
  state: SetupState,
): { step: T; quick: boolean } | undefined {
  const paused = state.pausedAt ? steps.find((s) => s.id === state.pausedAt) : undefined;
  if (paused && stepProgress(state, paused.id) === 'open')
    return { step: paused, quick: state.pausedQuick === true };
  const first = resumeStep(steps, state);
  return first ? { step: first, quick: false } : undefined;
}

/**
 * What "Weiter" records. Done only when the step wrote something (or its default is the answer);
 * a step that merely was looked at stays on the checklist as skipped ("Später").
 */
export function continueOutcome(
  step: { settledByContinue?: boolean },
  committed: boolean,
  result: void | 'skipped',
): 'done' | 'skipped' {
  if (result === 'skipped') return 'skipped';
  return committed || step.settledByContinue ? 'done' : 'skipped';
}

/** Steps that count in "x von y" – hints are shown but never counted. One number everywhere. */
export function countedSteps<T extends { hint?: boolean }>(steps: readonly T[]): T[] {
  return steps.filter((s) => !s.hint);
}

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import {
  completeSetup,
  continueOutcome,
  countedSteps,
  dismissSetup,
  initialState,
  markStepDone,
  markStepSkipped,
  newSteps,
  pauseSetup,
  readSetupState,
  resumeStep,
  resumeTarget,
  setChecklistHidden,
  SETUP_STATE_KEY,
  stepProgress,
  updateSetupState,
} from './state';
import { SETUP_VERSION } from './types';

beforeEach(async () => {
  await db.table('_meta').delete(SETUP_STATE_KEY);
});

describe('setup state', () => {
  it('is empty until written and starts as notStarted', async () => {
    expect(await readSetupState()).toBeNull();
    expect(initialState()).toMatchObject({ status: 'notStarted', doneSteps: [], skippedSteps: [] });
  });

  it('writes without the transaction when the browser commits it too early (Brave on the PC)', async () => {
    const early = Object.assign(new Error('Transaction committed too early'), {
      name: 'PrematureCommitError',
    });
    const tx = vi.spyOn(db, 'transaction').mockRejectedValueOnce(early);
    await markStepDone('core.basics');
    expect(tx).toHaveBeenCalledTimes(1);
    tx.mockRestore();
    expect((await readSetupState())?.doneSteps).toEqual(['core.basics']);
    // any other failure still fails
    const other = vi.spyOn(db, 'transaction').mockRejectedValueOnce(new Error('quota'));
    await expect(markStepDone('core.look')).rejects.toThrow('quota');
    other.mockRestore();
  });

  it('records a step immediately and moves notStarted to inProgress', async () => {
    const s = await markStepDone('a');
    expect(s).toMatchObject({ status: 'inProgress', doneSteps: ['a'], lastStep: 'a' });
    expect(await readSetupState()).toEqual(s);
  });

  it('done and skipped exclude each other and are idempotent', async () => {
    await markStepSkipped('a');
    await markStepDone('a');
    await markStepDone('a');
    expect(await readSetupState()).toMatchObject({ doneSteps: ['a'], skippedSteps: [] });
    await markStepSkipped('a');
    expect(await readSetupState()).toMatchObject({ doneSteps: [], skippedSteps: ['a'] });
  });

  it('pause keeps progress, dismiss keeps progress, complete finishes', async () => {
    await markStepDone('a');
    expect((await pauseSetup()).status).toBe('inProgress');
    const dismissed = await dismissSetup();
    expect(dismissed).toMatchObject({ status: 'dismissed', doneSteps: ['a'] });
    expect((await completeSetup()).status).toBe('completed');
    // A finished setup is not reopened by a later cancel.
    expect((await dismissSetup()).status).toBe('completed');
    expect((await pauseSetup()).status).toBe('completed');
  });

  it('hides and shows the checklist without touching progress', async () => {
    await markStepDone('a');
    expect(await setChecklistHidden(true)).toMatchObject({
      checklistHidden: true,
      doneSteps: ['a'],
    });
  });

  it('refuses anything but the known fields, so values and secrets cannot slip in', async () => {
    await expect(
      updateSetupState((s) => ({ ...s, apiKey: 'sk-invented' }) as never),
    ).rejects.toThrow();
    expect(await readSetupState()).toBeNull();
  });

  it('never syncs: it lives in the local _meta table only', async () => {
    await markStepDone('a');
    expect(await db.table('_outbox').count()).toBe(0);
    expect(await db.table('_meta').get(SETUP_STATE_KEY)).toBeDefined();
  });

  it('resumes at the first open step and reports progress per step', () => {
    const steps = [
      { id: 'a', since: 1 },
      { id: 'b', since: 1 },
      { id: 'c', since: 1 },
    ];
    const state = { ...initialState(), doneSteps: ['a'], skippedSteps: ['b'] };
    expect(resumeStep(steps, state)?.id).toBe('c');
    expect(stepProgress(state, 'a')).toBe('done');
    expect(stepProgress(state, 'b')).toBe('skipped');
    expect(stepProgress(state, 'c')).toBe('open');
    expect(stepProgress(state, 'c', true)).toBe('done');
  });

  it('offers steps added in a later version without repeating the old ones', () => {
    const steps = [
      { id: 'a', since: 1 },
      { id: 'n', since: SETUP_VERSION + 1 },
    ];
    const state = { ...initialState(), doneSteps: ['a'] };
    expect(newSteps(steps, state).map((s) => s.id)).toEqual(['n']);
    expect(newSteps(steps, { ...state, version: SETUP_VERSION + 1 })).toEqual([]);
  });
});

describe('honest progress', () => {
  it('counts "Weiter" as done only when something was written or the default is the answer', () => {
    expect(continueOutcome({}, true, undefined)).toBe('done');
    expect(continueOutcome({}, false, undefined)).toBe('skipped');
    expect(continueOutcome({ settledByContinue: true }, false, undefined)).toBe('done');
    expect(continueOutcome({}, true, 'skipped')).toBe('skipped');
    expect(continueOutcome({ settledByContinue: true }, true, 'skipped')).toBe('skipped');
  });

  it('never counts hint steps, so the wizard and the card show the same total', () => {
    const steps = [{ id: 'a' }, { id: 'b', hint: true }, { id: 'c' }];
    expect(countedSteps(steps).map((x) => x.id)).toEqual(['a', 'c']);
  });
});

describe('A01: resume exactly where the setup was paused', () => {
  const steps = [
    { id: 'core.basics', since: 1 },
    { id: 'core.sync', since: 1 },
    { id: 'core.profiles', since: 1 },
  ];

  it('remembers the step and the question mode of the pause', async () => {
    await markStepDone('core.basics');
    const s = await pauseSetup(undefined, { step: 'core.profiles', quick: true });
    expect(s).toMatchObject({ status: 'inProgress', pausedAt: 'core.profiles', pausedQuick: true });
  });

  it('resumes at the paused step, not at the first open one', () => {
    const state = {
      ...initialState('inProgress'),
      doneSteps: ['core.basics'],
      pausedAt: 'core.profiles',
      pausedQuick: true,
    };
    expect(resumeStep(steps, state)?.id).toBe('core.sync');
    expect(resumeTarget(steps, state)).toEqual({ step: steps[2], quick: true });
  });

  it('answering a step or ending the setup forgets the pause', async () => {
    await pauseSetup(undefined, { step: 'core.profiles', quick: true });
    expect((await markStepDone('core.profiles')).pausedAt).toBeUndefined();
    await pauseSetup(undefined, { step: 'core.sync', quick: false });
    expect((await pauseSetup()).pausedAt).toBeUndefined();
  });

  it('falls back to the first open step once the paused one is handled', () => {
    const state = {
      ...initialState('inProgress'),
      doneSteps: ['core.basics', 'core.profiles'],
      pausedAt: 'core.profiles',
    };
    expect(resumeTarget(steps, state)).toEqual({ step: steps[1], quick: false });
  });
});

describe('QA round 8, E2: one measure, and a reload continues at the same question', () => {
  const steps = [
    { id: 'core.basics', since: 1 },
    { id: 'core.sync', since: 1 },
    { id: 'core.look', since: 1 },
    { id: 'core.profiles', since: 1 },
  ];

  it('an answered question notes the next one, so "Fortsetzen" opens it as a question', async () => {
    await markStepDone('core.basics', undefined, { step: 'core.look', quick: true });
    const s = await markStepSkipped('core.look', undefined, { step: 'core.profiles', quick: true });
    expect(s).toMatchObject({ pausedAt: 'core.profiles', pausedQuick: true });
    // Not the first open step of the whole list ("Schritt 2 von 14"), but question 3.
    expect(resumeStep(steps, s)?.id).toBe('core.sync');
    expect(resumeTarget(steps, s)).toEqual({ step: steps[3], quick: true });
  });

  it('a step answered outside the questions notes nothing', async () => {
    await markStepDone('core.basics', undefined, { step: 'core.look', quick: true });
    expect((await markStepDone('core.sync')).pausedAt).toBeUndefined();
  });
});

// @vitest-environment jsdom
/** The action kinds the engine test does not reach: suggestions, a running focus round, profiles, a failing action. */
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { clearAll, ctxFor, useFixedClock } from '@/core/ai/testing';
import { db } from '@/core/db/db';
import { startSession } from '@/core/focus/session';
import { clearFocusSession, getFocusSession, saveFocusSession } from '@/core/focus/state';
import { applyProfile, builtinProfiles, lastAppliedProfileId } from '@/core/settings/profiles';
import { now, setNow, today } from '@/core/time/now';
import { taskRepo } from '@/modules/todos/repo';
import { runActions, stableId, undoSideEffects, type RunContext } from './actions';
import { listNotices } from './notices';
import type { Action } from './types';

const { manifests, known } = ctxFor();

const run = (actions: Action[], over: Partial<RunContext> = {}) =>
  runActions({
    rule: {
      id: 'r1',
      title: 'Rule',
      trigger: { kind: 'event', type: 'invoice.dueSoon' },
      conditions: [],
      actions,
      limitPerHour: 0,
    },
    event: { type: 'invoice.dueSoon', key: 'inv1', at: 0, data: { payee: 'Stadtwerke' } },
    groupId: 'g1',
    at: now(),
    today: today(),
    dryRun: false,
    manifests,
    known,
    database: db,
    ...over,
  });

const profile = (id: string): Action => ({ kind: 'profile', profileId: id });
const suggest: Action = {
  kind: 'suggest',
  module: 'todos',
  action: 'create',
  data: { title: 'Pay {payee}' },
};

beforeEach(async () => {
  useFixedClock();
  await clearAll();
  for (const t of ['_imports', '_meta', '_automationLog']) await db.table(t).clear();
  await clearFocusSession();
  localStorage.clear();
});
afterAll(() => setNow());

describe('runActions', () => {
  it('a suggestion is only a hint: the entry is not written', async () => {
    expect(await run([suggest])).toEqual([{ kind: 'suggest', module: 'todos', ok: true }]);
    expect(await taskRepo.active().toArray()).toEqual([]);
    expect(await listNotices(db)).toMatchObject([
      {
        title: 'Pay Stadtwerke',
        groupId: 'g1',
        suggestion: { module: 'todos', action: 'create', data: { title: 'Pay Stadtwerke' } },
      },
    ]);
  });

  it('leaves a running focus round alone, also on undo', async () => {
    await saveFocusSession(startSession({ id: 'mine', title: 'Mine' }, 25, now()));
    expect(await run([{ kind: 'focus', title: 'Auto', minutes: 10 }])).toEqual([
      { kind: 'focus', ok: true, note: 'busy' },
    ]);
    await undoSideEffects('g1', db);
    expect((await getFocusSession())?.taskId).toBe('mine');
  });

  it('switches the profile, and undo goes back to the one before', async () => {
    await applyProfile(builtinProfiles().find((p) => p.id === 'work')!);
    expect(await run([profile('quiet')])).toEqual([{ kind: 'profile', ok: true }]);
    expect(lastAppliedProfileId()).toBe('quiet');
    await undoSideEffects('g1', db);
    expect(lastAppliedProfileId()).toBe('work');
  });

  it('reports a profile that no longer exists and changes nothing', async () => {
    expect(await run([profile('gone')])).toEqual([
      { kind: 'profile', ok: false, note: 'unknown-profile' },
    ]);
    expect(lastAppliedProfileId()).toBeUndefined();
  });

  it('a dry run only says what would happen, for every kind', async () => {
    const out = await run(
      [
        suggest,
        { kind: 'notice', title: 'Hint' },
        { kind: 'focus', title: 'Auto', minutes: 10 },
        profile('quiet'),
      ],
      { dryRun: true },
    );
    expect(out.map((o) => [o.kind, o.ok, o.note])).toEqual([
      ['suggest', true, 'dry'],
      ['notice', true, 'dry'],
      ['focus', true, 'dry'],
      ['profile', true, 'dry'],
    ]);
    expect(await listNotices(db)).toEqual([]);
    expect(await getFocusSession()).toBeUndefined();
    expect(lastAppliedProfileId()).toBeUndefined();
  });

  it('respects the allow-list of the registry', async () => {
    expect(await run([suggest], { allowed: () => false })).toEqual([
      { kind: 'suggest', module: 'todos', ok: false, note: 'not-allowed' },
    ]);
  });

  it('an action that throws does not stop the next one', async () => {
    const broken: Action = {
      kind: 'notice',
      get title(): string {
        throw new Error('broken rule');
      },
    };
    const out = await run([broken, { kind: 'notice', title: 'Still here' }]);
    expect(out).toEqual([
      { kind: 'notice', ok: false, note: 'error' },
      { kind: 'notice', ok: true },
    ]);
    expect((await listNotices(db)).map((n) => n.title)).toEqual(['Still here']);
  });
});

describe('stableId', () => {
  it('is the same on every device and differs per occurrence', () => {
    expect(stableId('r1|inv1|0')).toBe(stableId('r1|inv1|0'));
    expect(stableId('r1|inv1|0')).not.toBe(stableId('r1|inv2|0'));
    expect(stableId('')).toMatch(/^[0-9a-f]{16}$/);
  });
});

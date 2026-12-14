/**
 * Planner day room 2b privacy pin: a habit's name may be personal. A habit turn in the plan gets no calendar block, no
 * planner notification, no focus round and no place in the run record – its title reaches only the planner's surfaces
 * (and, from package 4, the „Heute“ card). Cross-module on purpose (habits → planner), so it lives in core.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { getMeta } from '@/core/db/metaKv';
import { createCollectionRepo } from '@/core/db/repo';
import { collectCalendarItems } from '@/core/modules/contributions';
import { getManifest } from '@/core/modules/registry';
import { setSettings } from '@/core/settings/settings';
import { FOCUS_SCOPE } from '@/core/settings/focus';
import { setNow } from '@/core/time/now';
import { toEpoch } from '@/core/time/dates';
import plannerNotifications from '@/modules/planner/notifications';
import { assignmentRepo } from '@/modules/planner/repo';
import { LAST_RUN_KEY, runPlanner } from '@/modules/planner/run';
import { DEFAULT_PLANNER_SETTINGS } from '@/modules/planner/settings';
import habitsSource from '@/modules/habits/plannable';

const TODAY = '2026-11-09'; // Monday
const habits = getManifest('habits')!;
const planner = getManifest('planner')!;
const goalRepo = createCollectionRepo(habits, 'goal');
const NAME = /Tagebuch Fuchsbauer/;

beforeEach(async () => {
  setNow(() => new Date(2026, 10, 9, 10, 0).getTime());
  for (const t of [
    'planner_day',
    'planner_item',
    'planner_assignment',
    'habits_goal',
    'habits_entry',
    '_settings',
    '_meta',
    '_modules',
  ])
    await db.table(t).clear();
  await db.table('_modules').put({
    id: 'planner',
    enabled: true,
    dataPolicy: null,
    createdAt: 1,
    updatedAt: 1,
    deviceId: 't',
    deletedAt: null,
    _f: {},
  });
  await goalRepo.create({
    name: 'Tagebuch Fuchsbauer',
    kind: 'yesno',
    target: 1,
    period: 'day',
    weeklyTimes: 3,
    minutes: 15,
    order: 0,
    planner: true,
  });
  // A weekly goal that kept minutes from a daily past (sync, import): still no engine item, no title anywhere.
  await goalRepo.create({
    name: 'Tagebuch Fuchsbauer woche',
    kind: 'yesno',
    target: 1,
    period: 'week',
    weeklyTimes: 3,
    minutes: 30,
    order: 1,
    planner: true,
  });
});
afterEach(() => setNow());

describe('a habit’s name never leaves the planner’s own surfaces', () => {
  it('not in the run record, the plan rows, the calendar items (the assistant’s agenda) or the notifications', async () => {
    const items = await habitsSource.list({ today: TODAY, until: '2026-11-22' });
    expect(items.length).toBeGreaterThan(0);
    expect(items.every((i) => i.recurring === true && NAME.test(i.title))).toBe(true);

    const run = await runPlanner(
      {
        today: TODAY,
        manifests: [habits],
        settings: { ...DEFAULT_PLANNER_SETTINGS, horizonDays: '14' },
        planLimit: 3,
        settled: true,
      },
      { force: true, reshuffle: true },
    );
    expect(run.ran).toBe(true);
    expect(JSON.stringify(await getMeta(LAST_RUN_KEY))).not.toMatch(NAME);
    expect(await assignmentRepo.active().toArray()).toEqual([]);
    expect(JSON.stringify(await db.table('planner_item').toArray())).not.toMatch(NAME);

    // The calendar items the agenda, the tray and the assistant read: the planner's contribution names no habit.
    const range = { from: TODAY, to: '2026-11-22' };
    expect(JSON.stringify(await collectCalendarItems(range, [planner]))).not.toMatch(NAME);

    await setSettings(FOCUS_SCOPE, { restReminder: true, quietHours: false });
    const notes = await plannerNotifications({
      from: toEpoch(TODAY, '00:00'),
      to: toEpoch('2026-11-22', '23:59'),
    });
    expect(JSON.stringify(notes)).not.toMatch(NAME);
  });
});

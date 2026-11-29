// @vitest-environment jsdom
/**
 * `fallbackDay` (planner day room 2a, CONCEPT-LINKS L5): a turn that stands in the plan by its module's own rule reads
 * „Im Plan · Di“ without a row; a stored row from today on still wins; a passed fallback day says nothing; a passed row
 * of this turn says „war …“.
 */
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { setNow } from '@/core/time/now';
import { planMarkOf } from './planMarkRead';

const NOW = new Date(2026, 10, 30, 10, 0).getTime(); // Monday 2026-11-30
const stamp = { createdAt: 1, updatedAt: 1, deviceId: 't', deletedAt: null, _f: {} };

beforeEach(async () => {
  setNow(() => NOW);
  for (const t of ['planner_assignment', 'planner_item', '_modules', '_links'])
    await db.table(t).clear();
  await db.table('_modules').put({ id: 'planner', enabled: true, dataPolicy: null, ...stamp });
});
afterEach(() => setNow());

describe('fallbackDay', () => {
  it('names the day and leads to the turn’s row key when no row exists', async () => {
    expect(
      await planMarkOf('routines', {
        id: 'r1',
        fallbackDay: '2026-12-01',
        fallbackKey: 'routines:r1:2026-12-01',
      }),
    ).toEqual({ kind: 'day', date: '2026-12-01', locked: false, rowKey: 'routines:r1:2026-12-01' });
  });

  it('a stored row from today on wins', async () => {
    await db.table('planner_assignment').put({
      id: 'routines:r1:2026-12-01#0',
      itemKey: 'routines:r1:2026-12-01',
      k: 0,
      of: 1,
      date: '2026-12-03',
      minutes: 10,
      order: 0,
      reason: 'new',
      ...stamp,
    });
    expect(
      await planMarkOf('routines', {
        id: 'r1',
        fallbackDay: '2026-12-01',
        fallbackKey: 'routines:r1:2026-12-01',
      }),
    ).toMatchObject({ kind: 'day', date: '2026-12-03' });
  });

  it('a fallback day before today says nothing', async () => {
    expect(await planMarkOf('routines', { id: 'r1', fallbackDay: '2026-11-29' })).toBeNull();
  });
  it('no day mark for a turn whose occurrence is „Nicht planen“; a passed row of this turn says „war …“', async () => {
    await db.table('planner_item').put({
      id: 'routines:r1:2026-11-30',
      source: { module: 'routines', id: 'r1:2026-11-30' },
      excluded: true,
      order: 0,
      ...stamp,
    });
    const thing = { id: 'r1', fallbackDay: '2026-11-30', fallbackKey: 'routines:r1:2026-11-30' };
    expect(await planMarkOf('routines', thing)).toBeNull();
    await db.table('planner_item').clear();
    await db.table('planner_assignment').put({
      id: 'routines:r1:2026-11-30#0',
      itemKey: 'routines:r1:2026-11-30',
      k: 0,
      of: 1,
      date: '2026-11-27',
      minutes: 10,
      order: 0,
      reason: 'new',
      ...stamp,
    });
    expect(await planMarkOf('routines', thing)).toMatchObject({
      kind: 'passed',
      date: '2026-11-27',
    });
  });

  it('rows of earlier turns (never tidied) do not hide the current turn’s day mark', async () => {
    await db.table('planner_assignment').put({
      id: 'routines:r1:2026-11-20#0',
      itemKey: 'routines:r1:2026-11-20',
      k: 0,
      of: 1,
      date: '2026-11-21',
      minutes: 10,
      order: 0,
      reason: 'new',
      ...stamp,
    });
    expect(
      await planMarkOf('routines', {
        id: 'r1',
        fallbackDay: '2026-12-01',
        fallbackKey: 'routines:r1:2026-12-01',
      }),
    ).toMatchObject({ kind: 'day', date: '2026-12-01' });
  });
});

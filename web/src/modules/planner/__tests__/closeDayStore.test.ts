/**
 * Planner day room 5 (council round 2): writing the closed day asks for the native schedule's rebuild – Android plans
 * the evening „Tag abschließen?“ ahead, and a `_meta` write is no trigger of its own. Both ways: closed and open again.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { getMeta } from '@/core/db/metaKv';
import { CLOSED_DAY_KEY } from '../close';
import { storeClosedDay } from '../closeDay';

const resync = vi.fn(async () => 0);
vi.mock('@/core/notifications/nativeSchedule', () => ({ resyncNativeSchedule: () => resync() }));

beforeEach(async () => {
  resync.mockClear();
  await db.table('_meta').clear();
});

describe('storeClosedDay', () => {
  it('closing writes the day and asks for a rebuild', async () => {
    await storeClosedDay('2026-11-30');
    expect(await getMeta(CLOSED_DAY_KEY)).toBe('2026-11-30');
    expect(resync).toHaveBeenCalledTimes(1);
  });

  it('„Wieder aufmachen“ removes it and asks for a rebuild', async () => {
    await storeClosedDay('2026-11-30');
    await storeClosedDay(undefined);
    expect(await getMeta(CLOSED_DAY_KEY)).toBeUndefined();
    expect(resync).toHaveBeenCalledTimes(2);
  });

  it('a failing rebuild leaves the stored day', async () => {
    resync.mockRejectedValueOnce(new Error('no'));
    await storeClosedDay('2026-11-30');
    expect(await getMeta(CLOSED_DAY_KEY)).toBe('2026-11-30');
  });
});

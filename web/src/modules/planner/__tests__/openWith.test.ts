import { describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { setSettings } from '@/core/settings/settings';
import { getPlannerSettings } from '../prefs';
import { mergeOps, type SyncRow } from '@/core/sync/ops';
import { DEFAULT_PLANNER_SETTINGS, PLANNER_SCOPE, plannerSettingsSchema } from '../settings';

// Planner day room, package 1a: „Planer öffnet mit“ is a flat synced field of the planner's settings row.
const op = (field: string, value: unknown, hlc: string) => ({
  collection: '_settings',
  id: PLANNER_SCOPE,
  field,
  hlc,
  value,
});
const A1 = '1764000000000-0000-deviceaa';
const B1 = '1764000000500-0000-devicebb';
const A2 = '1764000001000-0000-deviceaa';

describe('openWith converges on two devices', () => {
  it('another field changed on the other device never takes it along (flat field, LWW per field)', () => {
    const ops = [op('openWith', 'week', A1), op('expandRows', false, B1)];
    const ab = mergeOps(undefined, PLANNER_SCOPE, ops).row;
    const ba = mergeOps(undefined, PLANNER_SCOPE, [...ops].reverse()).row;
    expect(ab).toEqual(ba);
    expect(ab).toMatchObject({ openWith: 'week', expandRows: false });
  });

  it('both set it: the later change wins on both, in any order', () => {
    const ops = [op('openWith', 'week', A1), op('openWith', 'day', B1), op('openWith', 'week', A2)];
    const orders = [ops, [ops[2]!, ops[0]!, ops[1]!], [...ops].reverse()];
    const rows = orders.map((o) => mergeOps(undefined, PLANNER_SCOPE, o).row as SyncRow);
    for (const r of rows) expect(r.openWith).toBe('week');
  });

  it('unset reads as today’s room; the stored choice is read back', async () => {
    await db.table('_settings').clear();
    expect((await getPlannerSettings()).openWith).toBe('day');
    await setSettings(PLANNER_SCOPE, { openWith: 'week' }, DEFAULT_PLANNER_SETTINGS);
    expect((await getPlannerSettings()).openWith).toBe('week');
    expect(plannerSettingsSchema.shape.openWith.safeParse('month').success).toBe(false);
  });
});

// Planner day room 3: „Durchgang anbieten“ (`passOffer`) is a flat synced field as well; unset = on.
describe('passOffer converges on two devices', () => {
  it('off on one device, another field on the other: both kept, in any order', () => {
    const ops = [op('passOffer', false, A1), op('openWith', 'week', B1)];
    const ab = mergeOps(undefined, PLANNER_SCOPE, ops).row;
    const ba = mergeOps(undefined, PLANNER_SCOPE, [...ops].reverse()).row;
    expect(ab).toEqual(ba);
    expect(ab).toMatchObject({ passOffer: false, openWith: 'week' });
  });

  it('both set it: the later change wins; unset reads as on', async () => {
    const ops = [op('passOffer', false, A1), op('passOffer', true, B1), op('passOffer', false, A2)];
    for (const o of [ops, [...ops].reverse()])
      expect((mergeOps(undefined, PLANNER_SCOPE, o).row as SyncRow).passOffer).toBe(false);
    await db.table('_settings').clear();
    expect((await getPlannerSettings()).passOffer).toBeUndefined();
  });
});

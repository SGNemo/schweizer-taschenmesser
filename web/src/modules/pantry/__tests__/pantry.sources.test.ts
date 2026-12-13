/** The pantry's contributions to "Jetzt wichtig", the automation engine and the reminders. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import type { AutomationEvent } from '@/core/automation/types';
import { setNow } from '@/core/time/now';
import { toEpoch } from '@/core/time/dates';
import attention from '../attention';
import automation from '../automation';
import notifications from '../notifications';
import { itemRepo } from '../repo';

const TODAY = '2026-10-05';

beforeEach(async () => {
  for (const t of ['pantry_item', '_settings']) await db.table(t).clear();
  setNow(() => toEpoch(TODAY, '09:00'));
});
afterEach(() => setNow());

const seed = async () => {
  await itemRepo.create({ name: 'Joghurt', place: 'fridge', count: 1, expires: '2026-10-04' });
  await itemRepo.create({ name: 'Käse', place: 'fridge', count: 1, expires: '2026-10-07' });
  await itemRepo.create({ name: 'Reis', place: 'pantry', count: 1, minCount: 1 });
  await itemRepo.create({ name: 'Nudeln', place: 'pantry', count: 4, minCount: 1 });
};

describe('attention', () => {
  it('nothing to show for an empty or healthy pantry', async () => {
    await itemRepo.create({ name: 'Nudeln', place: 'pantry', count: 4, minCount: 1 });
    expect(await attention({ today: TODAY })).toEqual([]);
  });

  it('one warning each for expired, expiring soon and low stock, never red', async () => {
    await seed();
    const out = await attention({ today: TODAY });
    expect(out.map((a) => a.id).sort()).toEqual(['pantry:expired', 'pantry:low', 'pantry:soon']);
    expect(out.every((a) => a.tone === 'warning' && a.to === '/pantry')).toBe(true);
    expect(out.find((a) => a.id === 'pantry:expired')?.title).toBe('1 Vorrat abgelaufen');
  });
});

describe('automation', () => {
  const base = { at: 1 } as AutomationEvent;
  const signal = (count: number, before: number) => ({
    table: 'pantry_item',
    kind: 'updated' as const,
    id: 'r',
    data: { name: 'Reis', count, minCount: 1, place: 'pantry' },
    before: { count: before },
  });

  it('derives "below minimum" only when the count crosses the minimum', () => {
    const [event] = automation.derive!(signal(1, 2), base);
    expect(event?.type).toBe('pantry.belowMinimum');
    expect(event?.key).toBe('pantry.belowMinimum:r:1');
    expect(automation.derive!(signal(0, 1), base)).toEqual([]); // already at the minimum
    expect(automation.derive!(signal(3, 4), base)).toEqual([]); // still above
    expect(automation.derive!({ ...signal(1, 2), table: 'lists_item' }, base)).toEqual([]);
    expect(automation.derive!({ ...signal(1, 2), before: {} }, base)).toEqual([]);
  });

  it('the detector reports low stock and anything expiring within two weeks', async () => {
    await seed();
    await itemRepo.create({ name: 'Mehl', place: 'pantry', count: 1, expires: '2026-12-01' });
    await itemRepo.create({ name: 'Leer', place: 'pantry', count: 0, expires: '2026-10-06' });
    const out = await automation.detectors![0]!({ today: TODAY } as never);
    expect(out.map((e) => `${e.type}:${e.title}`).sort()).toEqual([
      'pantry.belowMinimum:Reis',
      'pantry.expiringSoon:Käse',
    ]);
    expect(out.find((e) => e.title === 'Käse')?.data).toMatchObject({ daysLeft: 2 });
  });
});

describe('notifications', () => {
  it('one reminder a day ahead at 18:00 for stock that is not used up', async () => {
    const kept = await itemRepo.create({
      name: 'Käse',
      place: 'fridge',
      count: 1,
      expires: '2026-10-06',
    });
    await itemRepo.create({ name: 'Leer', place: 'fridge', count: 0, expires: '2026-10-06' });
    await itemRepo.create({ name: 'Später', place: 'fridge', count: 1, expires: '2026-10-20' });
    const gone = await itemRepo.create({
      name: 'Weg',
      place: 'fridge',
      count: 1,
      expires: '2026-10-06',
    });
    await itemRepo.remove(gone.id);
    const out = await notifications({
      from: toEpoch(TODAY, '00:00'),
      to: toEpoch('2026-10-06', '00:00'),
    });
    expect(out).toEqual([
      expect.objectContaining({
        key: `pantry:${kept.id}:2026-10-06`,
        at: toEpoch(TODAY, '18:00'),
        title: 'Läuft bald ab: Käse',
        url: '/pantry',
      }),
    ]);
  });
});

// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { setNow } from '@/core/time/now';
import manifest from '../manifest';
import { migrations } from '../migrations';
import { nextTurn } from '../logic';
import source from '../plannable';
import { entryRepo, goalRepo } from '../repo';
import { goalSchema } from '../schema';
import { mergeOps, type SyncRow } from '@/core/sync/ops';

// Planner day room 2b: habits can be ticked in the plan. Monday 2026-11-09, invented data.
const MON = '2026-11-09';
const TUE = '2026-11-10';
const WED = '2026-11-11';

beforeEach(async () => {
  setNow(() => new Date(2026, 10, 9, 10, 0).getTime());
  await db.table('habits_goal').clear();
  await db.table('habits_entry').clear();
});
afterEach(() => setNow());

const goal = (name: string, extra: Record<string, unknown> = {}) =>
  goalRepo.create({
    name,
    kind: 'yesno',
    target: 1,
    period: 'day',
    weeklyTimes: 3,
    order: 0,
    planner: true,
    ...extra,
  });
const list = () => source.list({ today: MON, until: WED });

describe('habits in the plan', () => {
  it('off by default: a goal without the switch lists nothing; the shape step is lossless', async () => {
    await goal('Lesen', { planner: undefined });
    expect(await list()).toEqual([]);
    expect(manifest.version).toBe(3);
    expect(migrations?.[3]).toBeTypeOf('function');
    expect(goalSchema.safeParse({ name: 'x' }).success).toBe(true);
  });

  it('a daily goal: one recurring turn per scheduled day, none on a rest day; no minutes (its block keeps them)', async () => {
    const g = await goal('Lesen', { weekdays: [1, 3], minutes: 15 });
    await entryRepo.create(
      { goalId: g.id, date: WED, count: 0, skipped: true },
      { id: `${g.id}:${WED}` },
    );
    const items = await list();
    expect(items.map((i) => [i.id, i.day])).toEqual([[`${g.id}:${MON}`, MON]]);
    expect(items[0]).toMatchObject({ recurring: true, entityId: g.id, kind: 'habit' });
    expect(items[0]!.durationMin).toBeUndefined();
  });

  it('a weekly goal: one turn on today while the week is short, with „{m} von {n}“; reached earlier – gone', async () => {
    const g = await goal('Laufen', { period: 'week', weeklyTimes: 2 });
    const [turn] = await list();
    expect(turn).toMatchObject({
      id: `${g.id}:w${MON}`,
      day: MON,
      week: { done: 0, of: 2, until: '2026-11-15' },
    });
    expect(turn!.durationMin).toBeUndefined();
    // Reached before today (two days of last week do not count; two of this week do).
    setNow(() => new Date(2026, 10, 11, 10, 0).getTime());
    for (const d of [MON, TUE])
      await entryRepo.create({ goalId: g.id, date: d, count: 1 }, { id: `${g.id}:${d}` });
    expect(await source.list({ today: WED, until: WED })).toEqual([]);
  });

  it('onDone: only today’s turn; a count goal is raised to its target, a higher count stays', async () => {
    const g = await goal('Wasser', { kind: 'count', target: 8 });
    await source.onDone!(`${g.id}:${TUE}`);
    expect(await entryRepo.get(`${g.id}:${TUE}`)).toBeUndefined();
    await entryRepo.create({ goalId: g.id, date: MON, count: 3 }, { id: `${g.id}:${MON}` });
    await source.onDone!(`${g.id}:${MON}`);
    expect((await entryRepo.get(`${g.id}:${MON}`))?.count).toBe(8);
    await entryRepo.update(`${g.id}:${MON}`, { count: 10 });
    await source.onDone!(`${g.id}:${MON}`);
    expect((await entryRepo.get(`${g.id}:${MON}`))?.count).toBe(10);
    // Done today: listed done (the group's count), still one key.
    const today = (await list()).filter((i) => i.day === MON);
    expect(today).toEqual([expect.objectContaining({ id: `${g.id}:${MON}`, done: true })]);
  });

  it('a weekly turn: only this week’s key; a second tick writes nothing', async () => {
    const g = await goal('Laufen', { period: 'week' });
    await source.onDone!(`${g.id}:w2026-11-02`);
    expect(await entryRepo.get(`${g.id}:${MON}`)).toBeUndefined();
    await source.onDone!(`${g.id}:w${MON}`);
    const first = await entryRepo.get(`${g.id}:${MON}`);
    expect(first?.count).toBe(1);
    await source.onDone!(`${g.id}:w${MON}`);
    expect((await entryRepo.get(`${g.id}:${MON}`))?.updatedAt).toBe(first?.updatedAt);
    expect((await list())[0]).toMatchObject({ done: true });
  });

  it('planSwitches and onShowInPlan: the goal’s own switch, off stored as missing', async () => {
    const g = await goal('Lesen', { planner: undefined });
    await goal('Laufen', { period: 'week' });
    expect(await source.planSwitches!()).toEqual([
      { entityId: expect.any(String), title: 'Laufen', shown: true, daily: false },
      { entityId: g.id, title: 'Lesen', shown: false, daily: true },
    ]);
    await source.onShowInPlan!(g.id, true);
    expect((await goalRepo.get(g.id))?.planner).toBe(true);
    await source.onShowInPlan!(g.id, false);
    expect((await goalRepo.get(g.id))?.planner).toBeUndefined();
  });
  it('the switch converges on two devices: the later change wins, another field never takes it along', () => {
    const op = (field: string, value: unknown, hlc: string) => ({
      collection: 'habits_goal',
      id: 'g1',
      field,
      hlc,
      value,
    });
    const ops = [
      op('planner', true, '1764000000000-0000-deviceaa'),
      op('name', 'Lesen', '1764000000500-0000-devicebb'),
      op('planner', null, '1764000001000-0000-devicebb'),
    ];
    for (const o of [ops, [...ops].reverse()]) {
      const row = mergeOps(undefined, 'g1', o).row as SyncRow;
      expect(row.planner ?? undefined).toBeUndefined();
      expect(row.name).toBe('Lesen');
    }
  });
  it('the mark names only an open turn: none when the week is reached, the next day after a rest day', async () => {
    const w = await goal('Laufen', { period: 'week', weeklyTimes: 1, minutes: 30 });
    expect(nextTurn(w, [], MON)).toEqual({ day: MON, key: `habits:${w.id}:w${MON}` });
    // Minutes left from a daily past never reach a weekly turn.
    expect((await list()).find((i) => i.entityId === w.id)?.durationMin).toBeUndefined();
    expect(
      nextTurn(
        w,
        [
          { goalId: w.id, date: '2026-11-08', count: 1 },
          { goalId: w.id, date: MON, count: 0 },
        ],
        '2026-11-08',
      ),
    ).toBeUndefined();
    const d = await goal('Lesen');
    expect(nextTurn(d, [{ goalId: d.id, date: MON, count: 0, skipped: true }], MON)).toEqual({
      day: TUE,
      key: `habits:${d.id}:${TUE}`,
    });
    expect(nextTurn({ ...d, planner: undefined }, [], MON)).toBeUndefined();
  });
});

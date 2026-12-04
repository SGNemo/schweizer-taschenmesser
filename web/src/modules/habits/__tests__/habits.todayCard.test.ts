// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { setNow } from '@/core/time/now';
import { undoable, undoLast } from '@/core/undo';
import source from '../plannable';
import { entryId, entryRepo, goalRepo } from '../repo';

// QA round 7 H3: habits fill the card „Heute“'s group „Gewohnheiten“ through `plannable`. Monday 2026-11-09, invented.
const MON = '2026-11-09';

beforeEach(async () => {
  setNow(() => new Date(2026, 10, 9, 10, 0).getTime());
  await db.table('habits_goal').clear();
  await db.table('habits_entry').clear();
});
afterEach(() => setNow());

const goal = (name: string, order: number, extra: Record<string, unknown> = {}) =>
  goalRepo.create({
    name,
    kind: 'yesno',
    target: 1,
    period: 'day',
    weeklyTimes: 3,
    order,
    ...extra,
  });

describe('habits on the card „Heute“', () => {
  it('lists every goal of the day as a chip, open ones first; archived and unscheduled ones never', async () => {
    const water = await goal('Wasser trinken', 0, { kind: 'count', target: 8 });
    const read = await goal('Lesen', 1);
    await goal('Alt', 2, { archived: true });
    await goal('Nur dienstags', 3, { weekdays: [2] });
    await source.onTodayTap!(read.id, MON);
    const rows = await source.todayRows!(MON);
    expect(rows.map((r) => [r.title, r.tap, r.done === true])).toEqual([
      ['Wasser trinken', 'plus', false],
      ['Lesen', 'mark', true],
    ]);
    expect(rows.every((r) => r.group === 'habits')).toBe(true);
    // the plan switch does not matter: the card shows the day's goals
    expect(water.planner).toBeUndefined();
  });

  it('„+1“ counts one up, a reached goal writes nothing more, and one undo takes a tap back', async () => {
    const water = await goal('Wasser trinken', 0, { kind: 'count', target: 2 });
    await undoable('+1', () => source.onTodayTap!(water.id, MON));
    expect((await entryRepo.get(entryId(water.id, MON)))?.count).toBe(1);
    await source.onTodayTap!(water.id, MON);
    await source.onTodayTap!(water.id, MON);
    expect((await entryRepo.get(entryId(water.id, MON)))?.count).toBe(2);
    expect((await source.todayRows!(MON))[0]?.done).toBe(true);
    const yes = await goal('Lesen', 1);
    await undoable('mark', () => source.onTodayTap!(yes.id, MON));
    expect((await entryRepo.get(entryId(yes.id, MON)))?.count).toBe(1);
    await undoLast();
    const back = await entryRepo.get(entryId(yes.id, MON));
    expect(back && !back.deletedAt ? (back.count ?? 0) : 0).toBe(0);
  });
});

// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { setNow } from '@/core/time/now';
import { undoable, undoLast } from '@/core/undo';
import source from '../plannable';
import { routineRepo } from '../repo';

// QA round 7 H3: routines fill the card „Heute“'s group „Heute dran“ through `plannable`. Invented data.
const TODAY = '2026-09-29';
const weekly = { freq: 'weekly' as const, interval: 1 };

beforeEach(async () => {
  setNow(() => new Date(`${TODAY}T10:00:00`).getTime());
  await db.table('routines_routine').clear();
});

const add = (name: string, dueDate: string, extra: Record<string, unknown> = {}) =>
  routineRepo.create({
    name,
    repeat: weekly,
    startDate: dueDate,
    dueDate,
    people: [],
    turn: 0,
    ...extra,
  });

describe('routines on the card „Heute“', () => {
  it('lists every routine due today (also one not shown in the plan), none of later days', async () => {
    await add('Bad putzen', '2026-09-20', { people: ['Mia', 'Ben'] });
    await add('Blumen gießen', TODAY, { planner: false });
    await add('Fenster putzen', '2026-10-02');
    const rows = await source.todayRows!(TODAY);
    expect(rows.map((r) => r.title).sort()).toEqual(['Bad putzen · Mia', 'Blumen gießen']);
    expect(rows.every((r) => r.group === 'due' && r.tap === 'tick')).toBe(true);
  });

  it('a tick is „Erledigt“ (next day, next name) and one undo brings the routine back', async () => {
    const { id: routineId } = await add('Bad putzen', '2026-09-22', { people: ['Mia', 'Ben'] });
    await undoable('tick', () => source.onTodayTap!(routineId, TODAY));
    expect(await routineRepo.get(routineId)).toMatchObject({ dueDate: '2026-10-06', turn: 1 });
    // a late second tap on the same row writes nothing
    await source.onTodayTap!(routineId, TODAY);
    expect(await routineRepo.get(routineId)).toMatchObject({ dueDate: '2026-10-06', turn: 1 });
    await undoLast();
    expect(await routineRepo.get(routineId)).toMatchObject({ dueDate: '2026-09-22', turn: 0 });
    expect(await source.todayRows!(TODAY)).toHaveLength(1);
  });
});

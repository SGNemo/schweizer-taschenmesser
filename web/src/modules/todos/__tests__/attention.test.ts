import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { patchFocusSettings } from '@/core/settings/focus';
import attention from '../attention';
import { taskRepo } from '../repo';

const base = { listId: 'inbox', done: false, priority: 0, order: 0 };
const TODAY = '2026-10-02';

beforeEach(async () => {
  await db.table('todos_task').clear();
  await db.table('_settings').clear();
  await taskRepo.create({ ...base, title: 'alt 1', dueDate: '2026-09-01' });
  await taskRepo.create({ ...base, title: 'alt 2', dueDate: '2026-09-10' });
  await taskRepo.create({ ...base, title: 'heute', dueDate: TODAY });
  await taskRepo.create({ ...base, title: 'Irgendwann', dueDate: '2026-09-01', someday: true });
});

describe('todos attention (QA 8 H1)', () => {
  it('one entry „für heute“: due today and overdue together, the oldest deadline named, no red', async () => {
    const items = await attention({ today: TODAY });
    expect(items.map((i) => [i.id, i.tone, i.title, i.detail])).toEqual([
      ['todos:today', 'accent', '3 ToDos für heute', 'alt 1 (seit 31 Tagen fällig) · 2 weitere'],
    ]);
    expect(JSON.stringify(items)).not.toMatch(/überfällig|warten/);
  });

  it('the same with calm mode off: still one accent entry, never the danger tone', async () => {
    await patchFocusSettings({ calmAttention: false });
    const items = await attention({ today: TODAY });
    expect(items.map((i) => [i.id, i.tone])).toEqual([['todos:today', 'accent']]);
  });

  it("carries due today: it never folds under „Kann warten“; only the head's line „Fällig“ covers it (QA 8 T2)", async () => {
    const items = await attention({ today: TODAY });
    expect(items.map((i) => [i.id, i.due, i.coveredBy])).toEqual([
      ['todos:today', 'today', ['dueLine']],
    ]);
  });

  it('QA 8 T2: names the deadlines for the line „Fällig“, oldest first, without the one „Jetzt dran“ names', async () => {
    // „Jetzt dran“ picks what is due today first (`nextTier`): it is not named a second time
    const items = await attention({ today: TODAY });
    expect(items[0]?.dueNames).toEqual([
      { title: 'alt 1', sinceDays: 31 },
      { title: 'alt 2', sinceDays: 22 },
    ]);
  });

  it('QA 8 T2: with „Jetzt dran“ off every deadline is named; a skipped suggestion is named too', async () => {
    await patchFocusSettings({ nextOne: false });
    const items = await attention({ today: TODAY });
    expect(items[0]?.dueNames?.map((n) => n.title)).toEqual(['alt 1', 'alt 2', 'heute']);
  });

  it('QA 8 T2: a ToDo only planned for today has no deadline to name', async () => {
    await db.table('todos_task').clear();
    await taskRepo.create({ ...base, title: 'geplant', plannedFor: TODAY });
    const items = await attention({ today: TODAY });
    expect(items[0]?.dueNames).toEqual([]);
  });

  it('Ü6/T3: counts „heute“ as the page does – planned for today too; a plan rest stands behind the deadlines', async () => {
    await taskRepo.create({ ...base, title: 'Plan-Rest', plannedFor: '2026-09-28' });
    await taskRepo.create({ ...base, title: 'für heute geplant', plannedFor: TODAY });
    const items = await attention({ today: TODAY });
    expect(items.map((i) => [i.title, i.detail])).toEqual([
      ['5 ToDos für heute', 'alt 1 (seit 31 Tagen fällig) · 4 weitere'],
    ]);
  });

  it('names what is due today without a mark (the entry says „heute“), and only that when nothing is overdue', async () => {
    await db.table('todos_task').clear();
    await taskRepo.create({ ...base, title: 'Bewerbung', dueDate: TODAY });
    await taskRepo.create({ ...base, title: 'Wohnung putzen', plannedFor: '2026-09-28' });
    const items = await attention({ today: TODAY });
    expect(items.map((i) => [i.title, i.detail])).toEqual([
      ['2 ToDos für heute', 'Bewerbung · 1 weiteres'],
    ]);
  });

  it('nothing for today: no entry', async () => {
    await db.table('todos_task').clear();
    await taskRepo.create({ ...base, title: 'später', dueDate: '2026-10-09' });
    expect(await attention({ today: TODAY })).toEqual([]);
  });
});

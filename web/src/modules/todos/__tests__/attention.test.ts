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
      ['todos:today', 'accent', '3 ToDos für heute', 'alt 1 (war am 1. Sep. fällig) · 2 weitere'],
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

  it('QA 8 T2: names the deadlines for the line „Fällig“, oldest first, the pick of „Jetzt dran“ marked', async () => {
    // „Jetzt dran“ picks what is due today first (`nextTier`)
    const items = await attention({ today: TODAY });
    expect(items[0]?.dueNames?.map(({ title, dueDate, next }) => [title, dueDate, next])).toEqual([
      ['alt 1', '2026-09-01', undefined],
      ['alt 2', '2026-09-10', undefined],
      ['heute', undefined, true],
    ]);
  });

  it('QA 8 T2: with „Jetzt dran“ off nothing is marked; a skipped suggestion is not the pick', async () => {
    await patchFocusSettings({ nextOne: false });
    expect((await attention({ today: TODAY }))[0]?.dueNames?.some((n) => n.next)).toBe(false);
    await patchFocusSettings({ nextOne: true });
    const heute = (await taskRepo.active().toArray()).find((x) => x.title === 'heute')!;
    const { skipSuggestion } = await import('@/core/focus/state');
    await skipSuggestion(heute.id, TODAY);
    const named = (await attention({ today: TODAY }))[0]?.dueNames ?? [];
    expect(named.find((n) => n.next)?.title).toBe('alt 1');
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
      ['5 ToDos für heute', 'alt 1 (war am 1. Sep. fällig) · 4 weitere'],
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

// @vitest-environment jsdom
/**
 * Living scenes, package 3: a tick in the planner („Erledigt“, „schon erledigt“ for several, „Fertig“ of „Los“) is the
 * person's own act – `markAct('planner')` before the write, so the way's new cairn may settle; a reopen is none. The
 * done list carries the ToDo's finishing time and estimate (numbers only) for the cairn.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { createCollectionRepo } from '@/core/db/repo';
import { collectPlanDone, type PlannableEntry } from '@/core/modules/contributions';
import { getManifest } from '@/core/modules/registry';
import { setNow } from '@/core/time/now';
import { resetUndoJournal } from '@/core/undo';
import { actedRecently, resetActs } from '@/ui/scene/act';
import { doneMany, markDone, reopenDone } from '../actions';

const NOW = new Date(2026, 10, 9, 10, 0).getTime();
const todos = getManifest('todos')!;
const taskRepo = createCollectionRepo(todos, 'task');
const entry = (id: string, title: string): PlannableEntry =>
  ({ moduleId: 'todos', id, title, kind: 'task', to: '/todos', durationMin: 15 }) as PlannableEntry;
const make = async (title: string) =>
  (
    await taskRepo.create({
      listId: 'inbox',
      title,
      done: false,
      priority: 0,
      order: 0,
      estimateMin: 45,
    })
  ).id;

beforeEach(async () => {
  setNow(() => NOW);
  for (const t of db.tables) await t.clear();
  resetUndoJournal();
  resetActs();
});
afterEach(() => {
  setNow();
  resetActs();
});

describe('the act and the data of the way', () => {
  it('„Erledigt“ marks the act; the done list carries when and how long, and no reopen marks it', async () => {
    const id = await make('Steuer sortieren');
    expect(actedRecently(['planner'])).toBe(false);
    expect(await markDone(entry(id, 'Steuer sortieren'), {})).toBe(true);
    expect(actedRecently(['planner'])).toBe(true);
    const [d] = await collectPlanDone('2026-11-09', [todos]);
    expect(d).toMatchObject({ itemKey: `todos:${id}`, doneAt: NOW, minutes: 45 });
    resetActs();
    expect(await reopenDone(d!, {})).toBe(true);
    expect(actedRecently(['planner'])).toBe(false);
  });
  it('„schon erledigt“ for several marks the act once', async () => {
    const a = await make('Eins');
    const b = await make('Zwei');
    expect(await doneMany([entry(a, 'Eins'), entry(b, 'Zwei')], {})).toBe(true);
    expect(actedRecently(['planner'])).toBe(true);
  });
});

/**
 * A ToDo's checklist as steps in the planner (planner hub 2, package 5a): in order, ticked ones in place; a tick from the
 * plan writes that line only, read fresh – another line changed meanwhile keeps its change.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { undoable, undoLast } from '@/core/undo';
import source from '../plannable';
import { STEPS_MAX } from '@/core/modules/types';
import { taskRepo } from '../repo';

beforeEach(async () => {
  await db.table('todos_task').clear();
});

describe("a ToDo's steps", () => {
  it('hands over its checklist; a tick from the plan writes one line, read fresh', async () => {
    const task = await taskRepo.create({
      listId: 'inbox',
      title: 'Haushalt',
      done: false,
      priority: 0,
      order: 0,
      checklist: [
        { id: 'c1', text: 'Wäsche anstellen', done: false },
        { id: 'c2', text: 'Bad wischen', done: true },
      ],
    } as never);
    const [row] = await source.list({ today: '2026-11-30', until: '2026-12-13' });
    expect(row?.steps).toEqual([
      { id: 'c1', title: 'Wäsche anstellen', done: false },
      { id: 'c2', title: 'Bad wischen', done: true },
    ]);
    // Another device unticked c2 meanwhile: ticking c1 keeps that.
    await taskRepo.update(task.id, {
      checklist: [
        { id: 'c1', text: 'Wäsche anstellen', done: false },
        { id: 'c2', text: 'Bad wischen', done: false },
      ],
    });
    await source.onStepDone!(task.id, 'c1', true);
    expect((await taskRepo.get(task.id))?.checklist?.map((c) => c.done)).toEqual([true, false]);
  });

  it('a ToDo without a checklist has no steps', async () => {
    await taskRepo.create({
      listId: 'inbox',
      title: 'Anrufen',
      done: false,
      priority: 0,
      order: 0,
    } as never);
    const [row] = await source.list({ today: '2026-11-30', until: '2026-12-13' });
    expect(row).not.toHaveProperty('steps');
  });

  it("a line's undo takes back only that line (another one ticked since stays)", async () => {
    const task = await taskRepo.create({
      listId: 'inbox',
      title: 'Haushalt',
      done: false,
      priority: 0,
      order: 0,
      checklist: [
        { id: 'c1', text: 'Wäsche anstellen', done: false },
        { id: 'c2', text: 'Bad wischen', done: false },
      ],
    } as never);
    await undoable('step', () => source.onStepDone!(task.id, 'c1', true));
    await source.onStepDone!(task.id, 'c2', true);
    await undoLast();
    expect((await taskRepo.get(task.id))?.checklist?.map((c) => c.done)).toEqual([false, true]);
  });

  describe('onStepAdd (QA 7 W4)', () => {
    const make = (extra: Record<string, unknown> = {}) =>
      taskRepo.create({
        listId: 'inbox',
        title: 'Steuer',
        done: false,
        priority: 0,
        order: 0,
        ...extra,
      } as never);

    it('appends an open line at the end of the checklist, read fresh; a ToDo without one gets its first', async () => {
      const plain = await make();
      expect(await source.onStepAdd!(plain.id, '  Belege sammeln ')).toBe(true);
      expect((await taskRepo.get(plain.id))?.checklist).toEqual([
        { id: expect.any(String), text: 'Belege sammeln', done: false },
      ]);
      const [row] = await source.list({ today: '2026-11-30', until: '2026-12-13' });
      expect(row?.steps?.map((x) => x.title)).toEqual(['Belege sammeln']);

      const listed = await make({ checklist: [{ id: 'c1', text: 'Formular', done: false }] });
      // Another device ticked c1 meanwhile: the new line keeps that.
      await taskRepo.update(listed.id, { checklist: [{ id: 'c1', text: 'Formular', done: true }] });
      await source.onStepAdd!(listed.id, 'Abschicken');
      expect((await taskRepo.get(listed.id))?.checklist?.map((c) => [c.text, c.done])).toEqual([
        ['Formular', true],
        ['Abschicken', false],
      ]);
    });

    it('writes nothing for an empty title, a done or gone ToDo, or a list at STEPS_MAX', async () => {
      const task = await make();
      expect(await source.onStepAdd!(task.id, '   ')).toBe(false);
      expect(await source.onStepAdd!('gibt-es-nicht', 'Schritt')).toBe(false);
      const done = await make({ done: true });
      expect(await source.onStepAdd!(done.id, 'Schritt')).toBe(false);
      const full = await make({
        checklist: Array.from({ length: STEPS_MAX }, (_, i) => ({
          id: `c${i}`,
          text: `Schritt ${i}`,
          done: false,
        })),
      });
      expect(await source.onStepAdd!(full.id, 'Noch einer')).toBe(false);
      expect((await taskRepo.get(full.id))?.checklist).toHaveLength(STEPS_MAX);
      expect((await taskRepo.get(task.id))?.checklist).toBeUndefined();
    });

    it('its undo takes out only the new line (a line ticked since stays ticked)', async () => {
      const task = await make({ checklist: [{ id: 'c1', text: 'Formular', done: false }] });
      await undoable('step', () => source.onStepAdd!(task.id, 'Abschicken'));
      await source.onStepDone!(task.id, 'c1', true);
      await undoLast();
      expect((await taskRepo.get(task.id))?.checklist).toEqual([
        { id: 'c1', text: 'Formular', done: true },
      ]);
    });
  });
});

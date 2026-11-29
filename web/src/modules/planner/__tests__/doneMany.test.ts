// @vitest-environment jsdom
/**
 * Planner day room 3: „schon erledigt“ for several (`doneMany`) – one undoable action in the given order, all or
 * nothing, no planner table written, the toast counts what was ticked (COPY P18).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { createCollectionRepo } from '@/core/db/repo';
import type { PlannableEntry } from '@/core/modules/contributions';
import { getManifest } from '@/core/modules/registry';
import { setNow } from '@/core/time/now';
import { resetUndoJournal, undoDepth, undoLast } from '@/core/undo';
import { useUiStore } from '@/stores/ui';
import { doneMany } from '../actions';
import { LAST_RUN_KEY } from '../run';
import { written } from './metaSpy';

const todos = getManifest('todos')!;
const taskRepo = createCollectionRepo(todos, 'task');
const toasts = () => useUiStore.getState().toasts.map((x) => x.message);
const entry = (id: string, title: string): PlannableEntry =>
  ({ moduleId: 'todos', id, title, kind: 'task', to: '/todos', durationMin: 15 }) as PlannableEntry;

let entries: PlannableEntry[] = [];
beforeEach(async () => {
  setNow(() => new Date(2026, 10, 9, 10, 0).getTime());
  for (const t of db.tables) await t.clear();
  resetUndoJournal();
  useUiStore.setState({ toasts: [] });
  entries = [];
  for (let i = 0; i < 7; i++) {
    const task = await taskRepo.create({
      listId: 'inbox',
      title: `Ding ${i + 1}`,
      done: false,
      priority: 0,
      order: i,
    });
    entries.push(entry(task.id, `Ding ${i + 1}`));
  }
});
afterEach(() => {
  vi.restoreAllMocks();
  setNow();
});

const doneIds = async () =>
  (await taskRepo.active().toArray()).filter((x) => x.done).map((x) => x.title);

describe('doneMany', () => {
  it('ticks every one in one action: one journal entry, no planner table, toast P18; one undo takes all back', async () => {
    const w = await written(async () => expect(await doneMany(entries, {})).toBe(true));
    expect(await doneIds()).toHaveLength(7);
    expect(undoDepth()).toBe(1);
    expect(w.tables.filter((x) => x.startsWith('planner_') && x !== 'planner_run')).toEqual([]);
    expect(w.meta.filter((k) => k !== LAST_RUN_KEY)).toEqual([]);
    expect(toasts().at(-1)).toBe('7 erledigt.');
    await undoLast();
    expect(await doneIds()).toEqual([]);
  });

  it('all or nothing: the third of seven throws → every table as before, no journal entry, a calm toast', async () => {
    const src = (await todos.contributions!.plannable!()).default;
    const real = src.onDone!.bind(src);
    let n = 0;
    vi.spyOn(src, 'onDone').mockImplementation(async (id: string) => {
      n += 1;
      if (n === 3) throw new Error('source failed');
      return real(id);
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const before = await taskRepo.active().toArray();
    expect(await doneMany(entries, {})).toBe(false);
    expect(n).toBe(3);
    expect(await doneIds()).toEqual([]);
    expect((await taskRepo.active().toArray()).map((x) => x.done)).toEqual(
      before.map((x) => x.done),
    );
    expect(undoDepth()).toBe(0);
    expect(toasts().at(-1)).toBe('Das hat nicht geklappt. Nichts wurde abgehakt.');
  });

  it('a source without `onDone` is skipped; nothing tickable → nothing happens', async () => {
    expect(await doneMany([{ ...entries[0]!, moduleId: 'subscriptions' }], {})).toBe(false);
    expect(undoDepth()).toBe(0);
    expect(await doneMany([entries[0]!, { ...entries[1]!, moduleId: 'subscriptions' }], {})).toBe(
      true,
    );
    expect(await doneIds()).toEqual(['Ding 1']);
    // A batch of one speaks as a single tick.
    expect(toasts().at(-1)).toBe('Erledigt');
  });
});

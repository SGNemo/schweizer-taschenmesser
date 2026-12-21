/**
 * The planner's chat context honours the chat's visible modules (`ChatContextSource.build` `visible`): with
 * `visible: ['planner']` the board (calendar blocks) and „Nächste Wochen“ (ToDos) collect nothing from other
 * modules; without it, as before.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { createCollectionRepo } from '@/core/db/repo';
import { enableModule } from '@/core/modules/activation';
import { getManifest } from '@/core/modules/registry';
import { setNow } from '@/core/time/now';
import source from '../chatContext';
import planner from '../manifest';
import { setManifestsForTests } from '../services';

const DAY = '2026-11-10';
const todos = getManifest('todos')!;
const calendar = getManifest('calendar')!;
const TASK = 'Steuerunterlagen Quellenfirma sortieren';
const EVENT = 'Termin Doktor Quellenberg';

beforeEach(async () => {
  setNow(() => new Date(2026, 10, 10, 9, 0).getTime());
  for (const t of [
    'planner_day',
    'planner_item',
    'planner_assignment',
    'todos_task',
    'todos_list',
    'calendar_event',
    '_settings',
    '_meta',
    '_modules',
  ])
    await db.table(t).clear();
  setManifestsForTests(async () => [todos, calendar]);
  await enableModule(todos);
  await enableModule(calendar);
  await enableModule(planner);
  await createCollectionRepo(todos, 'list').create({ name: 'Eingang', order: 0 }, { id: 'inbox' });
  await createCollectionRepo(todos, 'task').create({
    listId: 'inbox',
    title: TASK,
    priority: 2,
    done: false,
    // „Irgendwann“: the planner's „Nächste Wochen“ (`laterThings`), no run needed.
    someday: true,
  });
  await createCollectionRepo(calendar, 'event').create({
    title: EVENT,
    startDate: DAY,
    startTime: '10:00',
    endTime: '11:00',
    allDay: false,
  });
});

afterEach(() => {
  setNow();
  setManifestsForTests(undefined);
});

const build = (visible?: readonly string[]) =>
  source.build({
    today: DAY,
    options: ['blockers'],
    budget: 8000,
    ...(visible ? { visible } : {}),
  });

describe('planner chat context and the visible set', () => {
  it('without `visible` the board collects from ToDos and the calendar (unchanged)', async () => {
    const text = (await build())?.text ?? '';
    expect(text).toContain(TASK);
    expect(text).toContain(EVENT);
  });

  it("with visible: ['planner'] no ToDo or calendar title appears", async () => {
    const text = (await build(['planner']))?.text ?? '';
    expect(text).not.toContain(TASK);
    expect(text).not.toContain(EVENT);
  });

  it('a visible source still comes in, a hidden one does not', async () => {
    const text = (await build(['planner', 'todos']))?.text ?? '';
    expect(text).toContain(TASK);
    expect(text).not.toContain(EVENT);
  });
});

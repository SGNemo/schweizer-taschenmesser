// @vitest-environment jsdom
/**
 * Planner day room 2a: routines in the plan's routines group – every turn is `recurring`, a turn done today is listed
 * done for the group's count, the two switch steps, new daily starters shown, and „Im Plan · Di“ without a row.
 */
import 'fake-indexeddb/auto';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { setNow } from '@/core/time/now';
import source from '../plannable';
import { routineRepo } from '../repo';
import RoutinesPage from '../routes/RoutinesPage';
import { ROUTINE_STARTS } from '../starts';

const TODAY = '2026-11-16'; // Monday
const daily = { freq: 'daily' as const, interval: 1 };
const weekly = { freq: 'weekly' as const, interval: 1 };

beforeEach(async () => {
  setNow(() => new Date(2026, 10, 16, 10, 0).getTime());
  for (const t of ['routines_routine', 'planner_assignment', 'planner_item', '_modules'])
    await db.table(t).clear();
  await db.table('_modules').put({
    id: 'planner',
    enabled: true,
    dataPolicy: null,
    createdAt: 1,
    updatedAt: 1,
    deviceId: 't',
    deletedAt: null,
    _f: {},
  });
});
afterEach(() => setNow());

const add = (name: string, extra: Record<string, unknown> = {}) =>
  routineRepo.create({
    name,
    repeat: daily,
    startDate: TODAY,
    dueDate: TODAY,
    people: [],
    turn: 0,
    ...extra,
  });

describe('routines in the plan’s routines group', () => {
  it('every turn is recurring; a turn done today is listed done on today, only for the count', async () => {
    await add('Lüften');
    await add('Zähne putzen', { dueDate: '2026-11-17', lastDoneOn: TODAY });
    const items = await source.list({ today: TODAY, until: '2026-11-22' });
    expect(items.every((i) => i.recurring === true)).toBe(true);
    const done = items.filter((i) => i.done);
    expect(done.map((i) => [i.title, i.day])).toEqual([['Zähne putzen', TODAY]]);
    expect(
      items
        .filter((i) => !i.done)
        .map((i) => i.title)
        .sort(),
    ).toEqual(['Lüften', 'Zähne putzen']);
  });

  it('no done entry when the open turn is today’s own (its due date put back to today after a tick)', async () => {
    await add('Lüften', { lastDoneOn: TODAY });
    const items = await source.list({ today: TODAY, until: TODAY });
    expect(items.map((i) => [i.id.endsWith(`:${TODAY}`), !!i.done])).toEqual([[true, false]]);
  });

  it('planSwitches lists every routine with its switch; onShowInPlan writes it and reads back', async () => {
    const a = await add('Lüften');
    await add('Bad putzen', { repeat: weekly, planner: false });
    expect(await source.planSwitches!()).toEqual([
      { entityId: expect.any(String), title: 'Bad putzen', shown: false, daily: false },
      { entityId: a.id, title: 'Lüften', shown: true, daily: true },
    ]);
    await source.onShowInPlan!(a.id, false);
    expect((await routineRepo.get(a.id))?.planner).toBe(false);
    expect((await source.list({ today: TODAY, until: TODAY })).map((i) => i.title)).toEqual([]);
    await source.onShowInPlan!(a.id, true);
    expect((await source.planSwitches!()).find((x) => x.entityId === a.id)?.shown).toBe(true);
  });

  it('new daily starters are saved shown in the plan', () => {
    expect(ROUTINE_STARTS.morning.planner).toBe(true);
    expect(ROUTINE_STARTS.evening.planner).toBe(true);
  });

  it('the day mark from the routine’s own day when no row exists; switched off – no mark', async () => {
    // Both due today (the page's first view lists what is due).
    await add('Fenster putzen', { repeat: weekly });
    await add('Keller', { repeat: weekly, planner: false });
    render(
      <MemoryRouter>
        <RoutinesPage />
      </MemoryRouter>,
    );
    const mark = await screen.findByRole('link', { name: /^Im Plan/ }, { timeout: 8000 });
    expect(mark.getAttribute('href')).toContain(`day=${TODAY}`);
    expect(mark.getAttribute('href')).toContain(encodeURIComponent(`:${TODAY}`));
    expect(screen.getAllByRole('link', { name: /^Im Plan/ })).toHaveLength(1);
  }, 15_000);
});

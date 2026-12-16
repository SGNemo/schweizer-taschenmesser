// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { bus } from '@/core/events';
import { goalRepo } from '../repo';
import start, { addRequested } from '../services';

// Wochenziele (package C): „McFit 3× pro Woche“ pasted into the planner. Invented names.
beforeEach(async () => {
  await db.table('habits_goal').clear();
  bus.clear();
});

describe('a weekly goal asked for by name', () => {
  it('adds a yes/no goal a week, shown in the plan, at the end; asking twice never makes two', async () => {
    await goalRepo.create({
      name: 'Lesen',
      kind: 'yesno',
      target: 1,
      period: 'day',
      weeklyTimes: 3,
      order: 4,
    });
    const id = await addRequested({ name: ' McFit ', weeklyTimes: 3 });
    const g = await goalRepo.get(id!);
    expect(g).toMatchObject({
      name: 'McFit',
      kind: 'yesno',
      period: 'week',
      weeklyTimes: 3,
      planner: true,
      order: 5,
    });
    expect(await addRequested({ name: 'mcfit', weeklyTimes: 3 })).toBe(id);
    expect(await goalRepo.active().count()).toBe(2);
  });

  it('an existing goal of that name takes the count and is shown in the plan; a daily one stays daily', async () => {
    const week = await goalRepo.create({
      name: 'Mama anrufen',
      kind: 'yesno',
      target: 1,
      period: 'week',
      weeklyTimes: 2,
      order: 0,
    });
    const day = await goalRepo.create({
      name: 'Lesen',
      kind: 'yesno',
      target: 1,
      period: 'day',
      weeklyTimes: 3,
      order: 1,
    });
    await addRequested({ name: 'Mama anrufen', weeklyTimes: 1 });
    await addRequested({ name: 'Lesen', weeklyTimes: 4 });
    expect(await goalRepo.get(week.id)).toMatchObject({ weeklyTimes: 1, planner: true });
    expect(await goalRepo.get(day.id)).toMatchObject({
      period: 'day',
      weeklyTimes: 3,
      planner: true,
    });
  });

  it('refuses an empty name or a count outside 1–7; the event reaches the handler while it runs', async () => {
    expect(await addRequested({ name: ' ', weeklyTimes: 2 })).toBeUndefined();
    expect(await addRequested({ name: 'Laufen', weeklyTimes: 9 })).toBeUndefined();
    const stop = start();
    await bus.emit('habit.requested', { name: 'Laufen', weeklyTimes: 2 });
    stop();
    await bus.emit('habit.requested', { name: 'Schwimmen', weeklyTimes: 1 });
    expect((await goalRepo.active().toArray()).map((g) => g.name)).toEqual(['Laufen']);
  });
});

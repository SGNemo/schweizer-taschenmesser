import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { setSettings } from '@/core/settings/settings';
import { toEpoch } from '@/core/time/dates';
import { reminderTimes } from '../notifications';
import source from '../notifications';
import { entryRepo, goalRepo, setEntry } from '../repo';

const DAY = '2026-11-03'; // a Tuesday
const range = { from: toEpoch(DAY, '00:00'), to: toEpoch(DAY, '23:59') };

beforeEach(async () => {
  await db.table('habits_goal').clear();
  await db.table('habits_entry').clear();
  await db.table('_settings').clear();
});

const water = () =>
  goalRepo.create({
    name: 'Wasser trinken',
    kind: 'count',
    target: 8,
    unit: 'Gläser',
    period: 'day',
    weeklyTimes: 3,
    order: 0,
    reminder: { kind: 'window', from: '09:00', to: '19:00', everyMin: 120 },
  });

describe('habit reminders', () => {
  it('expands a window into clock times, both ends included', () => {
    expect(reminderTimes({ kind: 'window', from: '09:00', to: '19:00', everyMin: 120 })).toEqual([
      '09:00',
      '11:00',
      '13:00',
      '15:00',
      '17:00',
      '19:00',
    ]);
    expect(reminderTimes({ kind: 'time', time: '08:00' })).toEqual(['08:00']);
  });

  it('a window past midnight asks into the night (backlog 18)', async () => {
    expect(reminderTimes({ kind: 'window', from: '22:00', to: '01:00', everyMin: 60 })).toEqual([
      '22:00',
      '23:00',
      '00:00',
      '01:00',
    ]);
    const g = await goalRepo.create({
      name: 'Abendrunde',
      kind: 'yesno',
      target: 1,
      period: 'day',
      weeklyTimes: 3,
      order: 0,
      reminder: { kind: 'window', from: '22:00', to: '01:00', everyMin: 60 },
    });
    const night = { from: toEpoch(DAY, '00:00'), to: toEpoch('2026-11-04', '23:59') };
    const out = await source(night);
    // The night of the 3rd: 22:00 and 23:00 on the 3rd, 00:00 and 01:00 on the 4th, all for the 3rd's habit day.
    const mine = out.filter((n) => n.key.includes(`${g.id}:${DAY}`));
    expect(mine.map((n) => n.at)).toEqual([
      toEpoch(DAY, '22:00'),
      toEpoch(DAY, '23:00'),
      toEpoch('2026-11-04', '00:00'),
      toEpoch('2026-11-04', '01:00'),
    ]);
    // The night of the 2nd reaches into the range: its times after midnight are not lost.
    expect(out.some((n) => n.key === `habit:${g.id}:2026-11-02T01:00`)).toBe(true);
  });

  it('a weekly goal counts its week from the first weekday of the settings (backlog 18)', async () => {
    const g = await goalRepo.create({
      name: 'Dehnen',
      kind: 'yesno',
      target: 1,
      period: 'week',
      weeklyTimes: 2,
      order: 0,
      reminder: { kind: 'time', time: '18:00' },
    });
    // Sunday 8 Nov: two ticks on Mon 2 / Tue 3 meet the Monday week, not the week that starts on Sunday.
    await setEntry(g.id, '2026-11-02', { count: 1 });
    await setEntry(g.id, '2026-11-03', { count: 1 });
    const sun = { from: toEpoch('2026-11-08', '00:00'), to: toEpoch('2026-11-08', '23:59') };
    expect(await source(sun)).toEqual([]);
    await setSettings('core', { displayName: '', weekStart: 'sun' });
    expect((await source(sun)).map((n) => n.key)).toEqual([`habit:${g.id}:2026-11-08T18:00`]);
  });

  it('asks every two hours inside the window and says how far the day is', async () => {
    const g = await water();
    await setEntry(g.id, DAY, { count: 3 });
    const out = await source(range);
    expect(out).toHaveLength(6);
    expect(out[0]).toMatchObject({
      key: `habit:${g.id}:${DAY}T09:00`,
      title: 'Wasser trinken',
      body: '3 von 8 Gläser',
      url: '/habits',
    });
  });

  it('stops by itself once the day is done, and on a rest day', async () => {
    const g = await water();
    await setEntry(g.id, DAY, { count: 8 });
    expect(await source(range)).toEqual([]);
    await entryRepo.remove(`${g.id}:${DAY}`);
    await setEntry(g.id, DAY, { count: 0, skipped: true });
    expect(await source(range)).toEqual([]);
  });

  it('skips days the goal is not planned and ended or archived goals', async () => {
    const walk = await goalRepo.create({
      name: 'Spazieren',
      kind: 'yesno',
      target: 1,
      period: 'day',
      weekdays: [1], // Monday only
      weeklyTimes: 3,
      order: 1,
      reminder: { kind: 'time', time: '18:00' },
    });
    expect(await source(range)).toEqual([]);
    await goalRepo.update(walk.id, { weekdays: [2] });
    expect((await source(range)).map((n) => n.key)).toEqual([`habit:${walk.id}:${DAY}T18:00`]);
    await goalRepo.update(walk.id, { archived: true });
    expect(await source(range)).toEqual([]);
  });

  it('is silent when the setting is off', async () => {
    await water();
    await setSettings('module.habits', { remindersEnabled: false });
    expect(await source(range)).toEqual([]);
  });
});

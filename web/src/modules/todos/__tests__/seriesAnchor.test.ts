import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import manifest from '../manifest';
import { migrations } from '../migrations';
import { taskSchema } from '../schema';
import { anchorPin, editorAnchor, nextDueDate, nextInstanceId } from '../logic';
import { postponePatch } from '../postpone';
import { setDone, taskRepo } from '../repo';

beforeEach(async () => {
  await db.table('todos_task').clear();
});

const weekly = { freq: 'weekly', interval: 1 } as const;
const monthly = { freq: 'monthly', interval: 1 } as const;
const base = { listId: 'inbox', done: false, priority: 0, order: 0 };

describe('series day (seriesAnchor)', () => {
  it('verschieben + abhaken: an instance moved back onto the previous date still continues the series', async () => {
    const t = await taskRepo.create({
      ...base,
      title: 'Müll',
      dueDate: '2026-10-05',
      recurrence: weekly,
    });
    await setDone(t, true);
    const second = (await taskRepo.get(`${t.id}:2026-10-12`))!;
    // moved back onto the day of the first one, then ticked off
    await taskRepo.update(second.id, { dueDate: '2026-10-05' });
    await setDone((await taskRepo.get(second.id))!, true);
    const third = await taskRepo.get(`${t.id}:2026-10-19`);
    expect(third).toMatchObject({ done: false, dueDate: '2026-10-19' });
    // and the chain goes on from there
    await setDone(third!, true);
    expect((await taskRepo.get(`${t.id}:2026-10-26`))?.done).toBe(false);
  });

  it('a moved instance never gets its own id as the next one (no silent end)', () => {
    const moved = { id: 'abc:2026-10-12', dueDate: '2026-10-05', recurrence: weekly };
    expect(nextInstanceId(moved)).toBe('abc:2026-10-19');
    // even with a pinned anchor behind the id's day
    expect(nextInstanceId({ ...moved, seriesAnchor: '2026-10-05' })).toBe('abc:2026-10-19');
  });

  it('a series day set before the id’s day never reaches an existing id (ids only grow)', async () => {
    const daily = { freq: 'daily', interval: 1 } as const;
    const t = await taskRepo.create({
      ...base,
      title: 'Gießen',
      dueDate: '2026-12-14',
      recurrence: daily,
    });
    await setDone(t, true);
    // the editor moves `:12-15` three days back and so sets the series day there
    const moved = (await taskRepo.get(`${t.id}:2026-12-15`))!;
    await taskRepo.update(moved.id, { dueDate: '2026-12-12', seriesAnchor: '2026-12-12' });
    await setDone((await taskRepo.get(moved.id))!, true);
    const next = await taskRepo.get(`${t.id}:2026-12-16`);
    expect(next).toMatchObject({ done: false, dueDate: '2026-12-16' });
    await setDone(next!, true);
    expect((await taskRepo.get(`${t.id}:2026-12-17`))?.done).toBe(false);
  });

  it('the editor sets the series day only when its date or rule was changed, never on a done task', () => {
    const opened = { done: false, dueDate: '2027-02-01', recurrence: monthly };
    // quick-moved rent, only the title edited: the series stays on the 31st
    expect(editorAnchor(opened, '2027-02-01', opened.recurrence)).toEqual({});
    expect(editorAnchor(opened, '2027-02-03', opened.recurrence)).toEqual({
      seriesAnchor: '2027-02-03',
    });
    expect(editorAnchor(opened, '2027-02-01', { ...monthly, interval: 2 })).toEqual({
      seriesAnchor: '2027-02-01',
    });
    expect(editorAnchor({ ...opened, done: true }, '2027-02-03', opened.recurrence)).toEqual({});
    // only how it ends: the days stay
    expect(editorAnchor(opened, '2027-02-01', { ...monthly, until: '2027-12-31' })).toEqual({});
    expect(
      editorAnchor({ ...opened, seriesAnchor: '2027-01-31' }, '2027-02-01', undefined),
    ).toEqual({
      seriesAnchor: undefined,
    });
  });

  it('a quick move does not use up „ends after n times“', () => {
    const daily2 = { freq: 'daily', interval: 1, count: 2 } as const;
    expect(nextDueDate({ id: 'abc:2026-12-10', dueDate: '2026-12-11', recurrence: daily2 })).toBe(
      '2026-12-12',
    );
    expect(
      nextDueDate({
        id: 'abc:2026-12-10',
        dueDate: '2026-12-11',
        recurrence: { ...daily2, count: 1 },
      }),
    ).toBeUndefined();
  });

  it('clearing the date pins nothing', () => {
    expect(anchorPin({ id: 'abc', dueDate: '2026-10-05', recurrence: weekly }, undefined)).toEqual(
      {},
    );
    expect(
      anchorPin({ id: 'abc', dueDate: '2026-10-07', seriesAnchor: '2026-10-05' }, undefined),
    ).toEqual({ seriesAnchor: undefined });
  });

  it('a date moved past the next day skips the days it already covers', () => {
    expect(nextDueDate({ id: 'abc:2026-10-12', dueDate: '2026-10-20', recurrence: weekly })).toBe(
      '2026-10-26',
    );
  });

  it('31. bleibt 31.: moving one month’s date does not move the series', async () => {
    const t = await taskRepo.create({
      ...base,
      title: 'Miete',
      dueDate: '2027-01-31',
      recurrence: monthly,
    });
    await setDone(t, true);
    const feb = (await taskRepo.get(`${t.id}:2027-02-28`))!;
    expect(feb.recurrence?.byMonthDay).toBe(31);
    await taskRepo.update(feb.id, { dueDate: '2027-02-15' });
    await setDone((await taskRepo.get(feb.id))!, true);
    expect((await taskRepo.get(`${t.id}:2027-03-31`))?.dueDate).toBe('2027-03-31');
  });

  it('moving the first task pins its series day, so the series stays', async () => {
    const t = await taskRepo.create({
      ...base,
      title: 'Miete',
      dueDate: '2027-01-31',
      recurrence: monthly,
    });
    await taskRepo.update(t.id, { dueDate: '2027-01-20', ...anchorPin(t, '2027-01-20') });
    const moved = (await taskRepo.get(t.id))!;
    expect(moved.seriesAnchor).toBe('2027-01-31');
    await setDone(moved, true);
    expect((await taskRepo.get(`${t.id}:2027-02-28`))?.recurrence?.byMonthDay).toBe(31);
  });

  it('„Später“ on a repeating task pins the series day; an instance needs no pin', () => {
    const first = { id: 'abc', dueDate: '2026-10-05', recurrence: weekly };
    expect(postponePatch(first, '2026-10-05')).toMatchObject({
      dueDate: '2026-10-06',
      seriesAnchor: '2026-10-05',
    });
    expect(anchorPin({ ...first, id: 'abc:2026-10-12' }, '2026-10-13')).toEqual({});
    expect(anchorPin({ id: 'x', dueDate: '2026-10-05' }, '2026-10-06')).toEqual({});
  });

  it('reopening a moved instance removes exactly the instance it created', async () => {
    const t = await taskRepo.create({
      ...base,
      title: 'Müll',
      dueDate: '2026-10-05',
      recurrence: weekly,
    });
    await taskRepo.update(t.id, { dueDate: '2026-10-07', ...anchorPin(t, '2026-10-07') });
    const moved = (await taskRepo.get(t.id))!;
    await setDone(moved, true);
    expect((await taskRepo.get(`${t.id}:2026-10-12`))?.deletedAt).toBeNull();
    await setDone((await taskRepo.get(t.id))!, false);
    expect((await taskRepo.get(`${t.id}:2026-10-12`))?.deletedAt).not.toBeNull();
  });

  it('the shape step to v7 is recorded and old records stay valid', () => {
    expect(manifest.version).toBeGreaterThanOrEqual(7);
    expect(Object.keys(migrations ?? {})).toContain('7');
    expect(taskSchema.safeParse({ ...base, title: 'x', dueDate: '2026-10-05' }).success).toBe(true);
  });
});

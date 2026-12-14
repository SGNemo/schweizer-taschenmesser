import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { moveEventDay } from '../moveRequest';
import { eventRepo } from '../repo';

beforeEach(async () => {
  await db.table('calendar_event').clear();
});

const add = (over: Record<string, unknown> = {}) =>
  eventRepo.create({
    title: 'Friseur',
    allDay: false,
    startDate: '2026-12-02',
    startTime: '15:00',
    endTime: '16:00',
    ...over,
  } as never);

describe('the planner’s „Verschieben …“ of an appointment (QA 7 P28)', () => {
  it('moves a single event; the times stay; the same request back undoes it', async () => {
    const ev = await add();
    expect(await moveEventDay(ev.id, '2026-12-02', '2026-12-03')).toBe(true);
    expect(await eventRepo.get(ev.id)).toMatchObject({
      startDate: '2026-12-03',
      startTime: '15:00',
      endTime: '16:00',
    });
    expect(await moveEventDay(ev.id, '2026-12-03', '2026-12-02')).toBe(true);
    expect((await eventRepo.get(ev.id))?.startDate).toBe('2026-12-02');
  });
  it('a multi-day event keeps its length', async () => {
    const ev = await add({ endDate: '2026-12-04' });
    await moveEventDay(ev.id, '2026-12-02', '2026-12-09');
    expect(await eventRepo.get(ev.id)).toMatchObject({
      startDate: '2026-12-09',
      endDate: '2026-12-11',
    });
  });
  it('leaves a series, an event moved meanwhile and a gone one alone', async () => {
    const series = await add({ recurrence: { freq: 'weekly', interval: 1 } });
    expect(await moveEventDay(series.id, '2026-12-02', '2026-12-03')).toBe(false);
    const moved = await add({ startDate: '2026-12-05' });
    expect(await moveEventDay(moved.id, '2026-12-02', '2026-12-03')).toBe(false);
    expect((await eventRepo.get(moved.id))?.startDate).toBe('2026-12-05');
    expect(await moveEventDay('gone', '2026-12-02', '2026-12-03')).toBe(false);
  });
});

import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { toEpoch } from '@/core/time/dates';
import { nextOccurrenceAt, reminderStatus } from '../reminders';
import { eventRepo, writeSkipped } from '../repo';

const series = (over: Record<string, unknown> = {}) =>
  eventRepo.create({
    title: 'Tabletten',
    kind: 'reminder',
    allDay: false,
    startDate: '2026-10-05',
    startTime: '08:00',
    recurrence: { freq: 'daily', interval: 1, count: 3 },
    notify: { enabled: true, minutesBefore: 0 },
    ...over,
  } as never);

beforeEach(() => db.table('calendar_event').clear());

describe('skipped days of a series', () => {
  it('the next occurrence is never a skipped day', async () => {
    const r = await series({ exdates: ['2026-10-05', '2026-10-06'] });
    expect(nextOccurrenceAt(r, toEpoch('2026-10-05', '07:00'))?.date).toBe('2026-10-07');
    const end = await series({ exdates: ['2026-10-07'] });
    expect(nextOccurrenceAt(end, toEpoch('2026-10-06', '09:00'))).toBeUndefined();
    expect(reminderStatus(end, toEpoch('2026-10-06', '09:00'))).toBe('ended');
  });

  it('a series whose last day is taken out goes; one with days left stays', async () => {
    const r = await series();
    await writeSkipped(r, ['2026-10-05', '2026-10-06']);
    expect((await eventRepo.get(r.id))?.exdates).toEqual(['2026-10-05', '2026-10-06']);
    await writeSkipped(r, ['2026-10-05', '2026-10-06', '2026-10-07']);
    expect(await eventRepo.get(r.id)).toBeUndefined();
    const open = await series({ recurrence: { freq: 'daily', interval: 1 } });
    await writeSkipped(open, ['2026-10-05']);
    expect(await eventRepo.get(open.id)).toBeDefined();
  });
});

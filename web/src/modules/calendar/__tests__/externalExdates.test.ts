import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { collectCalendarItems } from '@/core/modules/contributions';
import sink from '../external';
import manifest from '../manifest';

beforeEach(async () => {
  await db.table('calendar_external').clear();
});

describe('synced series: skipped days (EXDATE / RECURRENCE-ID, X13)', () => {
  it('stores the skipped days and leaves them out of the calendar', async () => {
    await sink.apply({
      source: 'ics',
      calendarId: 'c1',
      upsert: [
        {
          extId: 's1',
          title: 'Probe',
          allDay: false,
          startDate: '2026-10-05',
          startTime: '19:00',
          recurrence: { freq: 'weekly', interval: 1 },
          exdates: ['2026-10-12'],
          kind: 'event',
        },
      ],
      removeExtIds: [],
      replaceAll: true,
    });
    const items = await collectCalendarItems({ from: '2026-10-05', to: '2026-10-19' }, [manifest]);
    expect(items.map((i) => i.date)).toEqual(['2026-10-05', '2026-10-19']);
  });
});

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { setNow } from '@/core/time/now';
import { t } from '@/strings';
import attention from '../attention';
import { eventRepo } from '../repo';

const TODAY = '2026-10-02';
// 10:00 local on TODAY, set through the injectable clock (never Date.now).
const NOW = new Date(2026, 9, 2, 10, 0).getTime();

const timed = (title: string, startTime: string, startDate = TODAY) =>
  eventRepo.create({ title, allDay: false, startDate, startTime });

beforeEach(async () => {
  setNow(() => NOW);
  await db.table('calendar_event').clear();
  await db.table('calendar_external').clear();
  await db.table('calendar_calendar').clear();
});
afterEach(() => setNow());

describe('calendar attention', () => {
  it('has nothing to say without appointments', async () => {
    expect(await attention({ today: TODAY })).toEqual([]);
  });

  it('names the next appointment of today: accent, rank 3, due today, opens the calendar', async () => {
    await timed('Friseur', '13:00');
    const items = await attention({ today: TODAY });
    expect(items).toEqual([
      {
        id: 'calendar:next',
        tone: 'accent',
        icon: 'calendar',
        title: t.attention.eventNext('Friseur'),
        detail: t.attention.eventAt('13:00'),
        to: '/calendar',
        rank: 3,
        due: 'today',
        coveredBy: ['agenda', 'today', 'dayLines'],
      },
    ]);
  });

  it('picks the earliest appointment that has not started yet', async () => {
    await timed('Spät', '18:30');
    await timed('Früh', '11:15');
    await timed('Mittag', '12:00');
    const items = await attention({ today: TODAY });
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      title: t.attention.eventNext('Früh'),
      detail: t.attention.eventAt('11:15'),
    });
  });

  it('ignores appointments that already started or ended today', async () => {
    await timed('Vorbei', '08:00');
    await timed('Gerade vorbei', '09:59');
    expect(await attention({ today: TODAY })).toEqual([]);
    await timed('Danach', '14:00');
    expect((await attention({ today: TODAY }))[0]?.title).toBe(t.attention.eventNext('Danach'));
  });

  it('still counts an appointment that starts exactly now', async () => {
    await timed('Jetzt', '10:00');
    expect((await attention({ today: TODAY }))[0]?.title).toBe(t.attention.eventNext('Jetzt'));
  });

  it('ignores all-day events', async () => {
    await eventRepo.create({ title: 'Feiertag', allDay: true, startDate: TODAY });
    expect(await attention({ today: TODAY })).toEqual([]);
  });

  it('ignores appointments on other days', async () => {
    await timed('Gestern', '15:00', '2026-10-01');
    await timed('Morgen', '15:00', '2026-10-03');
    expect(await attention({ today: TODAY })).toEqual([]);
  });
});

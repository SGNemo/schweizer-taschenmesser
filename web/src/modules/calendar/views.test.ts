import { describe, expect, it } from 'vitest';
import {
  eventIdOf,
  expandEvent,
  groupByDate,
  isView,
  monthWeeks,
  rangeFor,
  shiftDate,
  splitDay,
  stackLanes,
  viewTitle,
  dailyRepeats,
  gridScroll,
  initialScrollMinute,
  scrollAnchor,
  repeatKey,
  weekNumberOf,
  phoneTitle,
  phoneView,
  weekTitleShort,
} from './views';
import type { CalendarItem } from '@/core/modules/types';
import { eventSchema } from './schema';

const ev = (over: Record<string, unknown>) =>
  eventSchema.parse({ title: 'E', startDate: '2026-09-29', ...over });

describe('calendar views', () => {
  it('computes ranges (Monday-first weeks)', () => {
    expect(rangeFor('day', '2026-09-29')).toEqual({ from: '2026-09-29', to: '2026-09-29' });
    expect(rangeFor('week', '2026-09-29')).toEqual({ from: '2026-09-28', to: '2026-10-04' });
    // September 2026 starts on Tuesday and ends on Wednesday → grid Mon 08-31 … Sun 10-04
    expect(rangeFor('month', '2026-09-15')).toEqual({ from: '2026-08-31', to: '2026-10-04' });
  });

  it('builds month weeks of seven days', () => {
    const weeks = monthWeeks('2026-09-15');
    expect(weeks).toHaveLength(5);
    expect(weeks.every((w) => w.length === 7)).toBe(true);
    expect(weeks[0]![0]).toBe('2026-08-31');
    expect(weeks[4]![6]).toBe('2026-10-04');
  });

  it('shifts by view unit', () => {
    expect(shiftDate('day', '2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftDate('week', '2026-09-29', -1)).toBe('2026-09-22');
    expect(shiftDate('month', '2026-01-31', 1)).toBe('2026-02-01'); // month view resets to the 1st
    expect(shiftDate('month', '2026-01-15', -1)).toBe('2025-12-01');
  });

  it('formats titles in German', () => {
    expect(viewTitle('month', '2026-09-29')).toBe('September 2026');
    expect(viewTitle('day', '2026-09-29')).toBe('Dienstag, 29. September 2026');
    expect(viewTitle('week', '2026-09-29')).toBe('KW 40 · 28. Sep. – 4. Okt. 2026');
  });

  it('groups items by date', () => {
    const map = groupByDate([
      { id: 'a', source: 's', kind: 'k', title: 'a', date: '2026-01-01', allDay: true },
      { id: 'b', source: 's', kind: 'k', title: 'b', date: '2026-01-01', allDay: true },
      { id: 'c', source: 's', kind: 'k', title: 'c', date: '2026-01-02', allDay: true },
    ]);
    expect(map.get('2026-01-01')).toHaveLength(2);
    expect(map.get('2026-01-02')).toHaveLength(1);
  });
});

describe('year and agenda views', () => {
  it('covers the whole year / the next 30 days', () => {
    expect(rangeFor('year', '2026-06-15')).toEqual({ from: '2026-01-01', to: '2026-12-31' });
    expect(rangeFor('agenda', '2026-11-03')).toEqual({ from: '2026-11-03', to: '2026-12-02' });
  });
  it('shifts by a year / 30 days and titles them', () => {
    expect(shiftDate('year', '2026-06-15', 1)).toBe('2027-06-01');
    expect(shiftDate('agenda', '2026-11-03', 1)).toBe('2026-12-03');
    expect(viewTitle('year', '2026-06-15')).toBe('2026');
  });
  it('knows the new views and the ISO week number of a row', () => {
    expect(isView('year')).toBe(true);
    expect(isView('agenda')).toBe(true);
    expect(isView('decade')).toBe(false);
    expect(weekNumberOf('2026-11-02')).toBe('45');
    // Sunday-first row starting 1 Nov takes the week of Monday 2 Nov.
    expect(weekNumberOf('2026-11-01', 7)).toBe('45');
  });
});

describe('expandEvent', () => {
  const range = { from: '2026-09-01', to: '2026-09-30' };

  it('single timed event', () => {
    const items = expandEvent('e1', ev({ startTime: '14:00', endTime: '15:30' }), range);
    expect(items).toEqual([
      expect.objectContaining({
        id: 'e1:2026-09-29',
        date: '2026-09-29',
        time: '14:00',
        endTime: '15:30',
        allDay: false,
      }),
    ]);
  });

  it('all-day event has no time', () => {
    const [i] = expandEvent('e1', ev({ allDay: true, startTime: '10:00' }), range);
    expect(i).toMatchObject({ allDay: true, time: undefined });
  });

  it('multi-day event yields one item per covered day, time only on the first', () => {
    const items = expandEvent(
      'e1',
      ev({ startDate: '2026-09-10', endDate: '2026-09-12', startTime: '09:00', endTime: '17:00' }),
      range,
    );
    expect(items.map((i) => [i.date, i.time, i.endTime, i.allDay])).toEqual([
      ['2026-09-10', '09:00', '17:00', false],
      ['2026-09-11', undefined, undefined, true],
      ['2026-09-12', undefined, '17:00', true],
    ]);
    expect(items.map((i) => [i.endDate, i.continued])).toEqual([
      ['2026-09-12', undefined],
      [undefined, true],
      [undefined, true],
    ]);
  });

  it('a night shift names its end on the first day and marks the second as continued (QA B31)', () => {
    const items = expandEvent(
      'e1',
      ev({ startDate: '2026-09-10', endDate: '2026-09-11', startTime: '21:30', endTime: '06:30' }),
      range,
    );
    expect(items[0]).toMatchObject({ time: '21:30', endTime: '06:30', endDate: '2026-09-11' });
    expect(items[1]).toMatchObject({ allDay: true, endTime: '06:30', continued: true });
  });

  it('multi-day event starting before the range still shows the covered days', () => {
    const items = expandEvent(
      'e1',
      ev({ startDate: '2026-08-30', endDate: '2026-09-02', allDay: true }),
      range,
    );
    expect(items.map((i) => i.date)).toEqual(['2026-09-01', '2026-09-02']);
  });

  it('skips exception dates of a recurring event', () => {
    const items = expandEvent(
      'e1',
      ev({
        startDate: '2026-09-01',
        startTime: '18:00',
        recurrence: { freq: 'weekly' },
        exdates: ['2026-09-08'],
      }),
      range,
    );
    expect(items.map((i) => i.date)).not.toContain('2026-09-08');
    expect(items.map((i) => i.date)).toContain('2026-09-15');
  });

  it('recurring event expands per occurrence', () => {
    const items = expandEvent(
      'e1',
      ev({ startDate: '2026-09-01', startTime: '18:00', recurrence: { freq: 'weekly' } }),
      range,
    );
    expect(items.map((i) => i.date)).toEqual([
      '2026-09-01',
      '2026-09-08',
      '2026-09-15',
      '2026-09-22',
      '2026-09-29',
    ]);
  });

  it('recurring multi-day event whose earlier occurrence overlaps the range start', () => {
    const items = expandEvent(
      'e1',
      ev({
        startDate: '2026-08-30',
        endDate: '2026-09-01',
        allDay: true,
        recurrence: { freq: 'monthly', byMonthDay: 30 },
      }),
      { from: '2026-09-01', to: '2026-09-05' },
    );
    expect(items.map((i) => i.date)).toEqual(['2026-09-01']);
  });

  it('extracts the event id from an item id', () => {
    expect(eventIdOf('abc-123:2026-09-29')).toBe('abc-123');
  });
});

describe('event schema', () => {
  it('rejects an end before the start', () => {
    expect(
      eventSchema.safeParse({ title: 'x', startDate: '2026-05-02', endDate: '2026-05-01' }).success,
    ).toBe(false);
    expect(
      eventSchema.safeParse({
        title: 'x',
        startDate: '2026-05-01',
        startTime: '10:00',
        endTime: '09:00',
      }).success,
    ).toBe(false);
    expect(
      eventSchema.safeParse({
        title: 'x',
        startDate: '2026-05-01',
        endDate: '2026-05-02',
        startTime: '10:00',
        endTime: '09:00',
      }).success,
    ).toBe(true);
  });
});

describe('splitDay', () => {
  const at = (id: string, time?: string, endTime?: string, allDay = false): CalendarItem => ({
    id,
    source: 'calendar',
    kind: 'event',
    title: id,
    date: '2026-09-29',
    time,
    endTime,
    allDay,
  });

  it('separates untimed items and defaults the duration to one hour', () => {
    const { untimed, timed } = splitDay([at('a', undefined, undefined, true), at('b', '09:00')]);
    expect(untimed.map((i) => i.id)).toEqual(['a']);
    expect(timed).toHaveLength(1);
    expect([timed[0]!.start, timed[0]!.end]).toEqual([540, 600]);
  });

  it('puts overlapping items into separate lanes and reuses lanes afterwards', () => {
    const { timed } = splitDay([
      at('a', '09:00', '10:30'),
      at('b', '10:00', '11:00'),
      at('c', '12:00', '13:00'),
    ]);
    const by = Object.fromEntries(timed.map((t) => [t.item.id, t]));
    expect([by.a!.lane, by.a!.lanes]).toEqual([0, 2]);
    expect([by.b!.lane, by.b!.lanes]).toEqual([1, 2]);
    expect([by.c!.lane, by.c!.lanes]).toEqual([0, 1]);
  });

  it('folds an overlap that needs more lanes than the column has room for into a stack', () => {
    const { timed } = splitDay([
      at('a', '18:00', '19:00'),
      at('b', '18:00', '19:00'),
      at('c', '18:30', '19:30'),
      at('d', '19:00', '20:00'),
      at('e', '21:00', '22:00'),
    ]);
    // Room for three lanes: nothing changes.
    expect(stackLanes(timed, 3)).toEqual({ blocks: timed, stacks: [] });
    // One lane: the whole cluster is one stack over its span; the free-standing entry stays a block.
    const one = stackLanes(timed, 1);
    expect(one.blocks.map((b) => b.item.id)).toEqual(['e']);
    expect(one.stacks).toHaveLength(1);
    expect(one.stacks[0]).toMatchObject({ start: 1080, end: 1200, lane: 0, lanes: 1 });
    expect(one.stacks[0]!.items.map((i) => i.item.id)).toEqual(['a', 'b', 'c', 'd']);
    // Two lanes: the first lane keeps its blocks, the rest shares the second lane as a stack.
    const two = stackLanes(timed, 2);
    expect(two.blocks.map((b) => [b.item.id, b.lane, b.lanes])).toEqual([
      ['a', 0, 2],
      ['d', 0, 2],
      ['e', 0, 1],
    ]);
    expect(two.stacks[0]).toMatchObject({ start: 1080, end: 1170, lane: 1, lanes: 2 });
    expect(two.stacks[0]!.items.map((i) => i.item.id)).toEqual(['b', 'c']);
    expect(stackLanes([], 1)).toEqual({ blocks: [], stacks: [] });
  });

  it('gives very short items a minimum height and clamps to midnight', () => {
    const { timed } = splitDay([at('a', '09:00', '09:05'), at('b', '23:30', '01:00')]);
    expect(timed[0]!.end - timed[0]!.start).toBe(30);
    expect(timed[1]!.end).toBe(24 * 60);
  });
});

describe('calendar with Sunday as first weekday', () => {
  it('starts weeks on Sunday and keeps the ISO week number of the Monday', () => {
    expect(rangeFor('week', '2026-09-29', 7)).toEqual({ from: '2026-09-27', to: '2026-10-03' });
    // A Sunday starts its own week instead of belonging to the one before.
    expect(rangeFor('week', '2026-09-27', 7)).toEqual({ from: '2026-09-27', to: '2026-10-03' });
    expect(rangeFor('month', '2026-09-15', 7)).toEqual({ from: '2026-08-30', to: '2026-10-03' });
    expect(monthWeeks('2026-09-15', 7)[0]![0]).toBe('2026-08-30');
    expect(viewTitle('week', '2026-09-29', 7)).toBe('KW 40 · 27. Sep. – 3. Okt. 2026');
  });

  it('keeps Monday-first as the default', () => {
    expect(rangeFor('week', '2026-09-29')).toEqual(rangeFor('week', '2026-09-29', 1));
  });
});

describe('splitDay with a multi-day entry', () => {
  it('runs a night shift to midnight on its first day', () => {
    const [night] = splitDay([
      {
        id: 'e:1',
        source: 'calendar',
        kind: 'event',
        title: 'Nacht',
        date: '2026-09-10',
        time: '21:30',
        endTime: '23:00',
        endDate: '2026-09-11',
        allDay: false,
      },
    ]).timed;
    expect(night!.end).toBe(24 * 60);
  });
});

describe('hour grid start (S04, UI round 6)', () => {
  it('at night opens around the first entry, not on empty night hours (S04 follow-up)', () => {
    const day = [{ start: 8 * 60 }, { start: 9 * 60 }];
    // 04:45 with today shown: the first entry (08:00) leads, so the grid opens at 06:00, not 03:00
    expect(scrollAnchor(day, 4 * 60 + 45, true)).toBe(8 * 60);
    expect(initialScrollMinute([], scrollAnchor(day, 4 * 60 + 45, true))).toBe(6 * 60);
    // an early entry (06:30) still leads at night
    expect(scrollAnchor([{ start: 6 * 60 + 30 }], 2 * 60, true)).toBe(6 * 60 + 30);
    // nothing timed: 08:00
    expect(scrollAnchor([], 3 * 60, true)).toBe(8 * 60);
    // during the day now leads as before; without today the first entry leads
    expect(scrollAnchor(day, 14 * 60, true)).toBe(14 * 60);
    expect(scrollAnchor(day, 14 * 60, false)).toBe(8 * 60);
  });
  it('opens an hour and a half before now, on the full hour', () => {
    expect(initialScrollMinute([], 10 * 60)).toBe(8 * 60);
    expect(initialScrollMinute([], 60)).toBe(0);
  });
  it('never cuts a block at the top edge: it moves up to the block', () => {
    // 07:30–09:00 crosses 08:00 → the grid opens at 07:00.
    expect(initialScrollMinute([{ start: 450, end: 540 }], 10 * 60)).toBe(7 * 60);
    // a chain: 06:30–07:15 crosses the new top 07:00 → 06:00
    expect(
      initialScrollMinute(
        [
          { start: 450, end: 540 },
          { start: 390, end: 435 },
        ],
        10 * 60,
      ),
    ).toBe(6 * 60);
    // a block that starts exactly on the top stays fully visible
    expect(initialScrollMinute([{ start: 480, end: 510 }], 10 * 60)).toBe(8 * 60);
    // a long block that starts more than two hours above the top does not pull the grid up
    expect(initialScrollMinute([{ start: 300, end: 1320 }], 10 * 60)).toBe(8 * 60);
    // overlapping blocks do not chain it further than two hours above the first choice (08:00 → at most 06:00)
    expect(
      initialScrollMinute(
        [
          { start: 450, end: 540 },
          { start: 330, end: 460 },
        ],
        10 * 60,
      ),
    ).toBe(7 * 60);
  });
  it("scrolls on a new range and once when its entries load, never on the user's own edits", () => {
    // new range, nothing loaded yet → scroll; entries arrive with a timed one → scroll once more
    let step = gridScroll(null, 'w1', false, false);
    expect(step.scroll).toBe(true);
    step = gridScroll(step.memo, 'w1', true, true);
    expect(step.scroll).toBe(true);
    // the user deletes the last timed entry, then saves a new one: no jump
    step = gridScroll(step.memo, 'w1', true, false);
    expect(step.scroll).toBe(false);
    step = gridScroll(step.memo, 'w1', true, true);
    expect(step.scroll).toBe(false);
    // a week with only all-day entries: saving the first timed event does not move the grid
    step = gridScroll(null, 'w2', true, false);
    step = gridScroll(step.memo, 'w2', true, true);
    expect(step.scroll).toBe(false);
    // all-day entries load first, timed ones never come: settled, a later edit does not scroll
    step = gridScroll(null, 'w3', false, false);
    step = gridScroll(step.memo, 'w3', true, false);
    expect(step.scroll).toBe(false);
    step = gridScroll(step.memo, 'w3', true, true);
    expect(step.scroll).toBe(false);
    // another range scrolls again
    expect(gridScroll(step.memo, 'w4', true, true).scroll).toBe(true);
  });
});

describe('daily repeats in the month (S03, UI round 6)', () => {
  const item = (date: string, title = 'Medikament'): CalendarItem => ({
    id: `${title}:${date}`,
    source: 'reminders',
    kind: 'reminder',
    title,
    date,
    time: '08:00',
    allDay: false,
  });
  it('marks an entry that comes back on five days of a week', () => {
    const days = ['2026-09-01', '2026-09-02', '2026-09-03', '2026-09-04', '2026-09-05'];
    const set = dailyRepeats(days.map((d) => item(d)));
    expect(set.has(repeatKey(item('2026-09-01')))).toBe(true);
  });
  it('leaves a weekly entry alone', () => {
    const days = ['2026-09-01', '2026-09-08', '2026-09-15', '2026-09-22', '2026-09-29'];
    expect(dailyRepeats(days.map((d) => item(d, 'Training'))).size).toBe(0);
  });
});

describe('phone views (QA 8 K1)', () => {
  it('maps every ?view= value onto the three phone views; the year shows the month (K2)', () => {
    expect(phoneView('month')).toBe('month');
    expect(phoneView('week')).toBe('week');
    expect(phoneView('day')).toBe('week');
    expect(phoneView('agenda')).toBe('agenda');
    expect(phoneView('year')).toBe('month');
  });

  it('writes week and agenda titles in their short numeric form', () => {
    expect(weekTitleShort('2026-09-29')).toBe('KW 40 · 28.9.–4.10.');
    expect(weekTitleShort('2026-09-29', 7)).toBe('KW 40 · 27.9.–3.10.');
    expect(phoneTitle('week', '2026-10-04', 1, 'KW')).toBe('KW 40 · 28.9.–4.10.');
    expect(phoneTitle('agenda', '2026-09-29', 1, 'KW')).toBe('29.9.–28.10.2026');
    expect(phoneTitle('month', '2026-09-29', 1, 'KW')).toBe('September 2026');
  });
});

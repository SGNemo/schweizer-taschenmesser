import { describe, expect, it } from 'vitest';
import { occurrencesBetween } from '@/core/recurrence/expand';
import {
  detachOccurrence,
  followingLinkDay,
  occurrenceStart,
  onlyLinkDay,
  splitSeries,
} from '../split';
import type { CalendarEvent } from '../schema';

const weekly = (over: Partial<CalendarEvent> = {}): CalendarEvent => ({
  title: 'Yoga',
  allDay: false,
  startDate: '2026-01-05', // a Monday
  startTime: '18:00',
  recurrence: { freq: 'weekly', interval: 1 },
  ...over,
});

const days = (e: Pick<CalendarEvent, 'startDate' | 'recurrence' | 'exdates'>, to = '2026-03-31') =>
  occurrencesBetween(e.recurrence!, e.startDate, e.startDate, to).filter(
    (d) => !e.exdates?.includes(d),
  );

describe('splitSeries', () => {
  it('ends an open series with until the day before and starts the tail on that day', () => {
    const series = weekly();
    const { head, tail } = splitSeries(series, '2026-01-26', { ...series, title: 'Pilates' });
    expect(head).toEqual({
      recurrence: { freq: 'weekly', interval: 1, until: '2026-01-25' },
      exdates: undefined,
    });
    expect(tail.title).toBe('Pilates');
    expect(tail.startDate).toBe('2026-01-26');
    expect(tail.recurrence).toEqual({ freq: 'weekly', interval: 1 });
  });

  it('with until: the head ends the day before, the tail keeps the old end', () => {
    const series = weekly({ recurrence: { freq: 'weekly', interval: 1, until: '2026-03-01' } });
    const { head, tail } = splitSeries(series, '2026-02-02', series);
    expect(head?.recurrence).toEqual({ freq: 'weekly', interval: 1, until: '2026-02-01' });
    expect(tail.recurrence?.until).toBe('2026-03-01');
    const all = [...days({ ...series, ...head }), ...days(tail)];
    expect(all).toEqual(days(series));
  });

  it('with count: the head counts the days before, the tail what is left', () => {
    const series = weekly({ recurrence: { freq: 'weekly', interval: 1, count: 10 } });
    const { head, tail } = splitSeries(series, '2026-01-26', series);
    expect(head?.recurrence).toEqual({ freq: 'weekly', interval: 1, count: 3 });
    expect(tail.recurrence?.count).toBe(7);
    expect([...days({ ...series, ...head }), ...days(tail)]).toEqual(days(series));
  });

  it('keeps a count the user changed as typed', () => {
    const series = weekly({ recurrence: { freq: 'weekly', interval: 1, count: 10 } });
    const { tail } = splitSeries(series, '2026-01-26', {
      ...series,
      recurrence: { freq: 'weekly', interval: 1, count: 4 },
    });
    expect(tail.recurrence?.count).toBe(4);
  });

  it('skipped days before the day stay with the head, later ones move to the tail', () => {
    const series = weekly({ exdates: ['2026-01-12', '2026-02-02'] });
    const { head, tail } = splitSeries(series, '2026-01-26', series);
    expect(head?.exdates).toEqual(['2026-01-12']);
    expect(tail.exdates).toEqual(['2026-02-02']);
  });

  it('skipped days follow a tail that moved to another weekday', () => {
    const series = weekly({ exdates: ['2026-02-02'] });
    // Form date one day later than the series start: the tail runs on Tuesdays from 27 Jan.
    const { tail } = splitSeries(series, '2026-01-26', {
      ...series,
      startDate: '2026-01-06',
      recurrence: { freq: 'weekly', interval: 1, byWeekday: [2] },
    });
    expect(tail.startDate).toBe('2026-01-27');
    expect(tail.exdates).toEqual(['2026-02-03']);
  });

  it('a multi-day entry keeps its length from the day on', () => {
    const series = weekly({ allDay: true, startTime: undefined, endDate: '2026-01-07' });
    const { tail } = splitSeries(series, '2026-01-19', series);
    expect(tail.startDate).toBe('2026-01-19');
    expect(tail.endDate).toBe('2026-01-21');
  });

  it('on the first day nothing is split: the whole series takes the changes', () => {
    const series = weekly({
      recurrence: { freq: 'weekly', interval: 1, count: 5 },
      exdates: ['2026-01-12'],
    });
    const { head, tail } = splitSeries(series, '2026-01-05', { ...series, title: 'Neu' });
    expect(head).toBeNull();
    expect(tail.startDate).toBe('2026-01-05');
    expect(tail.recurrence?.count).toBe(5);
    expect(tail.exdates).toEqual(['2026-01-12']);
  });
});

describe('detachOccurrence', () => {
  it('skips the day in the series and makes a single entry with the changes', () => {
    const series = weekly({ exdates: ['2026-01-12'], endDate: '2026-01-06' });
    const { exdates, single } = detachOccurrence(series, '2026-01-26', {
      ...series,
      title: 'Ausnahme',
    });
    expect(exdates).toEqual(['2026-01-12', '2026-01-26']);
    expect(single).toMatchObject({
      title: 'Ausnahme',
      startDate: '2026-01-26',
      endDate: '2026-01-27',
    });
    expect(single.recurrence).toBeUndefined();
    expect(single.exdates).toBeUndefined();
  });
});

describe('occurrenceStart', () => {
  it('finds the first day of the occurrence a later day of a multi-day entry belongs to', () => {
    const series = weekly({ allDay: true, startTime: undefined, endDate: '2026-01-07' });
    expect(occurrenceStart(series, '2026-01-21')).toBe('2026-01-19');
    expect(occurrenceStart(series, '2026-01-19')).toBe('2026-01-19');
    expect(occurrenceStart(series, '2026-01-06')).toBe('2026-01-05');
    expect(occurrenceStart(series, '2026-01-23')).toBeUndefined();
  });
});

describe('where the links of a split go', () => {
  it('"Diesen und folgende": a link from the day on follows, its day moved along; earlier and day-less links stay', () => {
    const pick = followingLinkDay('2026-01-26', '2026-01-27'); // the occurrence moved to Tuesday
    expect(pick('2026-01-19')).toBeNull();
    expect(pick('2026-01-26')).toEqual({ on: '2026-01-27' });
    expect(pick('2026-02-09')).toEqual({ on: '2026-02-10' });
    expect(pick(undefined)).toBeNull();
    expect(followingLinkDay('2026-01-26', '2026-01-26')('2026-02-02')).toEqual({
      on: '2026-02-02',
    });
  });

  it('"Nur diesen": only the occurrence\'s own links follow (any of its days), without a day', () => {
    const pick = onlyLinkDay(weekly(), '2026-01-26');
    expect(pick('2026-01-26')).toEqual({});
    expect(pick('2026-01-19')).toBeNull();
    expect(pick('2026-02-02')).toBeNull();
    expect(pick(undefined)).toBeNull();
    const long = onlyLinkDay(weekly({ endDate: '2026-01-07' }), '2026-01-26');
    expect(long('2026-01-28')).toEqual({});
    expect(long('2026-01-29')).toBeNull();
  });
});

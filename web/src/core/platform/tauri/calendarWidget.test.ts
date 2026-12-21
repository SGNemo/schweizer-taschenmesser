// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearAll } from '@/core/ai/testing';
import type { CalendarItem } from '@/core/modules/types';
import type { WidgetToday } from '@/core/platform/types';
import { setNow } from '@/core/time/now';
import { saveCapture } from '@/quickCapture/targets';
import { startCalendarWidget, upcoming, widgetCalendar } from './calendarWidget';

const DAY = '2026-12-21'; // a Monday
const AT = new Date(2026, 11, 21, 10, 0);
const item = (over: Partial<CalendarItem>): CalendarItem => ({
  id: 'x',
  source: 'calendar',
  kind: 'event',
  title: 'Termin',
  date: DAY,
  allDay: false,
  to: '/calendar',
  ...over,
});

beforeEach(async () => {
  setNow(() => AT.getTime());
  await clearAll();
});

describe('upcoming', () => {
  it('calendar only, not done, not over, seven days, in time order', () => {
    const out = upcoming(
      [
        item({ id: 'late', date: '2026-12-23', time: '18:00' }),
        item({ id: 'past', time: '08:00', endTime: '09:00' }),
        item({ id: 'todo', source: 'todos', time: '11:00' }),
        item({ id: 'done', time: '12:00', done: true }),
        item({ id: 'far', date: '2026-12-28' }),
        item({ id: 'soon', time: '11:00' }),
        item({ id: 'allday', date: '2026-12-23', allDay: true }),
      ],
      DAY,
      '10:00',
    );
    expect(out.map((i) => i.id)).toEqual(['soon', 'allday', 'late']);
  });
});

describe('widgetCalendar', () => {
  const items = [
    item({ title: 'Zahnarzt', time: '11:00' }),
    item({ title: 'Miete 850 € überweisen', date: '2026-12-22', time: '09:00' }),
    item({ title: 'Geburtstag', date: '2026-12-24', allDay: true }),
    item({ title: 'Sport', date: '2026-12-25', time: '18:00' }),
    item({ title: 'Kino', date: '2026-12-26', time: '20:00' }),
  ];

  it('day word, time and title without amounts; four lines and the rest counted', () => {
    const w = widgetCalendar(items, true, DAY, AT);
    expect(w.heading).toBe('Kalender');
    expect(w.lines[0]).toBe('Heute 11:00 · Zahnarzt');
    expect(w.lines[1]).toBe('Morgen 09:00 · Miete überweisen');
    expect(w.lines[2]).toMatch(/^Do\.? · Geburtstag$/);
    expect(w.lines).toHaveLength(4);
    expect(w.footer).toBe('+ 1 weitere');
  });

  it('titles off: only the count', () => {
    const w = widgetCalendar(items, false, DAY, AT);
    expect(w.lines).toEqual([]);
    expect(w.footer).toBe('5 Termine in 7 Tagen');
    expect(JSON.stringify(w)).not.toMatch(/Zahnarzt|Kino/);
  });

  it('an empty week says so', () => {
    expect(widgetCalendar([], true, DAY, AT)).toMatchObject({
      lines: [],
      footer: '',
      empty: 'Keine Termine in den nächsten 7 Tagen',
    });
  });
});

describe('startCalendarWidget', () => {
  it('sends the calendar’s appointments, never ToDos', async () => {
    await saveCapture('event', { title: 'Zahnarzt', date: DAY, time: '15:00' });
    await saveCapture('todo', { title: 'Steuer', date: DAY });
    const setCalendar = vi.fn(async (_c: WidgetToday) => undefined);
    const stop = startCalendarWidget(
      { setToday: vi.fn(), setWeather: vi.fn(), setCalendar, setMail: vi.fn() },
      () => true,
    );
    await vi.waitFor(() =>
      expect(setCalendar.mock.calls.at(-1)?.[0].lines).toEqual(['Heute 15:00 · Zahnarzt']),
    );
    stop();
  });
});

// @vitest-environment jsdom
/** „Losgehen“ in the card „Heute“: with a travel time the line to the next appointment counts down to leaving. */
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import type { CalendarItem } from '@/core/modules/types';
import { patchFocusSettings } from '@/core/settings/focus';
import { setNow } from '@/core/time/now';
import NextWidget from '../widgets/NextWidget';

let items: CalendarItem[] = [];
vi.mock('@/core/modules/contributions', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  usePlanToday: () => null,
  useTodayGroups: () => ({}),
  useCalendarItems: () => items,
}));

const item = (over: Partial<CalendarItem> = {}): CalendarItem => ({
  id: 'e:2026-11-09',
  source: 'calendar',
  kind: 'event',
  title: 'Zahnarzt',
  date: '2026-11-09',
  time: '11:00',
  allDay: false,
  ...over,
});
const draw = () =>
  render(
    <MemoryRouter>
      <NextWidget />
    </MemoryRouter>,
  );

beforeEach(async () => {
  setNow(() => new Date(2026, 10, 9, 10, 0).getTime());
  for (const t of ['todos_task', '_settings', '_meta']) await db.table(t).clear();
});
afterEach(() => {
  cleanup();
  setNow();
  items = [];
});

describe('the card „Heute“ and „Losgehen“', () => {
  it('counts down to leaving and names the leave time', async () => {
    items = [item({ travelMinutes: 20 })];
    draw();
    const line = await screen.findByTestId('today-until');
    // 11:00 − 20 min travel − 10 min buffer = 10:30
    expect(line).toHaveTextContent('in 30 Min · Losgehen 10:30 · 11:00 Zahnarzt');
  });

  it('says it is time to go once the leave time has come', async () => {
    items = [item({ time: '10:20', travelMinutes: 20 })];
    draw();
    expect(await screen.findByTestId('today-until')).toHaveTextContent('Zeit zum Losgehen');
  });

  it('keeps the plain countdown without a travel time or with the aid off', async () => {
    await patchFocusSettings({ leaveHint: false });
    items = [item({ travelMinutes: 20 })];
    draw();
    expect(await screen.findByTestId('today-until')).toHaveTextContent('in 1 Std · 11:00');
  });
});

// @vitest-environment jsdom
/** „Losgehen“ in the cockpit's large display: the next appointment's context names when to leave. */
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import type { CalendarItem } from '@/core/modules/types';
import { setNow } from '@/core/time/now';
import { CockpitStats } from './CockpitStats';

let items: CalendarItem[] = [];
vi.mock('@/core/modules/contributions', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useCalendarItems: () => items,
  useAttentionItems: () => [],
  useHeadlines: () => [],
}));

const item = (over: Partial<CalendarItem>): CalendarItem => ({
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
      <CockpitStats />
    </MemoryRouter>,
  );

beforeEach(async () => {
  setNow(() => new Date(2026, 10, 9, 10, 0).getTime());
  await db.table('_settings').clear();
});
afterEach(() => {
  cleanup();
  setNow();
  items = [];
});

describe('cockpit „Nächster Termin“ and „Losgehen“', () => {
  it('names the leave time for an appointment with a travel time', async () => {
    items = [item({ travelMinutes: 20 })];
    draw();
    expect(await screen.findByText(/Zahnarzt · losgehen um 10:30/)).toBeInTheDocument();
  });

  it('keeps the countdown without a travel time', async () => {
    items = [item({})];
    draw();
    expect(await screen.findByText(/Zahnarzt · in 60 Minuten/)).toBeInTheDocument();
  });
});

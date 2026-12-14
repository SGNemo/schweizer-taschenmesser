// @vitest-environment jsdom
/**
 * "Werte ausblenden" in the calendar: entries of other modules carry an amount in their title ("Stadtwerke · 87,40 €").
 * Off, it shows; on, only the amount is gone (text, `aria-label`, `title`), the rest of the title stays. Invented data.
 */
import { cleanup, render, waitFor } from '@testing-library/react';
import 'fake-indexeddb/auto';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { setHideValues } from '@/core/focus/hideValues';
import { AMOUNT_IN_TEXT } from '@/core/focus/maskAmounts';
import type { CalendarItem } from '@/core/modules/types';
import { setNow } from '@/core/time/now';
import { ItemRow } from '../components/ItemRow';
import { TimeGrid } from '../components/TimeGrid';
import { MonthView } from '../components/Views';
import NextWidget from '../widgets/NextWidget';
import TodayWidget from '../widgets/TodayWidget';

const DAY = '2026-11-16';
const AMOUNT_TEXT = '87,40 €';
const invoice = {
  source: 'invoices',
  id: 'i1',
  kind: 'invoice',
  title: `Stadtwerke · ${AMOUNT_TEXT}`,
  date: DAY,
  allDay: true,
} as CalendarItem;
const timed = {
  source: 'subscriptions',
  id: 's1',
  kind: 'subscription',
  title: 'Streaming · 12,99 €',
  date: DAY,
  time: '13:00',
  endTime: '14:00',
  allDay: false,
} as CalendarItem;
const ITEMS = [invoice, timed];

vi.mock('@/core/modules/contributions', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  useCalendarItems: () => ITEMS,
}));

const AMOUNT = new RegExp(AMOUNT_IN_TEXT.source, 'i');

/** No amount anywhere: not in the text, not in any `aria-label` or `title`. */
function expectNoAmount(root: ParentNode, amount: string) {
  const text = root.textContent ?? '';
  expect(text).not.toMatch(AMOUNT);
  expect(text).not.toContain(amount);
  for (const el of root.querySelectorAll('[aria-label],[title]'))
    for (const attr of ['aria-label', 'title']) {
      const v = el.getAttribute(attr) ?? '';
      expect(v).not.toMatch(AMOUNT);
      expect(v).not.toContain(amount);
    }
}

/** Draws `node` with the setting off (the amount shows), then on (only the amount is gone). */
async function offThenOn(node: () => ReactNode, keeps = 'Stadtwerke', amount = '87,40') {
  const first = render(<MemoryRouter>{node()}</MemoryRouter>);
  await waitFor(() => expect(first.container.textContent).toContain(amount));
  first.unmount();
  await setHideValues(true);
  const { container } = render(<MemoryRouter>{node()}</MemoryRouter>);
  await waitFor(() => expect(container.textContent).toContain('Ausgeblendet'));
  expect(container.textContent).toContain(keeps);
  expectNoAmount(container, amount);
}

/** A wide window with a mouse: the month names its entries as lines, the week has its hour grid. */
const wideWindow = () =>
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: !query.includes('coarse'),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));

beforeEach(async () => {
  setNow(() => new Date(2026, 10, 16, 10, 0).getTime());
  for (const t of ['_meta', '_settings']) await db.table(t).clear();
  await setHideValues(false);
});
afterEach(async () => {
  cleanup();
  vi.unstubAllGlobals();
  setNow();
  await setHideValues(false);
});

describe('"Werte ausblenden" in the calendar', () => {
  it('the row (agenda, day lists): title text and its tooltip', async () => {
    await offThenOn(() => (
      <ul>
        <ItemRow item={invoice} onOpen={() => {}} />
      </ul>
    ));
  });

  it('the month view: lines and their tooltips', async () => {
    wideWindow();
    await offThenOn(() => (
      <MonthView date={DAY} items={ITEMS} onPickDay={() => {}} onOpenItem={() => {}} />
    ));
  });

  it('the hour grid: the all-day row and the timed blocks with their tooltips', async () => {
    await offThenOn(() => (
      <TimeGrid days={[DAY]} items={ITEMS} onPickDay={() => {}} onOpenItem={() => {}} />
    ));
  });

  it('the card "Als Nächstes": the context line', async () => {
    await offThenOn(() => <NextWidget />, 'Streaming', '12,99');
  });

  it('the card "Heute": the timeline', async () => {
    await offThenOn(() => <TodayWidget />);
  });
});

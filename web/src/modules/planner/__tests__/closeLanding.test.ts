/**
 * Planner day room 5: every way in to „Tag abschließen“ lands on today's room with the sheet – the bus event of the
 * „Heute“ card / ToDo widget, the evening notification (an address built ahead, no date in it) and the page's URL
 * table, also when the address is read the next morning.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { bus } from '@/core/events';
import { getManifest } from '@/core/modules/registry';
import { DEFAULT_FOCUS } from '@/core/settings/focus';
import { setNow } from '@/core/time/now';
import { toEpoch } from '@/core/time/dates';
import { CLOSE_PATH } from '../close';
import { restNotices } from '../notifications';
import { modeOf } from '../room';
import start, { runsSettled, setManifestsForTests } from '../services';

const TODAY = '2026-11-09';
const NEXT = '2026-11-10';

beforeEach(async () => {
  setNow(() => new Date(2026, 10, 9, 20, 0).getTime());
  for (const t of ['planner_day', 'planner_item', 'planner_assignment', '_meta'])
    await db.table(t).clear();
  setManifestsForTests(async () => [getManifest('todos')!]);
});
afterEach(async () => {
  await runsSettled();
  setNow();
  setManifestsForTests(undefined);
});

describe('the address', () => {
  it('is /planner?close=1 and carries no date', () => {
    expect(CLOSE_PATH).toBe('/planner?close=1');
    expect(CLOSE_PATH).not.toMatch(/\d{4}-\d{2}-\d{2}/);
  });
});

describe('plan.restRequested', () => {
  it('opens /planner?close=1 (once), and nothing after the service stopped', async () => {
    const opened: string[] = [];
    const stop = start();
    try {
      await bus.emit('plan.restRequested', { open: (p) => opened.push(p) });
    } finally {
      stop();
    }
    expect(opened).toEqual(['/planner?close=1']);
    await bus.emit('plan.restRequested', { open: (p) => opened.push(p) });
    expect(opened).toEqual(['/planner?close=1']);
  });
});

describe('the evening notification', () => {
  it('opens /planner?close=1 with no date, on every day it is due', () => {
    const range = { from: toEpoch(TODAY, '00:00'), to: toEpoch(NEXT, '23:59') };
    const out = restNotices(
      range,
      { ...DEFAULT_FOCUS, restReminder: true },
      () => true,
      () => false,
    );
    expect(out).toHaveLength(2);
    for (const n of out) {
      expect(n.url).toBe('/planner?close=1');
      expect(n.url).not.toContain(TODAY);
      expect(n.url).not.toContain(NEXT);
    }
  });
});

describe('modeOf with close', () => {
  /** Follows the page's redirects to the mode it lands on. */
  const land = (search: string, today: string) => {
    const seen: string[] = [];
    let mode = modeOf(new URLSearchParams(search), today);
    while (mode.kind === 'redirect') {
      seen.push(mode.search);
      expect(seen.length).toBeLessThan(4);
      mode = modeOf(new URLSearchParams(mode.search.slice(1)), today);
    }
    return { mode, seen };
  };

  it('built yesterday evening, read the next morning: the next day’s room, `close` kept for the sheet', () => {
    const first = modeOf(new URLSearchParams('close=1'), NEXT);
    expect(first.kind).toBe('redirect');
    const q = new URLSearchParams((first as { search: string }).search.slice(1));
    expect(q.get('day')).toBe(NEXT);
    expect(q.get('close')).toBe('1');
    expect(land('close=1', NEXT).mode).toEqual({ kind: 'room', date: NEXT });
  });

  it('a day or week named next to it does not win: today’s room', () => {
    expect(land(`close=1&day=${TODAY}`, NEXT).mode).toEqual({ kind: 'room', date: NEXT });
    expect(land(`close=1&week=${TODAY}`, NEXT).mode).toEqual({ kind: 'room', date: NEXT });
    expect(land('close=1', TODAY).mode).toEqual({ kind: 'room', date: TODAY });
  });

  it('already on today’s room: no redirect', () => {
    expect(modeOf(new URLSearchParams(`day=${TODAY}&close=1`), TODAY)).toEqual({
      kind: 'room',
      date: TODAY,
    });
  });
});

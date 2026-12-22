// @vitest-environment jsdom
/**
 * One board read on the overview (follow-up of living scenes 3b): the week card, its sign „Wochenlast“ and the
 * panorama's way stand together on the overview; each source is read once, not once per reader. Monday 2026-11-09,
 * invented data.
 */
import { render, renderHook, screen, waitFor } from '@testing-library/react';
import type { DBCore, Middleware } from 'dexie';
import { MemoryRouter } from 'react-router';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { createCollectionRepo } from '@/core/db/repo';
import { getManifest } from '@/core/modules/registry';
import { resetSharedQueries } from '@/core/modules/sharedQuery';
import { setNow } from '@/core/time/now';
import { WidgetSizeContext } from '@/ui/widgets/size';
import { overviewReach, useOverviewBoard } from '../overviewBoard';
import usePlannerSign from '../picture';
import { assignmentRepo } from '../repo';
import { useBoard } from '../useBoard';
import { runsSettled } from '../services';
import useWayScene from '../wayScene';
import WeekWidget from '../widgets/WeekWidget';

const NOW = new Date(2026, 10, 9, 13, 0).getTime(); // Monday
const TODAY = '2026-11-09';
const taskRepo = createCollectionRepo(getManifest('todos')!, 'task');

/** Reads per table (every request that reads: get, getMany, query, openCursor, count). */
const reads = new Map<string, number>();
const counter: Middleware<DBCore> = {
  stack: 'dbcore',
  name: 'read-counter',
  create: (down) => ({
    ...down,
    table: (name) => {
      const t = down.table(name);
      const tick = () => reads.set(name, (reads.get(name) ?? 0) + 1);
      return {
        ...t,
        get: (req) => (tick(), t.get(req)),
        getMany: (req) => (tick(), t.getMany(req)),
        query: (req) => (tick(), t.query(req)),
        openCursor: (req) => (tick(), t.openCursor(req)),
        count: (req) => (tick(), t.count(req)),
      };
    },
  }),
};

beforeAll(async () => {
  db.close();
  db.use(counter);
  await db.open();
});
afterAll(async () => {
  db.close();
  db.unuse({ stack: 'dbcore', name: 'read-counter' });
  await db.open();
});

beforeEach(async () => {
  setNow(() => NOW);
  for (const t of db.tables) await t.clear();
  for (const id of ['todos', 'calendar'])
    await db.table('_modules').put({
      id,
      enabled: true,
      dataPolicy: null,
      createdAt: 1,
      updatedAt: 1,
      deviceId: 't',
      deletedAt: null,
      _f: {},
    });
  const open = await taskRepo.create({
    listId: 'inbox',
    title: 'Offen',
    done: false,
    priority: 0,
    order: 0,
  });
  await assignmentRepo.upsert(`todos:${open.id}#0`, {
    itemKey: `todos:${open.id}`,
    k: 0,
    of: 1,
    date: TODAY,
    minutes: 30,
    order: 0,
    reason: 'new',
  });
  await taskRepo.create({
    listId: 'inbox',
    title: 'Erledigt',
    done: true,
    priority: 0,
    order: 1,
    estimateMin: 45,
    completedAt: new Date(2026, 10, 9, 10, 0).getTime(),
  });
});
afterEach(async () => {
  await runsSettled();
  setNow();
});

/** The sources every board reader reads: the planner's rows, the calendar, the ToDos (things and „Geschafft“). */
const SHARED = [
  'planner_day',
  'planner_item',
  'planner_assignment',
  'calendar_event',
  'todos_task',
];
const sharedReads = () => Object.fromEntries(SHARED.map((t) => [t, reads.get(t) ?? 0]));

/**
 * The reads once the page is quiet: the board reads the calendar and the ToDos some milliseconds after the plan, a
 * count taken in between is too low. (No `waitFor`: it checks again on every DOM change, so it sees no pause.)
 */
async function settledReads() {
  for (let before = ''; ;) {
    const now = JSON.stringify(sharedReads());
    if (now === before) return sharedReads();
    before = now;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

function Overview({ sign = true, way = true }: { sign?: boolean; way?: boolean }) {
  return (
    <MemoryRouter>
      <WidgetSizeContext.Provider value="s">
        <WeekWidget />
      </WidgetSizeContext.Provider>
      {sign ? <Sign /> : null}
      {way ? <Way /> : null}
    </MemoryRouter>
  );
}
function Sign() {
  const v = usePlannerSign();
  return <p data-testid="sign">{v ? JSON.stringify(v.sign) : 'loading'}</p>;
}
function Way() {
  const v = useWayScene();
  return <p data-testid="way">{v ? String(v.cairns.length) : 'loading'}</p>;
}

describe('one board read on the overview', () => {
  it('the reach: today to the band’s end, at least six days; the band’s week before today as the view', () => {
    // Monday: the band starts today and ends on Sunday
    expect(overviewReach('2026-11-09')).toEqual({ span: 7, view: undefined });
    // Thursday: today to next Tuesday (six days), the view from Monday
    expect(overviewReach('2026-11-12')).toEqual({
      span: 6,
      view: { from: '2026-11-09', span: 9 },
    });
    // Saturday: the band starts today
    expect(overviewReach('2026-11-14')).toEqual({ span: 7, view: undefined });
  });

  it('card, sign and way together read every source as often as the card alone', async () => {
    reads.clear();
    const alone = render(<Overview sign={false} way={false} />);
    expect(await screen.findByText(/Heute ·/)).toBeInTheDocument();
    await waitFor(() => expect(sharedReads().planner_assignment).toBeGreaterThan(0));
    const cardOnly = await settledReads();
    alone.unmount();
    // stop the shared queries (they linger after the last reader): the second render reads afresh
    resetSharedQueries();

    reads.clear();
    render(<Overview />);
    expect(await screen.findByText(/Heute ·/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('sign').textContent).not.toBe('loading'));
    await waitFor(() => expect(screen.getByTestId('way').textContent).toBe('1'));
    // Each source once: no reader adds a read of its own. Fewer is fine: how often a live query repeats while the
    // page settles depends on the machine.
    const all = await settledReads();
    expect(Object.keys(all).sort()).toEqual(Object.keys(cardOnly).sort());
    for (const [source, n] of Object.entries(all))
      expect(n, source).toBeLessThanOrEqual(cardOnly[source]!);
    for (const t of ['planner_day', 'planner_item'])
      expect(reads.get(t), `${t}: one live query`).toBe(1);
  });

  it('the card, the sign and the way take their days from the same board', async () => {
    const { result } = renderHook(() => ({
      board: useOverviewBoard(),
      sign: usePlannerSign(),
    }));
    await waitFor(() => expect(result.current.board && result.current.sign).toBeTruthy());
    const { board, sign } = result.current;
    expect(board!.days[0]).toMatchObject({ date: TODAY, isToday: true, planned: 30 });
    expect(board!.days).toHaveLength(7);
    expect(board!.week.map((d) => d.date)[0]).toBe(TODAY);
    // seven loads, then today's index
    expect(sign!.sign).toHaveLength(8);
    expect(sign!.sign![7]).toBe(0);
  });

  it('mid-week: the card’s days and the sign’s week are the ones the old reads gave', async () => {
    setNow(() => new Date(2026, 10, 12, 13, 0).getTime()); // Thursday
    await assignmentRepo.upsert('todos:x#0', {
      itemKey: 'todos:x',
      k: 0,
      of: 1,
      date: '2026-11-13',
      minutes: 20,
      order: 0,
      reason: 'new',
    });
    const { result } = renderHook(() => ({
      shared: useOverviewBoard(),
      card: useBoard(4),
      sign: useBoard(7, { from: '2026-11-09', span: 7 }),
    }));
    await waitFor(() =>
      expect(result.current.shared && result.current.card && result.current.sign).toBeTruthy(),
    );
    const { shared, card, sign } = result.current;
    expect(shared!.days.slice(0, 4)).toEqual(card!.board.days);
    expect(shared!.week).toEqual(sign!.view);
    expect(shared!.week[0]!.date).toBe('2026-11-09');
  });
});

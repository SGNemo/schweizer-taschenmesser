/**
 * Planner day room 4 (CONCEPT-LINKS L10): a thing finished or gone in its module leaves the room in the same tick, not
 * after the next run refreshed its titles. Only when its module's source answered (`listing`); a failed source keeps
 * the row, an occurrence key (`<module>:<id>:<date>`) follows its source as before. Never a write.
 * Monday 2026-11-09, invented data.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { createCollectionRepo } from '@/core/db/repo';
import { getManifest } from '@/core/modules/registry';
import { setNow } from '@/core/time/now';
import { buildBoard } from '../board';
import { assignmentRepo, itemRepo } from '../repo';
import { setManifestsForTests } from '../services';
import { DEFAULT_PLANNER_SETTINGS } from '../settings';
import planToday from '../today';

const MON = '2026-11-09';
const row = (itemKey: string) => ({
  id: `${itemKey}#0`,
  itemKey,
  k: 0,
  of: 1,
  date: MON,
  minutes: 15,
  order: 0,
  reason: 'new' as const,
});

describe('the board: known, unlisted, source alive → gone', () => {
  const keys = ['todos:t1', 'subscriptions:s1:2026-11-09', 'fitness:plan:x:2026-11-09', 'lists:l1'];
  const board = (sources?: ReadonlySet<string>, until = '2026-12-06') =>
    buildBoard({
      today: MON,
      span: 1,
      settings: DEFAULT_PLANNER_SETTINGS,
      dayRows: [],
      itemRows: [],
      assignments: keys.map(row),
      entries: [],
      calendar: [],
      unplaced: [],
      // The last run still knows every title.
      titles: Object.fromEntries(keys.map((k) => [k, k])),
      ...(sources ? { listing: { sources, from: MON, until } } : {}),
    }).days[0]!.rows.map((r) => r.itemKey);

  it('a row outside the days the sources were read for keeps the old rule: a source lists only within them', () => {
    // A past room (its day before the read's first day), or a reach that ended before the row.
    expect(board(new Set(['todos', 'lists']), '2026-11-08')).toEqual(keys);
  });

  it('without `listing` (the old rule) every known row stays until the next run', () => {
    expect(board()).toEqual(keys);
  });

  it('a source that answered without the thing: hidden at once; occurrence keys and a failed source keep theirs', () => {
    // todos and subscriptions and fitness answered; lists failed (not in `listing`).
    expect(board(new Set(['todos', 'subscriptions', 'fitness']))).toEqual([
      'subscriptions:s1:2026-11-09',
      'fitness:plan:x:2026-11-09',
      'lists:l1',
    ]);
  });
});

describe('per source, through today’s plan (the same reads as the room)', () => {
  const todos = getManifest('todos')!;
  const invoices = getManifest('invoices')!;
  const bookmarks = getManifest('bookmarks')!;
  const subscriptions = getManifest('subscriptions')!;
  beforeEach(async () => {
    setNow(() => new Date(2026, 10, 9, 10, 0).getTime());
    for (const t of db.tables) await t.clear();
    setManifestsForTests(async () => [todos, invoices, bookmarks, subscriptions]);
  });
  afterEach(() => {
    setNow();
    setManifestsForTests(undefined);
  });
  // The last run still knows the title – the case L10 is about (before, the row stayed until the next run).
  const knownByRun = async (key: string, title: string) => {
    const last = (await db.table('_meta').get('planner.lastRun'))?.value ?? {
      today: MON,
      unplaced: [],
      titles: {},
    };
    await db.table('_meta').put({
      key: 'planner.lastRun',
      value: { ...last, titles: { ...last.titles, [key]: title } },
    });
  };
  const lay = async (key: string) => {
    await knownByRun(key, 'Ding');
    await assignmentRepo.upsert(`${key}#0`, row(key));
    const at = key.indexOf(':');
    await itemRepo.upsert(key, {
      source: { module: key.slice(0, at), id: key.slice(at + 1) },
      order: 0,
    });
  };
  const keyOfNext = async () => (await planToday())?.next?.key;
  const tables = async () =>
    Object.fromEntries(await Promise.all(db.tables.map(async (t) => [t.name, await t.count()])));

  it('a ToDo ticked in ToDos: gone, nothing written', async () => {
    const repo = createCollectionRepo(todos, 'task');
    const x = await repo.create({
      listId: 'inbox',
      title: 'Steuer',
      done: false,
      priority: 0,
      order: 0,
    });
    await lay(`todos:${x.id}`);
    expect(await keyOfNext()).toBe(`todos:${x.id}`);
    await repo.update(x.id, { done: true });
    const before = await tables();
    expect((await planToday())?.rows).toBe(0);
    expect(await tables()).toEqual(before);
  });

  it('a ToDo deleted in ToDos: gone', async () => {
    const repo = createCollectionRepo(todos, 'task');
    const x = await repo.create({
      listId: 'inbox',
      title: 'Steuer',
      done: false,
      priority: 0,
      order: 0,
    });
    await lay(`todos:${x.id}`);
    await repo.remove(x.id);
    expect((await planToday())?.rows).toBe(0);
    // The stored row stays (staysPut (c): never a delete by reading).
    expect(await assignmentRepo.get(`todos:${x.id}#0`)).toBeTruthy();
  });

  it('an invoice paid in its module: gone', async () => {
    const repo = createCollectionRepo(invoices, 'invoice');
    const x = await repo.create({
      payee: 'Stadtwerke',
      amountMinor: 8000,
      dueDate: '2026-11-12',
      status: 'open',
    });
    await lay(`invoices:${x.id}`);
    expect(await keyOfNext()).toBe(`invoices:${x.id}`);
    await repo.update(x.id, { status: 'paid', paidAt: MON });
    expect((await planToday())?.rows).toBe(0);
  });

  it('a bookmark read and done in its module: gone', async () => {
    const repo = createCollectionRepo(bookmarks, 'item');
    const x = await repo.create({
      title: 'Artikel lesen',
      url: 'https://example.org/a',
      inPlan: true,
    });
    await lay(`bookmarks:${x.id}`);
    const listed = await keyOfNext();
    await repo.remove(x.id);
    expect(listed === undefined || listed === `bookmarks:${x.id}`).toBe(true);
    expect((await planToday())?.rows).toBe(0);
  });

  it('an occurrence key keeps today’s behaviour: a subscription’s deadline row stays while the run knows it', async () => {
    const key = 'subscriptions:s-gone:2026-11-09';
    await assignmentRepo.upsert(`${key}#0`, row(key));
    await knownByRun(key, 'Abo kündigen');
    expect((await planToday())?.next?.key).toBe(key);
  });
});

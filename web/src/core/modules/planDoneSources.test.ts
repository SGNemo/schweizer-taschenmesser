/**
 * Planner day room 5 („Geschafft“, CONCEPT-LINKS L2): the contract members `listDone(day)` and `onReopen(key)` as the
 * six sources implement them. Pinned per source: the local day boundary, what „Wieder öffnen“ restores and keeps, when
 * it must not write, that only ToDos, bookmarks and invoices have it, and that reading „Geschafft“ never writes.
 * Cross-module on purpose (six modules against one core contract), so it lives in core.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import type { PlannableSource } from '@/core/modules/types';
import { setSettings } from '@/core/settings/settings';
import { setNow, toDateString } from '@/core/time/now';
import bookmarksSource from '@/modules/bookmarks/plannable';
import { itemRepo } from '@/modules/bookmarks/repo';
import fitnessSource from '@/modules/fitness/plannable';
import { sessionRepo } from '@/modules/fitness/repo';
import habitsSource from '@/modules/habits/plannable';
import { goalRepo, setEntry } from '@/modules/habits/repo';
import { goalSchema } from '@/modules/habits/schema';
import invoicesSource from '@/modules/invoices/plannable';
import { invoiceRepo } from '@/modules/invoices/repo';
import routinesSource from '@/modules/routines/plannable';
import { routineRepo } from '@/modules/routines/repo';
import todosSource from '@/modules/todos/plannable';
import { taskRepo } from '@/modules/todos/repo';
import vaultSource from '@/modules/vault/plannable';

// D is a Monday; PREV = D-1, NEXT = D+1.
const D = '2026-11-09';
const PREV = '2026-11-08';
const NEXT = '2026-11-10';
const at = (day: string, hh: number, mm: number) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y!, m! - 1, d!, hh, mm).getTime();
};
/** The way's `doneAt` (living scenes, package 3): the ticked row's own time, a moment of the local day D. */
const onD = expect.toSatisfy(
  (ms: unknown) => typeof ms === 'number' && toDateString(new Date(ms)) === D,
);
/** Moves the clock; every write after it carries this time. */
const clock = (day: string, hh = 10, mm = 0) => setNow(() => at(day, hh, mm));

const TABLES = [
  'todos_task',
  'bookmarks_item',
  'invoices_invoice',
  'routines_routine',
  'fitness_session',
  'fitness_template',
  'habits_goal',
  'habits_entry',
  'finance_transaction',
  '_settings',
  '_meta',
];

/** Every row of the module tables, to compare before and after a read. */
const snapshot = async () => {
  const out: Record<string, unknown[]> = {};
  for (const t of TABLES) out[t] = await db.table(t).toArray();
  return JSON.stringify(out);
};
const keys = async (s: PlannableSource, day: string) =>
  ((await s.listDone!(day)) ?? []).map((d) => d.key).sort();

beforeEach(async () => {
  clock(D);
  for (const t of TABLES) await db.table(t).clear();
});
afterEach(() => setNow());

// ---------------------------------------------------------------------------------------------------------------- ToDos
describe('ToDos', () => {
  const base = { listId: 'inbox', done: false, priority: 1, order: 0 };
  const weekly = { freq: 'weekly', interval: 1 } as const;

  it('listed for the local day of `completedAt`: 23:59 on D is D, not D+1; D-1 is not D; subtasks never', async () => {
    const late = await taskRepo.create({ ...base, title: 'Spät' });
    const before = await taskRepo.create({ ...base, title: 'Gestern' });
    const parent = await taskRepo.create({ ...base, title: 'Eltern' });
    const sub = await taskRepo.create({ ...base, title: 'Teil', parentId: parent.id });
    clock(PREV, 23, 59);
    await todosSource.onDone!(before.id);
    clock(D, 23, 59);
    await todosSource.onDone!(late.id);
    await taskRepo.update(sub.id, { done: true, completedAt: at(D, 12, 0) });
    clock(NEXT, 9);
    expect(await keys(todosSource, D)).toEqual([late.id]);
    expect(await keys(todosSource, NEXT)).toEqual([]);
    expect(await keys(todosSource, PREV)).toEqual([before.id]);
    // the way picture's numbers (living scenes, package 3): when it was finished; no estimate, no minutes
    expect((await todosSource.listDone!(D))[0]).toEqual({
      key: late.id,
      title: 'Spät',
      doneAt: at(D, 23, 59),
    });
  });

  it('„Wieder öffnen“ unticks and keeps title, note, checklist, due date and priority; open stays unwritten', async () => {
    const task = await taskRepo.create({
      ...base,
      title: 'Formular',
      note: 'Seite 2 fehlt',
      checklist: [{ id: 'c1', text: 'Kopie', done: true }],
      dueDate: '2026-11-12',
      priority: 3,
    });
    await todosSource.onDone!(task.id);
    await todosSource.onReopen!(task.id);
    const after = await taskRepo.get(task.id);
    expect(after).toMatchObject({
      done: false,
      title: 'Formular',
      note: 'Seite 2 fehlt',
      checklist: [{ id: 'c1', text: 'Kopie', done: true }],
      dueDate: '2026-11-12',
      priority: 3,
    });
    expect(after!.completedAt).toBeUndefined();
    // Already open: nothing is written.
    const was = await snapshot();
    clock(D, 11);
    await todosSource.onReopen!(task.id);
    await todosSource.onReopen!('missing');
    expect(await snapshot()).toBe(was);
  });

  it('a series: an untouched next turn goes with the reopen; an edited open one marks `reopen: false`', async () => {
    const t = await taskRepo.create({ ...base, title: 'Müll', dueDate: D, recurrence: weekly });
    await todosSource.onDone!(t.id);
    const nextId = `${t.id}:2026-11-16`;
    expect(await taskRepo.get(nextId)).toBeDefined();
    expect((await todosSource.listDone!(D))[0]!.reopen).toBeUndefined();
    await todosSource.onReopen!(t.id);
    expect(await taskRepo.get(t.id)).toMatchObject({ done: false });
    expect(await taskRepo.get(nextId)).toBeUndefined();

    await todosSource.onDone!(t.id);
    clock(D, 11);
    await taskRepo.update(nextId, { note: 'Gelbe Tonne auch' });
    expect(await todosSource.listDone!(D)).toEqual([
      { key: t.id, title: 'Müll', reopen: false, doneAt: at(D, 10, 0) },
    ]);
    // Asked anyway: refused, the edited turn stays.
    await todosSource.onReopen!(t.id);
    expect(await taskRepo.get(t.id)).toMatchObject({ done: true });
    expect(await taskRepo.get(nextId)).toMatchObject({ note: 'Gelbe Tonne auch' });
  });
});

// ------------------------------------------------------------------------------------------------------------ Bookmarks
describe('bookmarks', () => {
  const create = (over: object) =>
    itemRepo.create({ title: 'x', kind: 'read', tags: [], done: false, started: false, ...over });

  it('listed by `doneOn`: 23:59 on D is D; D-1 is not D; let go and permanent links never', async () => {
    const late = await create({ title: 'Artikel', inPlan: true });
    const before = await create({ title: 'Buch', inPlan: true });
    clock(PREV, 23, 59);
    await bookmarksSource.onDone!(before.id);
    clock(D, 23, 59);
    await bookmarksSource.onDone!(late.id);
    await create({ title: 'Losgelassen', done: true, doneOn: D, letGoAt: D });
    await create({ title: 'Bahn', kind: 'link', done: true, doneOn: D });
    // Never offered to the plan („In den Plan“): not the plan's to list.
    await create({ title: 'Nie im Plan', done: true, doneOn: D });
    clock(NEXT, 9);
    expect(await keys(bookmarksSource, D)).toEqual([late.id]);
    expect(await keys(bookmarksSource, NEXT)).toEqual([]);
    expect(await keys(bookmarksSource, PREV)).toEqual([before.id]);
    expect((await bookmarksSource.listDone!(D))[0]!.title).toContain('Artikel');
  });

  it('„Wieder öffnen“ clears done and `doneOn`, keeps note, tags, url and price; open or let go: no write', async () => {
    const item = await create({
      title: 'Kopfhörer',
      kind: 'buy',
      note: 'Farbe grau',
      tags: ['technik'],
      url: 'https://example.com/k',
      priceCents: 12900,
    });
    await bookmarksSource.onDone!(item.id);
    await bookmarksSource.onReopen!(item.id);
    const after = await itemRepo.get(item.id);
    expect(after).toMatchObject({
      done: false,
      note: 'Farbe grau',
      tags: ['technik'],
      url: 'https://example.com/k',
      priceCents: 12900,
    });
    expect(after!.doneOn).toBeUndefined();
    await create({ title: 'Losgelassen', done: true, doneOn: D, letGoAt: D });
    const was = await snapshot();
    clock(D, 11);
    await bookmarksSource.onReopen!(item.id);
    for (const r of await itemRepo.active().toArray()) await bookmarksSource.onReopen!(r.id);
    expect(await snapshot()).toBe(was);
  });
});

// ------------------------------------------------------------------------------------------------------------- Invoices
describe('invoices', () => {
  const add = (over: object = {}) =>
    invoiceRepo.create({
      payee: 'Stadtwerke',
      amountMinor: 8990,
      dueDate: '2026-11-12',
      status: 'open',
      ...over,
    } as never);

  it('listed by `paidAt`: paid at 23:59 on D is D; D-1 is not D; nothing with „Im Plan zeigen“ off', async () => {
    const late = await add();
    const before = await add({ payee: 'Vermieter' });
    clock(PREV, 23, 59);
    await invoicesSource.onDone!(before.id);
    clock(D, 23, 59);
    await invoicesSource.onDone!(late.id);
    await add({ payee: 'Offen' });
    clock(NEXT, 9);
    expect(await keys(invoicesSource, D)).toEqual([late.id]);
    expect(await keys(invoicesSource, NEXT)).toEqual([]);
    expect(await keys(invoicesSource, PREV)).toEqual([before.id]);
    expect(await invoicesSource.listDone!(D)).toEqual([
      { key: late.id, title: 'Stadtwerke bezahlen', doneAt: onD },
    ]);
    await setSettings('module.invoices', { showInPlan: false });
    expect(await invoicesSource.listDone!(D)).toEqual([]);
  });

  it('„Wieder öffnen“ makes it open and keeps payee, amount, note and IBAN; open stays unwritten', async () => {
    const inv = await add({ note: 'Abschlag', iban: 'DE02120300000000202051' });
    await invoicesSource.onDone!(inv.id);
    await invoicesSource.onReopen!(inv.id);
    const after = await invoiceRepo.get(inv.id);
    expect(after).toMatchObject({
      status: 'open',
      payee: 'Stadtwerke',
      amountMinor: 8990,
      note: 'Abschlag',
      iban: 'DE02120300000000202051',
    });
    expect(after!.paidAt).toBeUndefined();
    const was = await snapshot();
    clock(D, 11);
    await invoicesSource.onReopen!(inv.id);
    await invoicesSource.onReopen!('missing');
    expect(await snapshot()).toBe(was);
  });

  it('with part payments: `reopen: false`, and `onReopen` writes nothing (stays paid)', async () => {
    const inv = await add({
      status: 'paid',
      paidAt: D,
      payments: [{ id: 'p1', date: '2026-11-02', amountMinor: 4000 }],
    });
    expect(await invoicesSource.listDone!(D)).toEqual([
      { key: inv.id, title: 'Stadtwerke bezahlen', reopen: false, doneAt: onD },
    ]);
    const was = await snapshot();
    clock(D, 11);
    await invoicesSource.onReopen!(inv.id);
    expect(await snapshot()).toBe(was);
    expect((await invoiceRepo.get(inv.id))!.status).toBe('paid');
  });

  it('a repeating one: an untouched successor goes with the reopen; an edited one blocks it', async () => {
    const inv = await add({ repeat: 'monthly' });
    await invoicesSource.onDone!(inv.id);
    const successor = () =>
      invoiceRepo
        .active()
        .toArray()
        .then((all) => all.filter((i) => i.repeatOf === inv.id));
    expect(await successor()).toHaveLength(1);
    expect((await invoicesSource.listDone!(D))[0]!.reopen).toBeUndefined();
    await invoicesSource.onReopen!(inv.id);
    expect((await invoiceRepo.get(inv.id))!.status).toBe('open');
    expect(await successor()).toHaveLength(0);

    await invoicesSource.onDone!(inv.id);
    const [next] = await successor();
    clock(D, 11);
    await invoiceRepo.update(next!.id, { note: 'Neuer Abschlag' });
    expect((await invoicesSource.listDone!(D))[0]!.reopen).toBe(false);
    const was = await snapshot();
    clock(D, 12);
    await invoicesSource.onReopen!(inv.id);
    expect(await snapshot()).toBe(was);
    expect((await invoiceRepo.get(inv.id))!.status).toBe('paid');
  });
});

// ------------------------------------------------------------------------------------------------------------- Routines
describe('routines', () => {
  const weekly = { freq: 'weekly' as const, interval: 1 };
  const add = (name: string, over: object = {}) =>
    routineRepo.create({
      name,
      repeat: weekly,
      startDate: PREV,
      dueDate: PREV,
      people: [],
      turn: 0,
      ...over,
    });

  it('listed by `lastDoneOn` as `<id>:<day>`; 23:59 on D is D; D-1 is not D; `planner: false` never', async () => {
    const late = await add('Bad putzen');
    const before = await add('Flur wischen');
    await add('Aus dem Plan', { planner: false, lastDoneOn: D });
    clock(PREV, 23, 59);
    await routinesSource.onDone!(`${before.id}:${PREV}`);
    clock(D, 23, 59);
    await routinesSource.onDone!(`${late.id}:${PREV}`);
    clock(NEXT, 9);
    expect(await routinesSource.listDone!(D)).toEqual([
      { key: `${late.id}:${D}`, entityId: late.id, title: 'Bad putzen', doneAt: onD },
    ]);
    expect(await keys(routinesSource, NEXT)).toEqual([]);
    expect(await keys(routinesSource, PREV)).toEqual([`${before.id}:${PREV}`]);
  });
});

// -------------------------------------------------------------------------------------------------------------- Fitness
describe('fitness', () => {
  it('lists the sessions logged on the day, never a planned one; D-1 is not D', async () => {
    const planned = await sessionRepo.create({
      date: D,
      title: 'Laufen',
      exercises: [],
      planned: true,
    });
    clock(D, 23, 59);
    await fitnessSource.onDone!(planned.id);
    const before = await sessionRepo.create({ date: PREV, title: 'Rudern', exercises: [] });
    await sessionRepo.create({ date: D, title: 'Geplant', exercises: [], planned: true });
    clock(NEXT, 9);
    expect(await fitnessSource.listDone!(D)).toEqual([
      { key: planned.id, title: 'Training: Laufen', doneAt: onD },
    ]);
    expect(await keys(fitnessSource, NEXT)).toEqual([]);
    expect(await keys(fitnessSource, PREV)).toEqual([before.id]);
  });
});

// --------------------------------------------------------------------------------------------------------------- Habits
describe('habits', () => {
  const goal = (over: object = {}) =>
    goalRepo.create(goalSchema.parse({ name: 'Spazieren', ...over }));

  it('lists goals in the plan whose day target was reached, as `<id>:<day>`; not archived, not off-plan', async () => {
    const walk = await goal({ planner: true });
    const water = await goal({ name: 'Wasser', kind: 'count', target: 8, planner: true });
    const hidden = await goal({ name: 'Lesen' });
    const old = await goal({ name: 'Alt', planner: true, archived: true });
    await setEntry(walk.id, D, { count: 1 });
    await setEntry(water.id, D, { count: 7 }); // below target
    await setEntry(water.id, PREV, { count: 8 });
    await setEntry(hidden.id, D, { count: 1 });
    await setEntry(old.id, D, { count: 1 });
    expect(await habitsSource.listDone!(D)).toEqual([
      { key: `${walk.id}:${D}`, entityId: walk.id, title: 'Spazieren', doneAt: onD },
    ]);
    expect(await keys(habitsSource, NEXT)).toEqual([]);
    expect(await keys(habitsSource, PREV)).toEqual([`${water.id}:${PREV}`]);
  });
});

// ------------------------------------------------------------------------------------------------------ Across sources
describe('across sources', () => {
  it('only ToDos, bookmarks and invoices can reopen; the vault has no „Geschafft“', () => {
    expect(todosSource.onReopen).toBeDefined();
    expect(bookmarksSource.onReopen).toBeDefined();
    expect(invoicesSource.onReopen).toBeDefined();
    expect(routinesSource.onReopen).toBeUndefined();
    expect(fitnessSource.onReopen).toBeUndefined();
    expect(habitsSource.onReopen).toBeUndefined();
    expect(vaultSource.listDone).toBeUndefined();
    expect(vaultSource.onReopen).toBeUndefined();
  });

  it('reading „Geschafft“ writes nothing in any source', async () => {
    const task = await taskRepo.create({
      listId: 'inbox',
      done: false,
      priority: 1,
      order: 0,
      title: 'A',
    });
    await todosSource.onDone!(task.id);
    const bm = await itemRepo.create({
      title: 'B',
      kind: 'read',
      tags: [],
      done: false,
      started: false,
      inPlan: true,
    });
    await bookmarksSource.onDone!(bm.id);
    const inv = await invoiceRepo.create({
      payee: 'C',
      amountMinor: 100,
      dueDate: D,
      status: 'open',
      repeat: 'monthly',
    } as never);
    await invoicesSource.onDone!(inv.id);
    await routineRepo.create({
      name: 'R',
      repeat: { freq: 'weekly', interval: 1 },
      startDate: D,
      dueDate: NEXT,
      people: [],
      turn: 0,
      lastDoneOn: D,
    });
    await sessionRepo.create({ date: D, exercises: [] });
    const g = await goalRepo.create(goalSchema.parse({ name: 'H', planner: true }));
    await setEntry(g.id, D, { count: 1 });
    clock(NEXT, 9);
    const was = await snapshot();
    const sources = [
      todosSource,
      bookmarksSource,
      invoicesSource,
      routinesSource,
      fitnessSource,
      habitsSource,
    ];
    for (const s of sources) {
      expect(await s.listDone!(D)).toHaveLength(1);
      await s.listDone!(PREV);
    }
    expect(await snapshot()).toBe(was);
  });
});

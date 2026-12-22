import { beforeEach, expect, it } from 'vitest';
import { z } from 'zod';
import { db } from '@/core/db/db';
import { createRepo } from '@/core/db/repo';
import { deleteGoal } from '@/modules/budgets/repo';
import { deletePerson } from '@/modules/people/repo';
import { deleteList, deleteTask } from '@/modules/todos/repo';
import { listTrash, purgeEntry, restoreEntry } from './trash';

// QA round 4, X06: an account (with all its bookings), a booking, a habit (with its history) and a
// time entry were gone for good once the "Rückgängig" toast had passed.
const accounts = createRepo('finance_account', z.looseObject({}));
const bookings = createRepo('finance_transaction', z.looseObject({}));
const goals = createRepo('habits_goal', z.looseObject({}));
const entries = createRepo('habits_entry', z.looseObject({}));
const sessions = createRepo('timetrack_session', z.looseObject({}));
const lists = createRepo('todos_list', z.looseObject({}));
const tasks = createRepo('todos_task', z.looseObject({}));
const savings = createRepo('budgets_goal', z.looseObject({}));
const deposits = createRepo('budgets_deposit', z.looseObject({}));
const persons = createRepo('people_person', z.looseObject({}));
const gifts = createRepo('people_gift', z.looseObject({}));

beforeEach(async () => {
  for (const t of [
    'finance_account',
    'finance_transaction',
    'habits_goal',
    'habits_entry',
    'timetrack_session',
    'todos_list',
    'todos_task',
    'budgets_goal',
    'budgets_deposit',
    'people_person',
    'people_gift',
    '_outbox',
    '_meta',
    '_settings',
  ])
    await db.table(t).clear();
});

it('a deleted account is listed once and brings its bookings back', async () => {
  const cash = await accounts.create({ name: 'Bargeld' });
  const tx = await bookings.create({ accountId: cash.id, payee: 'Bäcker', amountMinor: 350 });
  await bookings.create({ accountId: cash.id, payee: 'Kiosk', amountMinor: 200 });
  await bookings.removeMany((await bookings.active().toArray()).map((b) => b.id));
  await accounts.remove(cash.id);

  const listed = await listTrash();
  expect(listed.map((e) => [e.title, e.kind])).toEqual([['Bargeld', 'account']]);
  await restoreEntry(listed[0]!);
  expect((await bookings.active().toArray()).map((b) => b.payee).sort()).toEqual([
    'Bäcker',
    'Kiosk',
  ]);
  expect(await bookings.get(tx.id)).toBeDefined();
});

it('lists a single deleted booking, but not imported ones', async () => {
  const main = await accounts.create({ name: 'Girokonto' });
  const own = await bookings.create({ accountId: main.id, payee: 'Miete', amountMinor: 90000 });
  await bookings.create(
    { accountId: main.id, payee: 'Bank', amountMinor: 100 },
    { id: 'imp-b1-0' },
  );
  await bookings.removeMany([own.id, 'imp-b1-0']);
  expect((await listTrash()).map((e) => [e.title, e.kind])).toEqual([['Miete', 'booking']]);
});

it('a deleted habit comes back with its history; a time entry is listed', async () => {
  const goal = await goals.create({ name: 'Wasser trinken' });
  const day = await entries.create({ goalId: goal.id, date: '2026-11-04', count: 3 });
  await entries.removeMany([day.id]);
  await goals.remove(goal.id);
  const s = await sessions.create({ date: '2026-11-05', startTime: '08:00', note: 'Doku' });
  await sessions.remove(s.id);

  const listed = await listTrash();
  expect(listed.map((e) => [e.title, e.kind]).sort()).toEqual([
    ['Doku', 'session'],
    ['Wasser trinken', 'habit'],
  ]);
  await restoreEntry(listed.find((e) => e.kind === 'habit')!);
  expect(await entries.get(day.id)).toBeDefined();
});

it('a deleted transfer is listed once and comes back as a pair', async () => {
  const a = await accounts.create({ name: 'Giro' });
  const b = await accounts.create({ name: 'Spar' });
  const out = await bookings.create({
    accountId: a.id,
    payee: 'Umbuchung',
    amountMinor: 5000,
    transferId: 't1',
  });
  const into = await bookings.create({
    accountId: b.id,
    payee: 'Umbuchung',
    amountMinor: 5000,
    transferId: 't1',
  });
  await bookings.removeMany([out.id, into.id]);

  const listed = await listTrash();
  expect(listed.map((e) => e.kind)).toEqual(['booking']);
  await restoreEntry(listed[0]!);
  expect((await bookings.active().toArray()).map((x) => x.id).sort()).toEqual(
    [out.id, into.id].sort(),
  );
});

it('removing a deleted transfer for good removes both halves', async () => {
  const a = await accounts.create({ name: 'Giro' });
  const b = await accounts.create({ name: 'Spar' });
  const out = await bookings.create({
    accountId: a.id,
    payee: 'Umbuchung',
    amountMinor: 5000,
    transferId: 't2',
  });
  const into = await bookings.create({
    accountId: b.id,
    payee: 'Umbuchung',
    amountMinor: 5000,
    transferId: 't2',
  });
  await bookings.removeMany([out.id, into.id]);
  const [entry] = await listTrash();
  expect(await purgeEntry(entry!)).toBe(true);
  expect(await listTrash()).toEqual([]);
});

it('a deleted savings goal comes back with what was saved', async () => {
  const goal = await savings.create({ name: 'Urlaub', targetMinor: 100_000 });
  const deposit = await deposits.create({ goalId: goal.id, amountMinor: 5000 });
  await deleteGoal(goal.id);
  const listed = await listTrash();
  expect(listed.map((e) => [e.title, e.kind])).toEqual([['Urlaub', 'goal']]);
  await restoreEntry(listed[0]!);
  expect(await deposits.get(deposit.id)).toBeDefined();
});

it('a deleted person is one entry and comes back with their gifts', async () => {
  const person = await persons.create({ name: 'Mia' });
  const gift = await gifts.create({ personId: person.id, title: 'Buch' });
  await deletePerson(person.id);
  const listed = await listTrash();
  expect(listed.map((e) => [e.title, e.kind])).toEqual([['Mia', 'person']]);
  await restoreEntry(listed[0]!);
  expect(await gifts.get(gift.id)).toBeDefined();
});

it('a deleted ToDo is one entry and comes back with its subtasks', async () => {
  const list = await lists.create({ name: 'Privat' });
  const task = await tasks.create({ listId: list.id, title: 'Umzug' });
  const subs = [];
  for (const title of ['Kisten', 'Wagen'])
    subs.push(await tasks.create({ listId: list.id, parentId: task.id, title }));
  await deleteTask(task.id);
  const listed = await listTrash();
  expect(listed.map((e) => [e.title, e.kind])).toEqual([['Umzug', 'todo']]);
  await restoreEntry(listed[0]!);
  for (const s of subs) expect(await tasks.get(s.id)).toBeDefined();
  // A subtask deleted on its own is still offered on its own.
  await tasks.remove(subs[0]!.id);
  expect((await listTrash()).map((e) => e.title)).toEqual(['Kisten']);
});

it('a deleted ToDo list is one entry and comes back with its ToDos', async () => {
  const list = await lists.create({ name: 'Garten' });
  const task = await tasks.create({ listId: list.id, title: 'Hecke' });
  const sub = await tasks.create({ listId: list.id, parentId: task.id, title: 'Schere' });
  await deleteList(list.id);
  const listed = await listTrash();
  expect(listed.map((e) => [e.title, e.kind])).toEqual([['Garten', 'list']]);
  await restoreEntry(listed[0]!);
  expect((await tasks.active().toArray()).map((x) => x.id).sort()).toEqual(
    [task.id, sub.id].sort(),
  );
});

it('removing a deleted account for good takes its deleted bookings along, not those of others', async () => {
  const main = await accounts.create({ name: 'Girokonto' });
  const other = await accounts.create({ name: 'Bar' });
  const row = (accountId: string) => ({ accountId, payee: 'Miete', amountMinor: 1 });
  const a = await bookings.create(row(main.id));
  const imported = await bookings.create(row(main.id), { id: 'imp-b9-0' });
  const b = await bookings.create(row(other.id));
  await bookings.removeMany([a.id, imported.id, b.id]);
  await accounts.remove(main.id);
  const entry = (await listTrash()).find((e) => e.kind === 'account')!;
  expect(await purgeEntry(entry)).toBe(true);
  expect(await accounts.table.get(main.id)).toBeUndefined();
  expect(await bookings.table.toCollection().primaryKeys()).toEqual([b.id]);
});

it('subtasks of a ToDo in a deleted list go for good at every depth', async () => {
  const list = createRepo('todos_list', z.looseObject({}), db);
  const task = createRepo('todos_task', z.looseObject({}), db);
  await db.table('todos_list').clear();
  await db.table('todos_task').clear();
  const l = await list.create({ name: 'Umzug' });
  const t1 = await task.create({ title: 'a', listId: l.id });
  const t2 = await task.create({ title: 'b', listId: 'elsewhere', parentId: t1.id });
  const t3 = await task.create({ title: 'c', listId: 'elsewhere', parentId: t2.id });
  await task.removeMany([t1.id, t2.id, t3.id]);
  await list.remove(l.id);
  expect(await purgeEntry({ table: 'todos_list', id: l.id })).toBe(true);
  expect(await task.table.count()).toBe(0);
});

it('places, routes, routines, workouts, meals and feeds are listed', async () => {
  const rows: [string, Record<string, unknown>, string][] = [
    ['maps_place', { name: 'Zuhause' }, 'Zuhause'],
    ['maps_route', { name: 'Zur Arbeit' }, 'Zur Arbeit'],
    ['routines_routine', { name: 'Bad putzen' }, 'Bad putzen'],
    ['fitness_session', { date: '2026-11-04' }, '4. Nov. 2026'],
    ['fitness_template', { title: 'Oberkörper' }, 'Oberkörper'],
    ['fitness_meal', { text: 'Müsli', date: '2026-11-04' }, 'Müsli'],
    ['feeds_feed', { title: 'Heise' }, 'Heise'],
  ];
  for (const [table, data, title] of rows) {
    const repo = createRepo(table, z.looseObject({}), db);
    await repo.remove((await repo.create(data)).id);
    const entry = (await listTrash()).find((e) => e.table === table)!;
    expect(entry.title).toBe(title);
    await restoreEntry(entry);
    expect(await repo.active().count()).toBe(1);
    await db.table(table).clear();
  }
});

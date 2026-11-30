/**
 * Planner day room 4 (CONCEPT-LINKS L7): `planToday` – today's room as the „Heute“ card reads it. The next step may be
 * an invoice or a routine chosen „Als Nächstes“; routines count apart; a finished thing is gone; nothing is written.
 * Monday 2026-11-09, invented data.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { createCollectionRepo } from '@/core/db/repo';
import { getManifest } from '@/core/modules/registry';
import { setNow } from '@/core/time/now';
import { assignmentRepo, itemRepo } from '../repo';
import { setManifestsForTests } from '../services';
import planToday from '../today';

const TODAY = '2026-11-09';
const todos = getManifest('todos')!;
const invoices = getManifest('invoices')!;
const routines = getManifest('routines')!;
const taskRepo = createCollectionRepo(todos, 'task');
const invoiceRepo = createCollectionRepo(invoices, 'invoice');
const routineRepo = createCollectionRepo(routines, 'routine');

async function lay(key: string, order: number) {
  await assignmentRepo.upsert(`${key}#0`, {
    itemKey: key,
    k: 0,
    of: 1,
    date: TODAY,
    minutes: 15,
    order,
    reason: 'new',
  });
}

let ids: Record<string, string> = {};
beforeEach(async () => {
  setNow(() => new Date(2026, 10, 9, 10, 0).getTime());
  for (const t of db.tables) await t.clear();
  setManifestsForTests(async () => [todos, invoices, routines]);
  const steuer = await taskRepo.create({
    listId: 'inbox',
    title: 'Steuer sortieren',
    done: false,
    priority: 0,
    order: 0,
  });
  const strom = await invoiceRepo.create({
    payee: 'Stadtwerke Beispiel',
    amountMinor: 8000,
    dueDate: '2026-11-10',
    status: 'open',
  });
  const r = await routineRepo.create({
    name: 'Lüften',
    repeat: { freq: 'daily', interval: 1 },
    startDate: '2026-11-01',
    dueDate: TODAY,
    people: [],
    turn: 0,
    minutes: 10,
  });
  ids = { steuer: steuer.id, strom: strom.id, routine: r.id };
  await lay(`invoices:${strom.id}`, 0);
  await lay(`todos:${steuer.id}`, 1);
  // A ToDo without a date of its own is listed while its plan item asks for it (as laying it writes).
  await itemRepo.upsert(`todos:${steuer.id}`, {
    source: { module: 'todos', id: steuer.id },
    order: 1,
  });
});
afterEach(() => {
  setNow();
  setManifestsForTests(undefined);
});

const tables = async () =>
  Object.fromEntries(await Promise.all(db.tables.map(async (t) => [t.name, await t.count()])));

describe('planToday', () => {
  it('names the room’s next step (an invoice may lead), counts the rows and the open routines; writes nothing', async () => {
    const before = await tables();
    const p = await planToday();
    expect(p).toEqual({
      next: { key: `invoices:${ids.strom}`, title: 'Stadtwerke Beispiel bezahlen' },
      rows: 2,
      routinesOpen: 1,
    });
    expect(await tables()).toEqual(before);
  });

  it('a routine chosen „Als Nächstes“ is the next step; it leaves the routines count', async () => {
    const key = `routines:${ids.routine}:${TODAY}`;
    await itemRepo.upsert(key, {
      source: { module: 'routines', id: `${ids.routine}:${TODAY}` },
      asThing: TODAY,
      order: 0,
    });
    const p = await planToday();
    expect(p?.next).toEqual({ key, title: 'Lüften' });
    expect(p?.routinesOpen).toBe(0);
  });

  it('a thing finished in its module is gone at once', async () => {
    await invoiceRepo.update(ids.strom!, { status: 'paid', paidAt: TODAY });
    const p = await planToday();
    expect(p?.next?.key).toBe(`todos:${ids.steuer}`);
    expect(p?.rows).toBe(1);
  });
});

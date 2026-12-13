/** „In Vorräte übernehmen“: only what the pantry acknowledged leaves the list. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { bus } from '@/core/events';
import { itemRepo, itemsOf, listRepo } from '../repo';
import { moveToPantry } from '../services';

const offs: (() => void)[] = [];

beforeEach(async () => {
  for (const t of ['lists_list', 'lists_item']) await db.table(t).clear();
  await listRepo.create({ name: 'Einkauf', kind: 'shopping', order: 0 }, { id: 's' });
});
afterEach(() => offs.splice(0).forEach((off) => off()));

const bought = async () => {
  await itemRepo.create({ listId: 's', name: 'Milch', quantity: '2', done: true, order: 0 });
  await itemRepo.create({ listId: 's', name: 'Brot', done: true, order: 1 });
  await itemRepo.create({ listId: 's', name: 'Eier', done: true, recurring: true, order: 2 });
  return itemsOf('s');
};

describe('moveToPantry', () => {
  it('clears nothing when nobody takes the goods', async () => {
    const items = await bought();
    expect(await moveToPantry(items)).toEqual({ moved: 0, kept: 3 });
    expect((await itemsOf('s')).map((i) => [i.name, i.done])).toEqual([
      ['Milch', true],
      ['Brot', true],
      ['Eier', true],
    ]);
  });

  it('clears only acknowledged entries; a failed or silent one stays ticked', async () => {
    const seen: { name: string; quantity?: string }[] = [];
    offs.push(
      bus.on('pantry.restock', (req) => {
        seen.push({ name: req.name, ...(req.quantity ? { quantity: req.quantity } : {}) });
        if (req.name === 'Brot') throw new Error('write failed');
        req.ack();
      }),
    );
    const items = await bought();
    expect(await moveToPantry(items)).toEqual({ moved: 2, kept: 1 });
    expect(seen).toEqual([{ name: 'Milch', quantity: '2' }, { name: 'Brot' }, { name: 'Eier' }]);
    // Milch removed, Brot kept (no ack), Eier recurring: unticked, back for the next trip.
    expect((await itemsOf('s')).map((i) => [i.name, i.done])).toEqual([
      ['Eier', false],
      ['Brot', true],
    ]);
  });

  it('leaves an entry ticked after the snapshot alone', async () => {
    offs.push(bus.on('pantry.restock', (req) => req.ack()));
    const items = await bought();
    const late = await itemRepo.create({ listId: 's', name: 'Käse', done: true, order: 3 });
    expect(await moveToPantry(items)).toEqual({ moved: 3, kept: 0 });
    expect((await itemsOf('s')).map((i) => i.id)).toContain(late.id);
  });
});

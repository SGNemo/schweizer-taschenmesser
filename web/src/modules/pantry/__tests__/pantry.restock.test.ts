import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { restockAmount } from '../logic';
import { changeCount, itemRepo } from '../repo';
import start, { restock } from '../services';
import { bus } from '@/core/events';

beforeEach(async () => {
  await db.table('pantry_item').clear();
});

describe('restockAmount: a bought quantity in the stock unit', () => {
  it('counts plain numbers and piece words as pieces', () => {
    expect(restockAmount('3', undefined)).toBe(3);
    expect(restockAmount('2 Packungen', undefined)).toBe(2);
    expect(restockAmount('2x', 'Dose')).toBe(2);
    expect(restockAmount(undefined, undefined)).toBe(1);
    expect(restockAmount('0', undefined)).toBe(1);
    expect(restockAmount('etwas', undefined)).toBe(1);
  });

  it('adds a weight or volume to a stock counted in that unit, converting g/kg and ml/l', () => {
    expect(restockAmount('500 g', 'g')).toBe(500);
    expect(restockAmount('500g', 'G')).toBe(500);
    expect(restockAmount('1,5 kg', 'g')).toBe(1500);
    expect(restockAmount('2 l', 'ml')).toBe(2000);
    expect(restockAmount('20 kg', 'g')).toBe(9999);
    // Counts are whole numbers: into a larger unit it rounds, to at least 1.
    expect(restockAmount('250 g', 'kg')).toBe(1);
    expect(restockAmount('1,5 kg', 'kg')).toBe(2);
  });

  it('counts anything that does not fit the stock unit as one pack', () => {
    expect(restockAmount('500 g', undefined)).toBe(1);
    expect(restockAmount('500 g', 'l')).toBe(1);
    expect(restockAmount('3', 'g')).toBe(1);
    expect(restockAmount('2 Packungen', 'ml')).toBe(1);
  });
});

describe('bought goods go to the pantry', () => {
  it('adds to the item of the same name (ignoring case) and creates unknown ones', async () => {
    await itemRepo.create({ name: 'Milch', place: 'fridge', count: 1 });
    await restock({ name: 'milch', quantity: '2' });
    await restock({ name: 'Reis' });
    const items = (await itemRepo.active().toArray()).sort((a, b) => a.name.localeCompare(b.name));
    expect(items.map((i) => [i.name, i.count, i.place])).toEqual([
      ['Milch', 3, 'fridge'],
      ['Reis', 1, 'pantry'],
    ]);
  });

  it('respects the unit: "500 g" adds 500 to flour in g and one pack to flour in pieces', async () => {
    const grams = await itemRepo.create({ name: 'Mehl', place: 'pantry', count: 200, unit: 'g' });
    await restock({ name: 'Mehl', quantity: '500 g' });
    expect((await itemRepo.get(grams.id))?.count).toBe(700);

    const packs = await itemRepo.create({ name: 'Zucker', place: 'pantry', count: 1 });
    await restock({ name: 'Zucker', quantity: '500 g' });
    expect((await itemRepo.get(packs.id))?.count).toBe(2);

    // An unknown name starts counting pieces: one pack.
    await restock({ name: 'Linsen', quantity: '250 g' });
    const lentils = (await itemRepo.active().toArray()).find((i) => i.name === 'Linsen');
    expect([lentils?.count, lentils?.unit]).toEqual([1, undefined]);
  });
});

describe('changeCount: + and − are atomic', () => {
  it('counts every one of several quick taps and stays within 0…9999', async () => {
    const item = await itemRepo.create({ name: 'Eier', place: 'fridge', count: 5 });
    await Promise.all([
      changeCount(item.id, -1),
      changeCount(item.id, -1),
      changeCount(item.id, 1),
    ]);
    expect((await itemRepo.get(item.id))?.count).toBe(4);

    expect(await changeCount(item.id, -10)).toEqual({ before: 4, after: 0 });
    await itemRepo.update(item.id, { count: 9999 });
    expect(await changeCount(item.id, 1)).toEqual({ before: 9999, after: 9999 });
  });
});

describe('the pantry.restock handler', () => {
  it('acknowledges once the goods are stored, never for a blank name', async () => {
    const stop = start();
    try {
      const acked: string[] = [];
      for (const name of ['Mehl', '  '])
        await bus.emit('pantry.restock', { name, ack: () => acked.push(name) });
      expect(acked).toEqual(['Mehl']);
      expect((await itemRepo.active().toArray()).map((i) => i.name)).toEqual(['Mehl']);
    } finally {
      stop();
    }
  });
});

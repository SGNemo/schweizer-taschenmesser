import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { restockAmount } from '../logic';
import { changeCount, itemRepo } from '../repo';
import { restock } from '../services';

beforeEach(async () => {
  await db.table('pantry_item').clear();
});

describe('restockAmount: a bought quantity in the stock unit', () => {
  it('counts plain numbers and piece words as pieces', () => {
    expect(restockAmount('3', undefined)).toEqual({ count: 3 });
    expect(restockAmount('2 Packungen', undefined)).toEqual({ count: 2 });
    expect(restockAmount('2x', 'Dose')).toEqual({ count: 2 });
    expect(restockAmount(undefined, undefined)).toEqual({ count: 1 });
    expect(restockAmount('0', undefined)).toEqual({ count: 1 });
    expect(restockAmount('etwas', undefined)).toEqual({ count: 1 });
  });

  it('adds a weight or volume to a stock counted in that unit, converting g/kg and ml/l', () => {
    expect(restockAmount('500 g', 'g')).toEqual({ count: 500 });
    expect(restockAmount('500g', 'G')).toEqual({ count: 500 });
    expect(restockAmount('1,5 kg', 'g')).toEqual({ count: 1500 });
    expect(restockAmount('500 ml', 'l')).toEqual({ count: 1 });
    expect(restockAmount('2 l', 'ml')).toEqual({ count: 2000 });
    expect(restockAmount('20 kg', 'g')).toEqual({ count: 9999 });
  });

  it('counts a weight for a stock in pieces (or another unit) as one pack', () => {
    expect(restockAmount('500 g', undefined)).toEqual({ count: 1 });
    expect(restockAmount('500 g', 'l')).toEqual({ count: 1 });
  });

  it('gives a new item the weight or volume as its unit', () => {
    expect(restockAmount('500 g', undefined, true)).toEqual({ count: 500, unit: 'g' });
    expect(restockAmount('3', undefined, true)).toEqual({ count: 3 });
    expect(restockAmount('1 Packung', undefined, true)).toEqual({ count: 1 });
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

    await restock({ name: 'Linsen', quantity: '250 g' });
    const lentils = (await itemRepo.active().toArray()).find((i) => i.name === 'Linsen');
    expect([lentils?.count, lentils?.unit]).toEqual([250, 'g']);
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

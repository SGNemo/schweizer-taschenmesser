import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { bus, type EventMap } from '@/core/events';
import { KINDS } from '../schema';
import { itemRepo } from '../repo';
import start, { addRequested } from '../services';
import { setThinkLength } from '../thinkLength';
import { setNow } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';

beforeEach(async () => {
  await db.table('bookmarks_item').clear();
});

describe('bookmark.requested', () => {
  it('stores a link once and normalises it', async () => {
    await addRequested({ title: 'Ein Artikel', url: 'https://news.example.test/a' });
    await addRequested({ title: 'Ein Artikel', url: 'https://news.example.test/a' });
    await addRequested({ title: 'x', url: 'javascript:alert(1)' });
    const items = await itemRepo.active().toArray();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      title: 'Ein Artikel',
      url: 'https://news.example.test/a',
      kind: 'read',
    });
  });

  it('takes a known kind and tags from the request, and ignores an unknown kind', async () => {
    await addRequested({
      title: 'Ein Film',
      url: 'https://film.example.test/a',
      kind: 'watch',
      tags: [' Abend ', 'Abend', ''],
    });
    await addRequested({ title: 'Was', url: 'https://film.example.test/b', kind: 'bogus' });
    const items = await itemRepo.active().toArray();
    expect(items.find((i) => i.title === 'Ein Film')).toMatchObject({
      kind: 'watch',
      tags: ['Abend'],
    });
    expect(items.find((i) => i.title === 'Was')?.kind).toBe('read');
  });

  it('the event accepts every kind the module knows (buy, try included)', async () => {
    // Type-level: fails `typecheck` when the event's kind union lags behind KINDS.
    const kinds: NonNullable<EventMap['bookmark.requested']['kind']>[] = [...KINDS];
    await addRequested({ title: 'Kaufen', url: 'https://shop.example.test/a', kind: 'buy' });
    await addRequested({ title: 'Probieren', url: 'https://shop.example.test/b', kind: 'try' });
    const items = await itemRepo.active().toArray();
    expect(kinds).toContain('try');
    expect(items.find((i) => i.title === 'Kaufen')?.kind).toBe('buy');
    expect(items.find((i) => i.title === 'Probieren')?.kind).toBe('try');
  });

  it('is handled while the module service runs, and not after it stopped', async () => {
    const stop = start();
    await bus.emit('bookmark.requested', {
      title: 'Über den Bus',
      url: 'https://news.example.test/b',
    });
    expect((await itemRepo.active().toArray()).map((i) => i.title)).toEqual(['Über den Bus']);
    stop();
    await bus.emit('bookmark.requested', { title: 'Zu spät', url: 'https://news.example.test/c' });
    expect(await itemRepo.active().count()).toBe(1);
  });
});

describe('bookmark.requested and tracking parameters', () => {
  it('the same page with a tracking parameter is not stored twice', async () => {
    await addRequested({ title: 'Artikel', url: 'https://news.example.test/b' });
    await addRequested({ title: 'Artikel', url: 'http://www.news.example.test/b/?utm_source=x' });
    expect(await itemRepo.active().toArray()).toHaveLength(1);
  });
});

describe('bookmark.requested without a link (Bedenkzeit, finance & saving package 2)', () => {
  beforeEach(async () => {
    await db.table('_meta').clear();
    useUiStore.setState({ toasts: [] });
    setNow(() => new Date('2026-11-12T10:00:00').getTime());
  });
  afterEach(() => setNow());

  it('stores one thing to buy with its price and a Bedenkzeit of a week by default', async () => {
    await addRequested({ title: 'Kopfhörer', kind: 'buy', priceCents: 6000 });
    const items = await itemRepo.active().toArray();
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      title: 'Kopfhörer',
      kind: 'buy',
      priceCents: 6000,
      thinkUntil: '2026-11-19',
      done: false,
    });
    expect(items[0]!.url).toBeUndefined();
  });

  it('takes the last chosen length ("1 Monat")', async () => {
    await setThinkLength('month');
    await addRequested({ title: 'Fahrrad', kind: 'buy', priceCents: 75000 });
    expect((await itemRepo.active().toArray())[0]!.thinkUntil).toBe('2026-12-12');
  });

  it('a second request with the same title is the same item', async () => {
    await addRequested({ title: 'Kopfhörer', kind: 'buy', priceCents: 6000 });
    await addRequested({ title: ' kopfhörer ', kind: 'buy', priceCents: 6000 });
    expect(await itemRepo.active().count()).toBe(1);
  });

  it('shows the toast itself; its "Rückgängig" removes the item it created', async () => {
    await addRequested({ title: 'Kopfhörer', kind: 'buy', priceCents: 6000 });
    const toast = useUiStore.getState().toasts.at(-1)!;
    expect(toast.message).toBe('Auf der Bedenkzeit-Liste bis Do., 19. Nov.');
    expect(toast.lead?.label).toBe('Ansehen');
    // The toast names no amount: nothing to mask with "Werte ausblenden".
    expect(toast.message).not.toMatch(/€/);
    toast.action!.run();
    await vi.waitFor(async () => expect(await itemRepo.active().count()).toBe(0));
  });

  it('an empty title stores nothing', async () => {
    await addRequested({ title: '  ', kind: 'buy', priceCents: 6000 });
    expect(await itemRepo.active().count()).toBe(0);
  });
});

import { liveQuery } from 'dexie';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { getMeta } from '@/core/db/metaKv';
import type * as MetaKv from '@/core/db/metaKv';
import { collectAttention } from '@/core/modules/contributions';
import type { AttentionItem } from '@/core/modules/types';
import { setSettings } from '@/core/settings/settings';
import attention, { PRICE_HINTS_KEY, priceHintsSettled } from '../attention';
import manifest from '../manifest';
import { subscriptionRepo } from '../repo';

/** Order of events: the query's result and the writes to `_meta` (a write inside the query breaks it). */
const log: string[] = [];
vi.mock('@/core/db/metaKv', async (importOriginal) => {
  const real = await importOriginal<typeof MetaKv>();
  return {
    ...real,
    setMeta: vi.fn(async (...args: Parameters<typeof real.setMeta>) => {
      log.push('write');
      await real.setMeta(...args);
    }),
  };
});

const rise = (date: string, fromMinor = 1299, toMinor = 1499) => ({ date, fromMinor, toMinor });

async function add(history = [rise('2026-10-01')]) {
  return subscriptionRepo.create({
    name: 'Netflix',
    amountMinor: 1499,
    startDate: '2026-01-15',
    recurrence: { freq: 'monthly', interval: 1 },
    active: true,
    priceHistory: history,
  });
}

/** Like the overview: the source runs inside a Dexie liveQuery; resolves with the first result. */
function firstLiveResult(day: string): Promise<AttentionItem[]> {
  return new Promise((resolve, reject) => {
    const sub = liveQuery(async () => {
      const items = await collectAttention(day, [manifest]);
      // The end of the query: a write before this line ran inside it.
      log.push('result');
      return items;
    }).subscribe({
      next: (items) => {
        sub.unsubscribe();
        resolve(items);
      },
      error: reject,
    });
  });
}

afterEach(() => vi.restoreAllMocks());

beforeEach(async () => {
  await priceHintsSettled();
  log.length = 0;
  await db.table('subscriptions_subscription').clear();
  await db.table('_settings').clear();
  await db.table('_meta').delete(PRICE_HINTS_KEY);
});

describe('"Preis erhöht" under Jetzt wichtig', () => {
  it('is contributed by the module', () => {
    expect(manifest.contributions?.attention).toBeTypeOf('function');
  });

  it('announces a fresh rise calmly (not red) with old and new price', async () => {
    await add();
    const [item, ...rest] = await attention({ today: '2026-10-02' });
    expect(rest).toEqual([]);
    // Information, nothing to do today: the calm tone, and it folds on the overview (no `due`).
    expect(item).toMatchObject({ tone: 'warning', to: '/subscriptions' });
    expect(item!.due).toBeUndefined();
    expect(item!.foldSummary?.(2)).toBe('2 Abos mit neuem Preis');
    expect(item!.title).toContain('Netflix');
    expect(item!.title).toContain('14,99');
    expect(item!.title).toContain('12,99');
  });

  it('shows it for a few days from the first sight and then never again', async () => {
    await add();
    expect(await attention({ today: '2026-10-02' })).toHaveLength(1);
    await priceHintsSettled();
    expect(await attention({ today: '2026-10-03' })).toHaveLength(1);
    await priceHintsSettled();
    expect(await attention({ today: '2026-10-05' })).toHaveLength(0);
    // Later days never bring it back: the first sight is remembered on this device.
    expect(await attention({ today: '2026-10-20' })).toHaveLength(0);
  });

  it('does not announce an old rise when the app sees it for the first time', async () => {
    await add([rise('2026-05-01')]);
    expect(await attention({ today: '2026-10-02' })).toEqual([]);
  });

  it('ignores price cuts and subscriptions that are paused', async () => {
    await add([rise('2026-10-01', 1499, 1299)]);
    expect(await attention({ today: '2026-10-02' })).toEqual([]);
    await db.table('subscriptions_subscription').clear();
    const paused = await add();
    await subscriptionRepo.update(paused.id, { active: false });
    expect(await attention({ today: '2026-10-02' })).toEqual([]);
  });

  it('is off when the user switched it off', async () => {
    await add();
    await setSettings('module.subscriptions', { priceHint: false });
    expect(await attention({ today: '2026-10-02' })).toEqual([]);
  });

  it('announces only the newest rise', async () => {
    await add([rise('2026-09-20', 999, 1299), rise('2026-10-01')]);
    // Only the newest rise counts: one notice, not a flood.
    expect(await attention({ today: '2026-10-02' })).toHaveLength(1);
  });

  it('writes nothing inside the liveQuery of the overview: no console error, the first sight is remembered after', async () => {
    const errors = vi.spyOn(console, 'error');
    await add();
    const items = await firstLiveResult('2026-10-02');
    // QA 8 R4: a write inside the liveQuery threw ReadOnlyError and the whole source failed
    // ("[attention] source "subscriptions" failed"): the price notice never reached "Jetzt wichtig".
    expect(errors).not.toHaveBeenCalled();
    expect(items.map((i) => i.id)).toEqual([expect.stringMatching(/^subscriptions:price:/)]);
    await priceHintsSettled();
    // The first write comes after the query's end (the write may make the query run once more).
    expect(log.slice(0, 2)).toEqual(['result', 'write']);
    expect(Object.values((await getMeta<Record<string, string>>(PRICE_HINTS_KEY)) ?? {})).toEqual([
      '2026-10-02',
    ]);
  });
});

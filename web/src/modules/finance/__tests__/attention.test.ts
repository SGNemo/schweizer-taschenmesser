import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { formatMoney } from '@/core/money';
import { setSettings } from '@/core/settings/settings';
import { formatDay } from '@/core/time/dates';
import { setNow } from '@/core/time/now';
import { t } from '@/strings';
import attention from '../attention';
import { accountRepo, transactionRepo } from '../repo';

const TODAY = '2026-12-10';

/** A subscription row as the subscriptions module stores it (written directly: modules never import each other). */
const putSubscription = (id: string, over: Record<string, unknown> = {}) =>
  db.table('subscriptions_subscription').put({
    id,
    createdAt: 1,
    updatedAt: 1,
    deviceId: 'test',
    deletedAt: null,
    _f: {},
    name: 'Streaming Plus',
    amountMinor: 1299,
    recurrence: { freq: 'monthly', interval: 1 },
    startDate: '2026-01-15',
    active: true,
    ...over,
  });

let accountId = '';
const book = (date: string, amountMinor: number, payee = 'Streaming Plus') =>
  transactionRepo.create({ accountId, kind: 'expense', amountMinor, date, payee });

beforeEach(async () => {
  for (const name of [
    'finance_account',
    'finance_category',
    'finance_transaction',
    'subscriptions_subscription',
    '_settings',
  ])
    await db.table(name).clear();
  setNow(() => new Date(2026, 11, 10, 10, 0).getTime());
  accountId = (await accountRepo.create({ name: 'Giro', openingBalanceMinor: 0, order: 0 })).id;
});
afterEach(() => setNow());

describe('finance attention (subscription price hint)', () => {
  it('has nothing to say without subscriptions', async () => {
    expect(await attention({ today: TODAY })).toEqual([]);
  });

  it('has nothing to say while the price hint setting is off', async () => {
    await setSettings('module.subscriptions', { priceHint: false });
    await putSubscription('s1');
    await book('2026-10-15', 1499);
    await book('2026-11-15', 1499);
    expect(await attention({ today: TODAY })).toEqual([]);
  });

  it('has nothing to say when the bookings show the stored price', async () => {
    await putSubscription('s1');
    await book('2026-10-15', 1299);
    await book('2026-11-15', 1299);
    expect(await attention({ today: TODAY })).toEqual([]);
  });

  it('has nothing to say for a single odd booking or a lone new price', async () => {
    await putSubscription('s1');
    await book('2026-10-15', 1299);
    await book('2026-11-15', 1499);
    expect(await attention({ today: TODAY })).toEqual([]);
  });

  it('ignores bookings older than the 120-day window', async () => {
    await putSubscription('s1');
    await book('2026-06-01', 1499);
    await book('2026-07-01', 1499);
    expect(await attention({ today: TODAY })).toEqual([]);
  });

  it('offers one calm item for a changed price, linking to the subscription', async () => {
    await putSubscription('s1');
    await book('2026-10-15', 1499);
    await book('2026-11-15', 1499);
    const items = await attention({ today: TODAY });
    expect(items).toEqual([
      {
        id: 'finance:subscription-price:s1:1499',
        tone: 'warning',
        icon: 'repeat',
        foldSummary: t.attention.priceFold,
        title: t.finance.ext.subPrice.title('Streaming Plus', formatMoney(1299), formatMoney(1499)),
        detail: t.finance.ext.subPrice.detail(formatDay('2026-10-15', 'd. MMM')),
        to: '/subscriptions?open=s1&newprice=1499',
        rank: 2,
      },
    ]);
  });

  it('offers one item per changed subscription', async () => {
    await putSubscription('s1');
    await putSubscription('s2', { name: 'Musik Pro', amountMinor: 999 });
    for (const [payee, amount] of [
      ['Streaming Plus', 1499],
      ['Musik Pro', 1099],
    ] as const) {
      await book('2026-10-15', amount, payee);
      await book('2026-11-15', amount, payee);
    }
    const items = await attention({ today: TODAY });
    expect(items.map((i) => i.id).sort()).toEqual([
      'finance:subscription-price:s1:1499',
      'finance:subscription-price:s2:1099',
    ]);
  });
});

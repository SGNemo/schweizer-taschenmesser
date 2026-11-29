/** `transfer.requested` (hand-off 03 "Tests"): a Budgets deposit books its transfer once. Invented data. */
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { accountRepo, transactionRepo } from '../repo';
import { bookRequestedTransfer } from '../services';

const ask = (over: Partial<Parameters<typeof bookRequestedTransfer>[0]> = {}) =>
  bookRequestedTransfer({
    id: 'dep1',
    fromAccountId: 'giro',
    toAccountId: 'save',
    amountMinor: 15000,
    date: '2026-11-12',
    ...over,
  });
const halves = async () =>
  (await transactionRepo.active().toArray()).filter((x) => x.id.startsWith('trf-'));

beforeEach(async () => {
  for (const t of ['finance_account', 'finance_transaction']) await db.table(t).clear();
  await accountRepo.create({ name: 'Girokonto', openingBalanceMinor: 0, order: 0 }, { id: 'giro' });
  await accountRepo.create({ name: 'Sparkonto', openingBalanceMinor: 0, order: 1 }, { id: 'save' });
  await accountRepo.create(
    { name: 'Franken', openingBalanceMinor: 0, order: 2, currency: 'CHF' },
    { id: 'chf' },
  );
});

describe('transfer.requested', () => {
  it('twice → two bookings, once; both carry the transfer id and no category', async () => {
    await ask();
    await ask();
    const h = await halves();
    expect(h.map((x) => [x.id, x.accountId, x.kind, x.amountMinor]).sort()).toEqual([
      ['trf-dep1-in', 'save', 'income', 15000],
      ['trf-dep1-out', 'giro', 'expense', 15000],
    ]);
    expect(h.every((x) => x.transferId === 'dep1' && x.categoryId === undefined)).toBe(true);
  });

  it('a deleted half is not brought back', async () => {
    await ask();
    await transactionRepo.remove('trf-dep1-out');
    await transactionRepo.remove('trf-dep1-in');
    await ask();
    expect(await halves()).toEqual([]);
  });

  it('undo removes both', async () => {
    await ask();
    await ask({ undo: true });
    expect(await halves()).toEqual([]);
  });

  it('nothing for the same account, an unknown one or two currencies', async () => {
    await ask({ toAccountId: 'giro' });
    await ask({ id: 'dep2', toAccountId: 'gone' });
    await ask({ id: 'dep3', toAccountId: 'chf' });
    await ask({ id: 'dep4', amountMinor: 0 });
    expect(await halves()).toEqual([]);
  });
});

/** "Ist da" and the repeat service (handoff/01-free-card.md "Incomes, Ist da", "Tests"). Invented data. */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db, TaschenmesserDB } from '@/core/db/db';
import { getMeta } from '@/core/db/metaKv';
import { createRepo } from '@/core/db/repo';
import { bus } from '@/core/events';
import { setNow } from '@/core/time/now';
import { occurrenceId, PERIOD_REST_KEY, settleIncome, unsettleIncome } from '../income';
import { accountRepo, transactionRepo } from '../repo';
import { transactionSchema } from '../schema';
import { bookDueRepeats } from '../services';

const at = (d: string) => setNow(() => new Date(`${d}T10:00:00`).getTime());

beforeEach(async () => {
  at('2026-11-15');
  bus.clear();
  for (const t of [
    'finance_account',
    'finance_category',
    'finance_transaction',
    '_settings',
    '_meta',
  ])
    await db.table(t).clear();
  await accountRepo.create(
    { name: 'Girokonto', openingBalanceMinor: 21240 - 240000, order: 0, kind: 'checking' },
    { id: 'giro' },
  );
  // Salary on the 15th, October arrived; it is due today.
  await transactionRepo.create(
    {
      accountId: 'giro',
      kind: 'income',
      amountMinor: 240000,
      date: '2026-10-15',
      repeat: 'monthly',
      payee: 'Arbeitgeber',
    },
    { id: 'sal' },
  );
});

afterEach(() => setNow());

describe('the main income waits', () => {
  it('bookDueRepeats books the weekly income and the rent, not the main salary', async () => {
    await transactionRepo.create(
      {
        accountId: 'giro',
        kind: 'income',
        amountMinor: 12000,
        date: '2026-11-06',
        repeat: 'weekly',
        payee: 'Nebenjob',
      },
      { id: 'week' },
    );
    await transactionRepo.create(
      {
        accountId: 'giro',
        kind: 'expense',
        amountMinor: 65000,
        date: '2026-10-03',
        repeat: 'monthly',
        payee: 'Miete',
      },
      { id: 'rent' },
    );
    await bookDueRepeats();
    const ids = (await transactionRepo.active().toArray()).map((x) => x.id).sort();
    expect(ids).toContain('rep-week-2026-11-13');
    expect(ids).toContain('rep-rent-2026-11-03');
    expect(ids.some((id) => id.startsWith('rep-sal-'))).toBe(false);
  });
});

describe('main income in the main currency only', () => {
  it('a larger income in another currency never becomes the main income', async () => {
    await accountRepo.create(
      { name: 'Franken', openingBalanceMinor: 0, order: 1, kind: 'checking', currency: 'CHF' },
      { id: 'chf' },
    );
    await transactionRepo.create(
      {
        accountId: 'chf',
        kind: 'income',
        amountMinor: 300000,
        date: '2026-10-20',
        repeat: 'monthly',
        payee: 'Kunde',
      },
      { id: 'chfsal' },
    );
    at('2026-11-21');
    await bookDueRepeats();
    // The CHF series books itself; the euro salary waits.
    expect(await transactionRepo.get('rep-chfsal-2026-11-20')).toBeDefined();
    expect(await transactionRepo.get('rep-sal-2026-11-15')).toBeUndefined();
  });
});

describe('"Ist da"', () => {
  it('books once with the due date in the id, stores the period rest, and undo takes both back', async () => {
    const id = await settleIncome('sal', '2026-11-15', { amountMinor: 240000 });
    expect(id).toBe(occurrenceId('sal', '2026-11-15'));
    // Twice: still one record.
    await settleIncome('sal', '2026-11-15', { amountMinor: 240000 });
    const sal = (await transactionRepo.active().toArray()).filter(
      (x) => (x.repeatOf ?? x.id) === 'sal',
    );
    expect(sal.map((x) => x.id).sort()).toEqual(['rep-sal-2026-11-15', 'sal']);
    expect(sal.find((x) => x.id === 'sal')?.repeat).toBeUndefined();
    expect(sal.find((x) => x.id === 'rep-sal-2026-11-15')?.repeat).toBe('monthly');
    // What was there before the money came: 212,40 € (nothing else is planned here).
    expect(await getMeta(PERIOD_REST_KEY)).toMatchObject({ incomeId: id, minor: 21240 });

    await unsettleIncome('sal', '2026-11-15');
    expect(await transactionRepo.get('rep-sal-2026-11-15')).toBeUndefined();
    expect((await transactionRepo.get('sal'))?.repeat).toBe('monthly');
    expect(await getMeta(PERIOD_REST_KEY)).toBeUndefined();

    // Settled again after the undo: the tombstone comes back with the new amount.
    await settleIncome('sal', '2026-11-15', { amountMinor: 250000 });
    expect((await transactionRepo.get('rep-sal-2026-11-15'))?.amountMinor).toBe(250000);
  });

  it('a late settle books today, and the series goes on from the due date', async () => {
    at('2026-11-18');
    await settleIncome('sal', '2026-11-15', { amountMinor: 240000 });
    const rec = await transactionRepo.get('rep-sal-2026-11-15');
    expect(rec?.date).toBe('2026-11-18');
    // The repeat service still does not book the next one by itself.
    at('2026-12-16');
    await bookDueRepeats();
    expect(await transactionRepo.get('rep-sal-2026-12-15')).toBeUndefined();
  });

  it('two devices settle the same occurrence: one id, so sync keeps one record', async () => {
    const other = new TaschenmesserDB(`income-device-b-${Date.now()}`);
    await other.open();
    const repoB = createRepo('finance_transaction', transactionSchema, other);
    await repoB.create(
      {
        accountId: 'giro',
        kind: 'income',
        amountMinor: 240000,
        date: '2026-10-15',
        repeat: 'monthly',
        payee: 'Arbeitgeber',
      },
      { id: 'sal' },
    );
    const a = await settleIncome('sal', '2026-11-15', { amountMinor: 240000 });
    const b = await settleIncome(
      'sal',
      '2026-11-15',
      { amountMinor: 240000 },
      { repo: repoB, database: other, restMinor: 0 },
    );
    expect(a).toBe(b);
    expect(
      (await repoB.active().toArray()).filter((x) => x.id.startsWith('rep-sal-')),
    ).toHaveLength(1);
    other.close();
  });
});

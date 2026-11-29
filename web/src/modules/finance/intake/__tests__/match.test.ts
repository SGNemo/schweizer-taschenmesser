import { describe, expect, it } from 'vitest';
import type { BankTransaction } from '@/core/io/bank';
import type { Stored } from '@/core/db/types';
import type { Transaction } from '../../schema';
import { matchRows, type MatchInput, type MatchRow } from '../match';
import { occurrenceKeys, refOf } from '../bankRef';

// Invented data; bookings on Girokonto ("acc-g"); today 2026-11-12.
const ACC = 'acc-g';

function booking(
  id: string,
  t: Partial<Transaction> & { deletedAt?: number | null },
): Stored<Transaction> {
  const { deletedAt = null, ...data } = t;
  return {
    id,
    createdAt: 1,
    updatedAt: 1,
    deviceId: 'd',
    deletedAt,
    _f: {},
    accountId: ACC,
    kind: 'expense',
    amountMinor: 100,
    date: '2026-11-01',
    ...data,
  } as Stored<Transaction>;
}

function bank(
  date: string,
  amountMinor: number,
  payee: string,
  purpose = '',
  bankRef?: string,
): BankTransaction {
  return { date, amountMinor, currency: 'EUR', payee, purpose, ...(bankRef ? { bankRef } : {}) };
}

async function rowsOf(txs: BankTransaction[]): Promise<MatchRow[]> {
  const keys = occurrenceKeys(txs);
  return Promise.all(
    txs.map(async (tx, i) => ({ tx, key: keys[i]!.key, ref: await refOf(tx, keys[i]!.n) })),
  );
}

const salaryHead = booking('sal', {
  kind: 'income',
  amountMinor: 240000,
  date: '2026-11-01',
  payee: 'Arbeitgeber Beispiel GmbH',
  repeat: 'monthly',
});

async function match(bankRows: BankTransaction[], over: Partial<MatchInput> = {}) {
  return matchRows({
    rows: await rowsOf(bankRows),
    txs: [],
    accountId: ACC,
    charges: [],
    invoices: [],
    liveKeys: new Set(),
    ...over,
  });
}

describe('matchRows – the cases of CONCEPT-INTAKE §2, first fit wins', () => {
  it('1: the same reference, live → known', async () => {
    const r = await match([bank('2026-11-12', -1290, 'Bäckerei', '', '20261112-0042')], {
      txs: [booking('b1', { amountMinor: 1290, date: '2026-11-12', bankRef: '20261112-0042' })],
    });
    expect(r).toEqual([{ case: 1 }]);
  });

  it('1: deleted by the last undo → restored, the row goes through its case again (here 8)', async () => {
    const r = await match([bank('2026-11-12', -1290, 'Bäckerei', '', 'F-1')], {
      txs: [booking('imp-x-0', { amountMinor: 1290, bankRef: 'F-1', deletedAt: 5 })],
      lastUndone: { batchId: 'x', ids: ['imp-x-0'] },
    });
    expect(r).toEqual([{ case: 8, restoreId: 'imp-x-0' }]);
  });

  it('1: deleted otherwise (here or synced from another device) → shown unticked as deleted', async () => {
    const r = await match([bank('2026-11-12', -1290, 'Bäckerei', '', 'F-1')], {
      txs: [booking('imp-y-0', { amountMinor: 1290, bankRef: 'F-1', deletedAt: 5 })],
    });
    expect(r).toEqual([{ case: 1, deletedId: 'imp-y-0' }]);
  });

  it("2: today's key of an old booking, also for a row with a reference", async () => {
    const tx = bank('2026-11-03', -1299, 'STREAMLY', 'Abo 11/26', 'F-9');
    const [row] = await rowsOf([tx]);
    const r = await match([tx], { liveKeys: new Set([row!.key]) });
    expect(r).toEqual([{ case: 2 }]);
  });

  describe('3: the main income', () => {
    const main = { root: 'sal', due: '2026-12-01', head: salaryHead };
    it('early salary, not yet due, other amount within 10 % → settled without a question', async () => {
      const r = await match(
        [bank('2026-11-30', 239850, 'ARBEITGEBER BEISPIEL GMBH', 'LOHN 11/26')],
        {
          txs: [salaryHead],
          main,
        },
      );
      expect(r).toEqual([{ case: 3, root: 'sal', due: '2026-12-01', ask: false }]);
    });
    it('more than 10 % off (1.900,00) → the preview asks', async () => {
      const r = await match([bank('2026-11-30', 190000, 'ARBEITGEBER BEISPIEL GMBH')], { main });
      expect(r[0]).toMatchObject({ case: 3, ask: true });
    });
    it('an undone settle (tombstone of the occurrence) is restored, never doubled', async () => {
      const tomb = booking('rep-sal-2026-12-01', {
        kind: 'income',
        amountMinor: 240000,
        deletedAt: 3,
      });
      const r = await match([bank('2026-11-30', 240000, 'ARBEITGEBER BEISPIEL GMBH')], {
        main,
        txs: [salaryHead, tomb],
      });
      // `settleIncome` restores the tombstone itself (importLine.test.ts): still case 3.
      expect(r[0]).toMatchObject({ case: 3, due: '2026-12-01' });
    });
    it('more than five days away or without the payee word → not the salary', async () => {
      expect(
        (await match([bank('2026-11-24', 240000, 'ARBEITGEBER BEISPIEL GMBH')], { main }))[0]!.case,
      ).toBe(8);
      expect((await match([bank('2026-11-30', 240000, 'ANDERE FIRMA')], { main }))[0]!.case).toBe(
        8,
      );
    });
  });

  describe('4: a planned booking', () => {
    it('(a) salary settled by "Ist da" with 2.400,00, bank 2.398,50 → joined, amount may differ', async () => {
      const settled = booking('rep-sal-2026-12-01', {
        kind: 'income',
        amountMinor: 240000,
        date: '2026-11-12',
        payee: 'Arbeitgeber Beispiel GmbH',
        repeatOf: 'sal',
      });
      const r = await match([bank('2026-11-30', 239850, 'ARBEITGEBER BEISPIEL GMBH')], {
        txs: [settled],
      });
      expect(r).toEqual([{ case: 4, joinId: 'rep-sal-2026-12-01', ask: false }]);
    });
    it('(b) self-booked rent 780,00 → joined', async () => {
      const rent = booking('rep-rent-2026-11-01', {
        amountMinor: 78000,
        payee: 'Hausverwaltung Beispiel',
        repeatOf: 'rent',
      });
      const r = await match([bank('2026-11-02', -78000, 'HAUSVERWALTUNG BEISPIEL', 'MIETE')], {
        txs: [rent],
      });
      expect(r).toEqual([{ case: 4, joinId: 'rep-rent-2026-11-01', ask: false }]);
    });
    it('(c) a subscription booking → joined', async () => {
      const sub = booking('sub-streamly-2026-11-15', {
        amountMinor: 1299,
        date: '2026-11-15',
        payee: 'Streamly',
        sourceRef: 'subscription:streamly',
      });
      const r = await match([bank('2026-11-16', -1299, 'STREAMLY EXAMPLE')], { txs: [sub] });
      expect(r).toEqual([{ case: 4, joinId: 'sub-streamly-2026-11-15', ask: false }]);
    });
    it('(d) the rent changed (795,00 vs 780,00) → joined but asked, unticked', async () => {
      const rent = booking('rep-rent-2026-11-01', {
        amountMinor: 78000,
        payee: 'Hausverwaltung Beispiel',
        repeatOf: 'rent',
      });
      const r = await match([bank('2026-11-02', -79500, 'HAUSVERWALTUNG BEISPIEL', 'MIETE')], {
        txs: [rent],
      });
      expect(r).toEqual([{ case: 4, joinId: 'rep-rent-2026-11-01', ask: true }]);
    });
    it('a booking with a real reference is never a candidate', async () => {
      const rent = booking('rep-rent-2026-11-01', {
        amountMinor: 78000,
        payee: 'Hausverwaltung Beispiel',
        repeatOf: 'rent',
        bankRef: '20261112-0042',
      });
      const r = await match([bank('2026-11-02', -78000, 'HAUSVERWALTUNG BEISPIEL', '', 'OTHER')], {
        txs: [rent],
      });
      expect(r[0]!.case).toBe(8);
    });
  });

  describe('5: an own booking', () => {
    it("same amount, ±3 days, own payee in the bank's text → joined", async () => {
      const own = booking('own1', { amountMinor: 1290, date: '2026-11-12', payee: 'Bäckerei' });
      const r = await match([bank('2026-11-13', -1290, 'BÄCKEREI BEISPIEL', 'KARTE 1234')], {
        txs: [own],
      });
      expect(r).toEqual([{ case: 5, joinId: 'own1' }]);
    });
    it('two equal coffees in a week, one own booking on 11-10 → only the 11-10 row joins', async () => {
      const own = booking('coffee', { amountMinor: 320, date: '2026-11-10', payee: 'Café' });
      // The later row comes first in the file: the nearest date still wins.
      const r = await match(
        [bank('2026-11-12', -320, 'CAFE AM MARKT'), bank('2026-11-10', -320, 'CAFE AM MARKT')],
        {
          txs: [own],
        },
      );
      expect(r).toEqual([{ case: 8 }, { case: 5, joinId: 'coffee' }]);
    });
    it('a tie on the date distance goes to the row first in the file, each booking once', async () => {
      const a = booking('a', { amountMinor: 500, date: '2026-11-11' });
      const r = await match(
        [bank('2026-11-10', -500, 'KIOSK'), bank('2026-11-12', -500, 'KIOSK')],
        { txs: [a] },
      );
      expect(r).toEqual([{ case: 5, joinId: 'a' }, { case: 8 }]);
    });
    it('a booking with a real reference is never a candidate', async () => {
      const done = booking('done', {
        amountMinor: 1290,
        date: '2026-11-12',
        bankRef: '20261112-0042',
      });
      const r = await match([bank('2026-11-12', -1290, 'BÄCKEREI', '', 'X')], { txs: [done] });
      expect(r[0]!.case).toBe(8);
    });
    it('a `key:` booking (a CSV first) is joined by an OFX row of the same payment', async () => {
      const csv = booking('csv', { amountMinor: 1290, date: '2026-11-12', bankRef: 'key:abc' });
      const r = await match([bank('2026-11-12', -1290, 'BACKEREI', '', 'FITID-7')], { txs: [csv] });
      expect(r).toEqual([{ case: 5, joinId: 'csv' }]);
      // … but never by another CSV row (that is case 1 or a new booking).
      const again = await match([bank('2026-11-12', -1290, 'BACKEREI')], { txs: [csv] });
      expect(again[0]!.case).toBe(8);
    });
    it('walk: −3,20 on 11-12 (FITID-A) imported, later −3,20 on 11-13 (FITID-B), same text → two bookings', async () => {
      const first = booking('w1', {
        amountMinor: 320,
        date: '2026-11-12',
        payee: 'KIOSK',
        bankRef: 'FITID-A',
      });
      const r = await match([bank('2026-11-13', -320, 'KIOSK', '', 'FITID-B')], { txs: [first] });
      expect(r[0]!.case).toBe(8);
    });
    it('another account is never joined', async () => {
      const own = booking('own1', {
        accountId: 'acc-other',
        amountMinor: 1290,
        date: '2026-11-12',
      });
      expect((await match([bank('2026-11-12', -1290, 'X')], { txs: [own] }))[0]!.case).toBe(8);
    });
  });

  it('6: a subscription charge with nothing booked → new with its link', async () => {
    const r = await match([bank('2026-11-20', -2990, 'FITWERK STUDIO')], {
      charges: [
        {
          subscriptionId: 'fit',
          name: 'Fitwerk',
          amountMinor: 2990,
          currency: 'EUR',
          date: '2026-11-20',
        },
      ],
    });
    expect(r).toEqual([{ case: 6, subscriptionId: 'fit' }]);
  });

  it('7: an open invoice paid by the row → new with its link', async () => {
    const r = await match([bank('2026-11-16', -8640, 'STADTWERKE MUSTERSTADT', 'RE-2026-0815')], {
      invoices: [
        {
          id: 'inv1',
          payee: 'Stadtwerke Musterstadt',
          amountMinor: 8640,
          currency: 'EUR',
          dueDate: '2026-11-17',
          date: '2026-11-01',
          reference: 'RE-2026-0815',
        },
      ],
    });
    expect(r).toEqual([{ case: 7, invoiceId: 'inv1' }]);
  });

  it('8: none fits → new', async () => {
    expect(await match([bank('2026-11-14', -2340, 'TANKSTELLE SÜD')])).toEqual([{ case: 8 }]);
  });
});

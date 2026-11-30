import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { getMeta } from '@/core/db/metaKv';
import { setNow } from '@/core/time/now';
import { accountRepo, transactionRepo } from '../repo';
import { addBankFile, advance, takeLine, undoLine } from '../intake/line';
import { useImportLines, type HeldFile } from '../intake/lineStore';
import { PAYPAL_ACCOUNT_KEY } from '../intake/paypal';

// Invented data. Today Thursday 2026-11-12; the giro file is a generic bank CSV.
const HEAD = 'Buchungstag;Betrag;Beguenstigter;Verwendungszweck';
const giroCsv = (...rows: string[]) => [HEAD, ...rows].join('\n');
const PAYPAL_ROW =
  '11.11.2026;-31,57;PayPal Europe S.a.r.l. et Cie S.C.A;1040000000001 PP.1111.PP . Bäckerei Beispiel';
const PAYOUT_ROW = '10.11.2026;12,50;PayPal Europe S.a.r.l. et Cie S.C.A;Auszahlung PayPal';
const SHOP_ROW = '12.11.2026;-12,90;Bäckerei Beispiel;Karte 1234';
const fileOf = (text: string, name = 'umsaetze.csv') =>
  new File([text], name, { type: 'text/csv' });
const paypalFile = () =>
  new File(
    [readFileSync(new URL('../../../core/io/__fixtures__/bank/paypal.csv', import.meta.url))],
    'Download.CSV',
    { type: 'text/csv' },
  );

const last = (): HeldFile => {
  const files = useImportLines.getState().files;
  return files[files.length - 1]!;
};

let giro: string;

beforeEach(async () => {
  setNow(() => new Date(2026, 10, 12, 10, 0).getTime());
  for (const c of ['account', 'category', 'transaction']) await db.table(`finance_${c}`).clear();
  await db.table('_imports').clear();
  await db.table('_meta').clear();
  useImportLines.setState({ files: [], say: '', focus: undefined });
  giro = (await accountRepo.create({ name: 'Girokonto', openingBalanceMinor: 100000, order: 0 }))
    .id;
});
afterEach(() => setNow());

/** Drops a file, answers "Auf welches Konto?" with `account`, and returns the ready line. */
async function drop(file: File, account: string): Promise<HeldFile> {
  await addBankFile(file, { refuseAsLine: true });
  const f = last();
  if (f.state.kind === 'account') await advance(f.id, account);
  return last();
}

const onAccount = async (id: string) =>
  (await transactionRepo.active().toArray())
    .filter((x) => x.accountId === id)
    .sort((a, b) => a.date.localeCompare(b.date));

describe('PayPal between the giro and the PayPal account', () => {
  it('a giro row that pays PayPal is a transfer to the PayPal account; undo and a re-import keep both halves together', async () => {
    const paypal = (await accountRepo.create({ name: 'PayPal', openingBalanceMinor: 0, order: 1 }))
      .id;
    const f = await drop(fileOf(giroCsv(SHOP_ROW, PAYPAL_ROW, PAYOUT_ROW)), giro);
    if (f.state.kind !== 'ready') throw new Error(f.state.kind);
    const labels = f.state.rows.map((r) => r.candidate.label);
    expect(labels).toEqual(
      expect.arrayContaining(['Bäckerei Beispiel', 'Umbuchung auf PayPal', 'Umbuchung von PayPal']),
    );
    await takeLine(f.id);

    const onGiro = await onAccount(giro);
    const out = onGiro.find((x) => x.amountMinor === 3157)!;
    expect(out).toMatchObject({ kind: 'expense', date: '2026-11-11' });
    expect(out.transferId).toBeTruthy();
    expect(out.categoryId).toBeUndefined();
    expect(out.payee).toBeUndefined();
    // The shop row stays spending.
    expect(onGiro.find((x) => x.amountMinor === 1290)).toMatchObject({
      kind: 'expense',
      payee: 'Bäckerei Beispiel',
    });
    expect(onGiro.find((x) => x.amountMinor === 1290)!.transferId).toBeUndefined();

    // The PayPal account holds the other halves: money in for the debit, money out for the payout.
    const onPaypal = await onAccount(paypal);
    expect(onPaypal.map((x) => [x.date, x.kind, x.amountMinor])).toEqual([
      ['2026-11-10', 'expense', 1250],
      ['2026-11-11', 'income', 3157],
    ]);
    expect(onPaypal.find((x) => x.amountMinor === 3157)!.transferId).toBe(out.transferId);

    await undoLine(f.id);
    expect(await onAccount(giro)).toEqual([]);
    expect(await onAccount(paypal)).toEqual([]);

    // The same file again: the deleted bookings come back, each with its PayPal half.
    const g = await drop(fileOf(giroCsv(SHOP_ROW, PAYPAL_ROW, PAYOUT_ROW)), giro);
    await takeLine(g.id);
    expect((await onAccount(giro)).map((x) => x.id).sort()).toEqual(onGiro.map((x) => x.id).sort());
    expect((await onAccount(paypal)).map((x) => [x.kind, x.amountMinor])).toEqual([
      ['expense', 1250],
      ['income', 3157],
    ]);
  });

  it('an overlapping second giro export knows the transfer by its reference: nothing is booked twice', async () => {
    const paypal = (await accountRepo.create({ name: 'PayPal', openingBalanceMinor: 0, order: 1 }))
      .id;
    await takeLine((await drop(fileOf(giroCsv(PAYPAL_ROW)), giro)).id);
    const g = await drop(fileOf(giroCsv(SHOP_ROW, PAYPAL_ROW), 'umsaetze-2.csv'), giro);
    if (g.state.kind !== 'ready') throw new Error(g.state.kind);
    expect(
      g.state.rows.find((r) => r.candidate.label.startsWith('Umbuchung'))!.candidate.known,
    ).toBe(true);
    await takeLine(g.id);
    expect((await onAccount(giro)).map((x) => x.amountMinor).sort()).toEqual([1290, 3157]);
    expect((await onAccount(paypal)).map((x) => x.amountMinor)).toEqual([3157]);
  });

  it('without a PayPal account the giro row stays spending, as before', async () => {
    const f = await drop(fileOf(giroCsv(PAYPAL_ROW)), giro);
    await takeLine(f.id);
    const [row] = await onAccount(giro);
    expect(row).toMatchObject({ kind: 'expense', amountMinor: 3157 });
    expect(row!.transferId).toBeUndefined();
    expect(row!.payee).toBe('PayPal Europe S.a.r.l. et Cie S.C.A');
  });

  it('the account a PayPal file went to is the PayPal account, whatever its name', async () => {
    const wallet = (
      await accountRepo.create({ name: 'Online-Konto', openingBalanceMinor: 0, order: 1 })
    ).id;
    const p = await drop(paypalFile(), wallet);
    expect(p.bank).toBe('PayPal');
    await takeLine(p.id);
    expect(await getMeta(PAYPAL_ACCOUNT_KEY)).toBe(wallet);
    // The PayPal file's own rows are spending on that account, never transfers.
    expect((await onAccount(wallet)).every((x) => !x.transferId)).toBe(true);

    const f = await drop(fileOf(giroCsv(PAYPAL_ROW)), giro);
    if (f.state.kind !== 'ready') throw new Error(f.state.kind);
    expect(f.state.rows[0]!.candidate.label).toBe('Umbuchung auf Online-Konto');
    await takeLine(f.id);
    const half = (await onAccount(wallet)).find((x) => x.transferId);
    expect(half).toMatchObject({ kind: 'income', amountMinor: 3157, date: '2026-11-11' });
  });
});

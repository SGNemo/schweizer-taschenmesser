import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { getMeta } from '@/core/db/metaKv';
import { bus } from '@/core/events';
import { setNow } from '@/core/time/now';
import { accountRepo, transactionRepo } from '../repo';
import { settleIncome } from '../income';
import { BANK_ACCOUNTS_KEY } from '../bankMemory';
import { addBankFile, advance, setRows, takeLine, undoLine } from '../intake/line';
import { useImportLines, type HeldFile } from '../intake/lineStore';
import { HASHES_KEY, LAST_UNDO_KEY, type LastImportUndo } from '../intake/effects';

// Invented data. Today Thursday 2026-11-12; the file is a generic bank CSV.
const HEAD = 'Buchungstag;Betrag;Beguenstigter;Verwendungszweck';
const csv = (...rows: string[]) => [HEAD, ...rows].join('\n');
const fileOf = (text: string, name = 'umsaetze.csv') =>
  new File([text], name, { type: 'text/csv' });

const ROWS = [
  '12.11.2026;-12,90;Bäckerei Beispiel;Karte 1234',
  '11.11.2026;-16,99;Buchladen Seitenweise;Einkauf',
  '10.11.2026;-3,20;Kiosk am Markt;Kaffee',
  '10.11.2026;-3,20;Kiosk am Markt;Kaffee',
];

const invoices = () => db.table('invoices_invoice');

const lines = () => useImportLines.getState().files;
const last = (): HeldFile => lines()[lines().length - 1]!;

let giro: string;
let kasse: string;
let off: (() => void)[] = [];

beforeEach(async () => {
  setNow(() => new Date(2026, 10, 12, 10, 0).getTime());
  for (const c of ['account', 'category', 'transaction']) await db.table(`finance_${c}`).clear();
  await db.table('invoices_invoice').clear();
  await db.table('subscriptions_subscription').clear();
  await db.table('_imports').clear();
  await db.table('_meta').clear();
  useImportLines.setState({ files: [], say: '', focus: undefined });
  giro = (await accountRepo.create({ name: 'Girokonto', openingBalanceMinor: 100000, order: 0 }))
    .id;
  kasse = (
    await accountRepo.create({ name: 'Bargeld', openingBalanceMinor: 0, order: 1, kind: 'cash' })
  ).id;
  // Stands in for the invoices module's service (tested there): marks paid with `bookedBy`, or reopens.
  off = [
    bus.on('invoice.settleRequested', async (p) => {
      const inv = invoices();
      if (p.undo)
        return void (await inv.update(p.invoiceId, { status: 'open', paidAt: undefined }));
      await inv.update(p.invoiceId, { status: 'paid', paidAt: p.date });
      await bus.emit('invoice.paid', {
        invoiceId: p.invoiceId,
        payee: 'Stadtwerke Musterstadt',
        amountMinor: 8640,
        paidAt: p.date,
        bookedBy: p.bookingId,
      });
    }),
  ];
});
afterEach(() => {
  setNow();
  for (const f of off) f();
});

/** Drops the file, answers "Auf welches Konto?" with Girokonto, and returns the ready line. */
async function drop(text: string, name?: string): Promise<HeldFile> {
  await addBankFile(fileOf(text, name), { refuseAsLine: true });
  const f = last();
  if (f.state.kind === 'account') await advance(f.id, giro);
  return last();
}

const live = async () =>
  (await transactionRepo.active().toArray()).sort((a, b) => a.date.localeCompare(b.date));

describe('the import line', () => {
  it('asks for the account the first time, writes nothing before "Übernehmen", then remembers it', async () => {
    await addBankFile(fileOf(csv(...ROWS)), { refuseAsLine: true });
    const f = last();
    expect(f.state.kind).toBe('account');
    if (f.state.kind === 'account')
      expect(f.state.choices.map((c) => c.name)).toEqual(['Girokonto', 'Bargeld']);
    await advance(f.id, giro);
    expect(last().state.kind).toBe('ready');
    // Nothing written yet: no booking, no remembered account, no hash.
    expect(await transactionRepo.active().count()).toBe(0);
    expect(await getMeta(BANK_ACCOUNTS_KEY)).toBeUndefined();
    expect(await getMeta(HASHES_KEY)).toBeUndefined();
    await takeLine(f.id);
    const done = last().state;
    expect(done).toMatchObject({ kind: 'done', written: 4 });
    expect(Object.values((await getMeta<Record<string, string>>(BANK_ACCOUNTS_KEY))!)).toEqual([
      giro,
    ]);
    // Integer cents, every row with its reference.
    const txs = await live();
    expect(txs.reduce((n, x) => n + x.amountMinor, 0)).toBe(1290 + 1699 + 320 + 320);
    expect(txs.every((x) => x.bankRef?.startsWith('key:'))).toBe(true);
    expect(new Set(txs.map((x) => x.bankRef)).size).toBe(4);
    // The next file of the same layout goes straight to the line.
    await addBankFile(fileOf(csv('13.11.2026;-5,00;Kiosk am Markt;Zeitung')), {
      refuseAsLine: true,
    });
    expect(last().state).toMatchObject({ kind: 'ready', accountId: giro });
  });

  it('refuses a wrong extension, a file over 5 MB, more than 2 000 rows, a DTD and the same file twice', async () => {
    await addBankFile(new File(['x'], 'auszug.pdf'), { refuseAsLine: true });
    expect(last().state).toEqual({ kind: 'refused', reason: 'unknown' });
    expect(await addBankFile(new File(['x'], 'auszug.pdf'))).toEqual({ refused: 'unknown' });
    const big = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'big.csv');
    expect(await addBankFile(big)).toEqual({ refused: 'tooLarge' });
    const many = Array.from(
      { length: 2001 },
      (_, n) => `01.11.2026;-1,${String(n % 100).padStart(2, '0')};Laden ${n};x`,
    );
    await drop(csv(...many));
    expect(last().state).toEqual({ kind: 'refused', reason: 'tooMany' });
    await addBankFile(fileOf('<!DOCTYPE x [<!ENTITY a "b">]><Document/>', 'a.xml'), {
      refuseAsLine: true,
    });
    expect(last().state).toEqual({ kind: 'refused', reason: 'unknown' });
    const f = await drop(csv(...ROWS));
    await takeLine(f.id);
    await addBankFile(fileOf(csv(...ROWS)), { refuseAsLine: true });
    expect(last().state).toEqual({ kind: 'refused', reason: 'twice' });
    expect(await transactionRepo.active().count()).toBe(4);
  });

  it('joins an own booking and a re-export of the same period books nothing twice, even after the join', async () => {
    await transactionRepo.create({
      accountId: giro,
      kind: 'expense',
      amountMinor: 1290,
      date: '2026-11-11',
      payee: 'Bäckerei',
      note: 'Brötchen',
    });
    const f = await drop(csv(...ROWS));
    if (f.state.kind !== 'ready') throw new Error('not ready');
    expect(f.state.counts).toMatchObject({ fresh: 3, joined: 1, known: 0 });
    await takeLine(f.id);
    const txs = await live();
    expect(txs).toHaveLength(4);
    const own = txs.find((x) => x.note === 'Brötchen')!;
    // The own booking keeps its note, takes the bank's date, payee text and reference.
    expect(own).toMatchObject({ date: '2026-11-12', payee: 'Bäckerei Beispiel' });
    expect(own.bankRef).toMatch(/^key:/);
    // The bank's next export overlaps (other bytes): the four known rows are known, one new row.
    const g = await drop(csv('13.11.2026;-2,50;Kiosk am Markt;Zeitung', ...ROWS), 'umsaetze-2.csv');
    if (g.state.kind !== 'ready') throw new Error('not ready');
    expect(g.state.counts).toMatchObject({ fresh: 1, known: 4, joined: 0 });
    await takeLine(g.id);
    expect(await transactionRepo.active().count()).toBe(5);
  });

  it('two equal coffees in a week: only the coffee of its own day joins', async () => {
    await transactionRepo.create({
      accountId: giro,
      kind: 'expense',
      amountMinor: 320,
      date: '2026-11-10',
      payee: 'Kiosk',
    });
    const f = await drop(
      csv('12.11.2026;-3,20;Kiosk am Markt;Kaffee', '10.11.2026;-3,20;Kiosk am Markt;Kaffee'),
    );
    if (f.state.kind !== 'ready') throw new Error('not ready');
    expect(f.state.counts).toMatchObject({ fresh: 1, joined: 1 });
    await takeLine(f.id);
    expect((await live()).map((x) => x.date)).toEqual(['2026-11-10', '2026-11-12']);
  });

  it('undo takes the whole import back, joins included; read again, the same records come back (no new id)', async () => {
    const own = await transactionRepo.create({
      accountId: giro,
      kind: 'expense',
      amountMinor: 1699,
      date: '2026-11-11',
      payee: 'Buchladen',
    });
    const f = await drop(csv(...ROWS));
    await takeLine(f.id);
    const firstIds = (await live()).map((x) => x.id).sort();
    await undoLine(f.id);
    expect(last().state.kind).toBe('undone');
    const after = await live();
    expect(after.map((x) => x.id)).toEqual([own.id]);
    expect(after[0]).toMatchObject({ date: '2026-11-11', payee: 'Buchladen' });
    expect(after[0]!.bankRef).toBeUndefined();
    const undo = await getMeta<LastImportUndo>(LAST_UNDO_KEY);
    expect(undo?.ids).toHaveLength(3);
    // The remembered account stays; the hash is gone, so the same file reads again.
    expect(await getMeta(BANK_ACCOUNTS_KEY)).toBeDefined();
    const g = await drop(csv(...ROWS));
    expect(g.state.kind).toBe('ready');
    if (g.state.kind !== 'ready') return;
    expect(g.state.counts).toMatchObject({ fresh: 3, joined: 1, deleted: 0 });
    await takeLine(g.id);
    expect((await live()).map((x) => x.id).sort()).toEqual(firstIds);
  });

  it('"Übernehmen" twice at once writes once, and the undo still takes everything back', async () => {
    const f = await drop(csv(...ROWS));
    await Promise.all([takeLine(f.id), takeLine(f.id)]);
    expect(await transactionRepo.active().count()).toBe(4);
    await undoLine(f.id);
    expect(await transactionRepo.active().count()).toBe(0);
  });

  it('a booking the user deleted before the undo is not restored by a re-import', async () => {
    const f = await drop(csv(...ROWS));
    await takeLine(f.id);
    const bakery = (await live()).find((x) => x.date === '2026-11-12')!;
    await transactionRepo.remove(bakery.id);
    await undoLine(f.id);
    expect((await getMeta<LastImportUndo>(LAST_UNDO_KEY))!.ids).not.toContain(bakery.id);
    const g = await drop(csv(...ROWS));
    if (g.state.kind !== 'ready') throw new Error('not ready');
    expect(g.state.counts.deleted).toBe(1);
  });

  it('a booking deleted by hand (or a tombstone synced from another device) is skipped, counted and unticked; ticking restores', async () => {
    const f = await drop(csv(...ROWS));
    await takeLine(f.id);
    const coffee = (await live()).find((x) => x.date === '2026-11-10')!;
    // Deleted here – the same as a tombstone that arrived from another device: not from the last undo.
    await transactionRepo.remove(coffee.id);
    const g = await drop(csv('13.11.2026;-2,50;Kiosk am Markt;Zeitung', ...ROWS), 'umsaetze-2.csv');
    if (g.state.kind !== 'ready') throw new Error('not ready');
    expect(g.state.counts).toMatchObject({ fresh: 1, known: 3, deleted: 1 });
    const deleted = g.state.rows.find((r) => r.candidate.restore)!;
    expect(deleted.selected).toBe(false);
    expect(deleted.candidate.id).toBe(coffee.id);
    // Ticking it in "Ansehen" restores that record, no second one.
    setRows(
      g.id,
      g.state.rows.map((r) => (r === deleted ? { ...r, selected: true } : r)),
    );
    await takeLine(g.id);
    expect(last().state).toMatchObject({ kind: 'done', written: 2 });
    expect((await transactionRepo.get(coffee.id))?.deletedAt).toBeNull();
    expect(await transactionRepo.active().count()).toBe(5);
  });
});

describe('salary and invoices', () => {
  async function salary() {
    return transactionRepo.create({
      accountId: giro,
      kind: 'income',
      amountMinor: 240000,
      date: '2026-11-01',
      payee: 'Arbeitgeber Beispiel GmbH',
      repeat: 'monthly',
    });
  }

  it('an early salary with another amount settles the next occurrence; undo makes it wait again; a re-import settles again', async () => {
    const head = await salary();
    const f = await drop(csv('30.11.2026;2398,50;ARBEITGEBER BEISPIEL GMBH;LOHN 11/26'));
    if (f.state.kind !== 'ready') throw new Error('not ready');
    expect(f.state.rows[0]!.selected).toBe(true);
    await takeLine(f.id);
    const id = `rep-${head.id}-2026-12-01`;
    expect(last().state).toMatchObject({ kind: 'done', written: 1 });
    expect(await transactionRepo.get(id)).toMatchObject({
      amountMinor: 239850,
      date: '2026-11-30',
      repeat: 'monthly',
    });
    expect((await transactionRepo.get(id))!.bankRef).toMatch(/^key:/);
    expect((await transactionRepo.get(head.id))!.repeat).toBeUndefined();
    await undoLine(f.id);
    expect(await transactionRepo.get(id)).toBeUndefined();
    expect((await transactionRepo.get(head.id))!.repeat).toBe('monthly');
    expect((await getMeta<LastImportUndo>(LAST_UNDO_KEY))!.ids).toEqual([id]);
    const g = await drop(csv('30.11.2026;2398,50;ARBEITGEBER BEISPIEL GMBH;LOHN 11/26'));
    await takeLine(g.id);
    expect(await transactionRepo.get(id)).toMatchObject({ amountMinor: 239850 });
    expect(await transactionRepo.active().count()).toBe(2);
  });

  it("a salary settled by hand while the line waited is the user's: not counted, never taken back by the undo", async () => {
    const head = await salary();
    const f = await drop(csv('30.11.2026;2398,50;ARBEITGEBER BEISPIEL GMBH;LOHN 11/26'));
    // "Ist da" while the file waits.
    const id = await settleIncome(head.id, '2026-12-01', {
      amountMinor: 240000,
      date: '2026-11-12',
    });
    await takeLine(f.id);
    expect(last().state).toMatchObject({ kind: 'done', written: 0 });
    await undoLine(f.id);
    expect(await transactionRepo.get(id!)).toMatchObject({
      amountMinor: 240000,
      date: '2026-11-12',
    });
  });

  it('an imported salary deleted by hand: undo still makes the series wait again', async () => {
    const head = await salary();
    const f = await drop(csv('30.11.2026;2398,50;ARBEITGEBER BEISPIEL GMBH;LOHN 11/26'));
    await takeLine(f.id);
    await transactionRepo.remove(`rep-${head.id}-2026-12-01`);
    await undoLine(f.id);
    expect((await transactionRepo.get(head.id))!.repeat).toBe('monthly');
  });

  it('an imported salary edited after the import stays on undo', async () => {
    const head = await salary();
    const f = await drop(csv('30.11.2026;2398,50;ARBEITGEBER BEISPIEL GMBH;LOHN 11/26'));
    await takeLine(f.id);
    const id = `rep-${head.id}-2026-12-01`;
    await transactionRepo.update(id, { amountMinor: 239900 });
    await undoLine(f.id);
    expect(await transactionRepo.get(id)).toMatchObject({ amountMinor: 239900 });
    expect((await getMeta<LastImportUndo>(LAST_UNDO_KEY))!.ids).toEqual([]);
  });

  it('salary 1.900,00 (more than 10 % off) asks and starts unticked; "Nein, eigene Buchung" books it apart', async () => {
    await salary();
    const f = await drop(csv('30.11.2026;1900,00;ARBEITGEBER BEISPIEL GMBH;LOHN'));
    if (f.state.kind !== 'ready') throw new Error('not ready');
    const row = f.state.rows[0]!;
    expect(row.selected).toBe(false);
    expect(row.candidate.ask?.question).toContain('1. Dez.');
    const other = { ...row, selected: true, candidate: { ...row.candidate.ask!.other } };
    setRows(f.id, [other]);
    await takeLine(f.id);
    const txs = await live();
    expect(txs).toHaveLength(2);
    expect(txs.find((x) => x.amountMinor === 190000)!.id).toMatch(/^imp-/);
  });

  it('undo reopens the invoice also when its booking was deleted by hand meanwhile', async () => {
    const inv = { id: 'inv-2' };
    await invoices().put({
      id: inv.id,
      createdAt: Date.UTC(2026, 10, 1),
      updatedAt: Date.UTC(2026, 10, 1),
      deviceId: 'd',
      deletedAt: null,
      _f: {},
      payee: 'Stadtwerke Musterstadt',
      amountMinor: 8640,
      dueDate: '2026-11-17',
      status: 'open',
      reference: 'RE-2026-0815',
    });
    const f = await drop(csv('16.11.2026;-86,40;STADTWERKE MUSTERSTADT;RE-2026-0815'));
    await takeLine(f.id);
    expect((await invoices().get(inv.id))!.status).toBe('paid');
    await transactionRepo.remove((await live())[0]!.id);
    await undoLine(f.id);
    expect((await invoices().get(inv.id))!.status).toBe('open');
  });

  it('a paid invoice: "Als bezahlt markieren" marks it paid with bookedBy, finance books nothing more; undo reopens it', async () => {
    const paid: string[] = [];
    off.push(bus.on('invoice.paid', (p) => void paid.push(p.bookedBy ?? 'none')));
    const inv = { id: 'inv-1' };
    await invoices().put({
      id: inv.id,
      createdAt: Date.UTC(2026, 10, 1),
      updatedAt: Date.UTC(2026, 10, 1),
      deviceId: 'd',
      deletedAt: null,
      _f: {},
      payee: 'Stadtwerke Musterstadt',
      amountMinor: 8640,
      dueDate: '2026-11-17',
      status: 'open',
      reference: 'RE-2026-0815',
    });
    const f = await drop(csv('16.11.2026;-86,40;STADTWERKE MUSTERSTADT;RE-2026-0815'));
    if (f.state.kind !== 'ready') throw new Error('not ready');
    expect(f.state.rows[0]!.candidate.tick).toMatchObject({ on: true });
    await takeLine(f.id);
    const booking = (await live())[0]!;
    expect(booking.sourceRef).toBe(`invoice:${inv.id}`);
    expect(await invoices().get(inv.id)).toMatchObject({ status: 'paid', paidAt: '2026-11-16' });
    expect(paid).toEqual([booking.id]);
    // Another booking is never touched by the undo.
    const other = await transactionRepo.create({
      accountId: kasse,
      kind: 'expense',
      amountMinor: 500,
      date: '2026-11-11',
    });
    await undoLine(f.id);
    expect((await invoices().get(inv.id))!.status).toBe('open');
    expect(await transactionRepo.get(booking.id)).toBeUndefined();
    expect(await transactionRepo.get(other.id)).toBeDefined();
  });
});

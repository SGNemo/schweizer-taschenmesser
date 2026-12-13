/**
 * What finance gets from `listOpenInvoices` (backlog sweep §16): a noted reminder's amount and deadline, and the
 * invoice's own date instead of the day it was entered. All data invented, amounts in cents.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { setNow } from '@/core/time/now';
import { claimMinor } from '../logic';
import manifest from '../manifest';
import { migrations } from '../migrations';
import { listOpenInvoices, paymentFrom } from '../public';
import { invoiceRepo } from '../repo';
import { invoiceSchema } from '../schema';

const add = (over: Record<string, unknown> = {}) =>
  invoiceRepo.create({
    payee: 'Stadtwerke Musterstadt',
    amountMinor: 10000,
    dueDate: '2026-11-15',
    status: 'open',
    ...over,
  } as never);

beforeEach(async () => {
  // Entered on 5 December 2026.
  setNow(() => new Date(2026, 11, 5, 10, 0).getTime());
  await db.table('invoices_invoice').clear();
});

afterEach(() => setNow());

describe('a reminder’s amount and deadline count', () => {
  it('100 € invoice, reminder claims 105 € by 20 Dec: 105 € open until 20 Dec, 100 € kept as the plain rest', async () => {
    await add({
      dunningLevel: 1,
      dunnedAt: '2026-11-25',
      dunnedAmountMinor: 10500,
      dunnedDueDate: '2026-12-20',
    });
    const [open] = await listOpenInvoices();
    expect(open).toMatchObject({ amountMinor: 10500, plainMinor: 10000, dueDate: '2026-12-20' });
  });

  it('part payments before the reminder are in its amount, those after it come off', () => {
    const base = { amountMinor: 10000, dunningLevel: 1, dunnedAt: '2026-11-25' };
    const pay = (date: string) => [{ id: 'p', date, amountMinor: 2000 }];
    expect(claimMinor({ ...base, dunnedAmountMinor: 8500, payments: pay('2026-11-10') })).toBe(
      8500,
    );
    expect(claimMinor({ ...base, dunnedAmountMinor: 10500, payments: pay('2026-11-28') })).toBe(
      8500,
    );
    // Without a noted amount: the rest, as before.
    expect(claimMinor({ amountMinor: 10000, payments: pay('2026-11-28') })).toBe(8000);
  });

  it('without a reminder: the rest and the invoice’s own deadline, no plain rest', async () => {
    await add({ payments: [{ id: 'p', date: '2026-11-02', amountMinor: 5000 }] });
    const [open] = await listOpenInvoices();
    expect(open).toMatchObject({ amountMinor: 5000, dueDate: '2026-11-15' });
    expect(open).not.toHaveProperty('plainMinor');
  });
});

describe('the invoice’s date, not the day it was entered', () => {
  it('an invoice date of 1 Nov is the earliest payment day, though it was entered on 5 Dec', async () => {
    await add({ issueDate: '2026-11-01' });
    expect((await listOpenInvoices())[0]!.date).toBe('2026-11-01');
  });

  it('without one: 30 days before the deadline when that is earlier than the entry day', async () => {
    await add();
    expect((await listOpenInvoices())[0]!.date).toBe('2026-10-16');
    const entered = new Date(2026, 9, 1, 10, 0).getTime();
    expect(paymentFrom({ dueDate: '2026-12-31', createdAt: entered })).toBe('2026-10-01');
  });

  it('the field is optional YYYY-MM-DD; version 6 with a step that changes nothing', async () => {
    const base = { payee: 'A', amountMinor: 100, dueDate: '2026-11-02' };
    expect(invoiceSchema.parse(base)).not.toHaveProperty('issueDate');
    expect(invoiceSchema.safeParse({ ...base, issueDate: '01.11.2026' }).success).toBe(false);
    expect(manifest.version).toBe(6);
    const before = await add();
    await migrations![6]!({} as never);
    expect(await invoiceRepo.get(before.id)).toEqual(before);
  });
});

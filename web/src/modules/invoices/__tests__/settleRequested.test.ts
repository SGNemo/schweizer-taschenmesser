import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { bus } from '@/core/events';
import { invoiceRepo } from '../repo';
import { invoiceSchema } from '../schema';
import start from '../services';

// Finance's import found the booking that paid an invoice (package 4a). Invented data.
const inv = (over: Record<string, unknown> = {}) =>
  invoiceSchema.parse({
    payee: 'Stadtwerke Musterstadt',
    amountMinor: 8640,
    dueDate: '2026-11-17',
    ...over,
  });

beforeEach(async () => {
  bus.clear();
  await db.table('invoices_invoice').clear();
});

describe('invoice.settleRequested', () => {
  it('marks it paid on the booking date and announces it with bookedBy; already paid: nothing', async () => {
    const paid: unknown[] = [];
    bus.on('invoice.paid', (p) => void paid.push(p));
    const stop = start();
    const a = await invoiceRepo.create(inv());
    await bus.emit('invoice.settleRequested', {
      invoiceId: a.id,
      date: '2026-11-16',
      bookingId: 'imp-b-0',
    });
    await bus.emit('invoice.settleRequested', {
      invoiceId: a.id,
      date: '2026-11-18',
      bookingId: 'imp-b-0',
    });
    stop();
    expect(await invoiceRepo.get(a.id)).toMatchObject({ status: 'paid', paidAt: '2026-11-16' });
    expect(paid).toEqual([
      expect.objectContaining({ invoiceId: a.id, bookedBy: 'imp-b-0', amountMinor: 8640 }),
    ]);
  });

  it('undo reopens it, removes the next one of a repeating invoice, and emits no invoice.unpaid', async () => {
    const unpaid: unknown[] = [];
    bus.on('invoice.unpaid', (p) => void unpaid.push(p));
    const stop = start();
    const a = await invoiceRepo.create(inv({ repeat: 'monthly' }));
    await bus.emit('invoice.settleRequested', {
      invoiceId: a.id,
      date: '2026-11-16',
      bookingId: 'imp-b-0',
    });
    expect((await invoiceRepo.active().toArray()).length).toBe(2);
    await bus.emit('invoice.settleRequested', {
      invoiceId: a.id,
      date: '2026-11-16',
      bookingId: 'imp-b-0',
      undo: true,
    });
    stop();
    expect(await invoiceRepo.get(a.id)).toMatchObject({ status: 'open' });
    expect((await invoiceRepo.get(a.id))!.paidAt).toBeUndefined();
    expect((await invoiceRepo.active().toArray()).length).toBe(1);
    expect(unpaid).toEqual([]);
  });

  it('undo leaves an invoice paid on another day (by hand, meanwhile) paid', async () => {
    const stop = start();
    const a = await invoiceRepo.create(inv({ status: 'paid', paidAt: '2026-11-14' }));
    await bus.emit('invoice.settleRequested', {
      invoiceId: a.id,
      date: '2026-11-16',
      bookingId: 'imp-b-0',
      undo: true,
    });
    stop();
    expect(await invoiceRepo.get(a.id)).toMatchObject({ status: 'paid', paidAt: '2026-11-14' });
  });
});

import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { invoiceRepo } from '../repo';
import { invoiceSchema } from '../schema';
import { loadOpenInvoices } from '../widgets/data';

const inv = (over: Record<string, unknown> = {}) =>
  invoiceSchema.parse({ payee: 'Stadtwerke', amountMinor: 8990, dueDate: '2026-10-05', ...over });

beforeEach(async () => {
  await db.table('invoices_invoice').clear();
});

describe('loadOpenInvoices', () => {
  it('returns only open, live invoices', async () => {
    await invoiceRepo.create(inv({ payee: 'Offen' }));
    await invoiceRepo.create(inv({ payee: 'Bezahlt', status: 'paid', paidAt: '2026-09-01' }));
    const gone = await invoiceRepo.create(inv({ payee: 'Gelöscht' }));
    await invoiceRepo.remove(gone.id);
    expect((await loadOpenInvoices()).map((i) => i.payee)).toEqual(['Offen']);
  });
});

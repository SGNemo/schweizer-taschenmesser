import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { formatMoney } from '@/core/money';
import { t } from '@/strings';
import attention from '../attention';
import { invoiceRepo } from '../repo';

const TODAY = '2026-10-02';

const inv = (over: Partial<Parameters<typeof invoiceRepo.create>[0]> = {}) =>
  invoiceRepo.create({
    payee: 'Stadtwerke',
    amountMinor: 10000,
    dueDate: '2026-10-20',
    status: 'open',
    ...over,
  });

beforeEach(async () => {
  await db.table('invoices_invoice').clear();
});

describe('invoices attention', () => {
  it('has nothing to say without invoices', async () => {
    expect(await attention({ today: TODAY })).toEqual([]);
  });

  it('ignores invoices that are due later and invoices that are paid', async () => {
    await inv({ dueDate: '2026-10-03' });
    await inv({ dueDate: '2026-09-01', status: 'paid', paidAt: '2026-09-02' });
    await inv({ dueDate: TODAY, status: 'paid', paidAt: TODAY });
    expect(await attention({ today: TODAY })).toEqual([]);
  });

  it('reports overdue invoices: danger, rank 1, count and sum', async () => {
    await inv({ dueDate: '2026-10-01', amountMinor: 5000 });
    await inv({ dueDate: '2026-08-15', amountMinor: 2550 });
    expect(await attention({ today: TODAY })).toEqual([
      {
        id: 'invoices:overdue',
        tone: 'danger',
        icon: 'receipt',
        title: t.attention.invoicesOverdue(2),
        detail: formatMoney(7550),
        to: '/invoices',
        rank: 1,
      },
    ]);
  });

  it('reports invoices due today: accent, rank 1, due today', async () => {
    await inv({ dueDate: TODAY, amountMinor: 4200 });
    expect(await attention({ today: TODAY })).toEqual([
      {
        id: 'invoices:today',
        tone: 'accent',
        icon: 'receipt',
        title: t.attention.invoicesToday(1),
        detail: formatMoney(4200),
        to: '/invoices',
        rank: 1,
        due: 'today',
      },
    ]);
  });

  it('reports both entries, overdue first, each with its own sum', async () => {
    await inv({ dueDate: '2026-09-30', amountMinor: 1000 });
    await inv({ dueDate: TODAY, amountMinor: 2000 });
    await inv({ dueDate: TODAY, amountMinor: 3000 });
    const items = await attention({ today: TODAY });
    expect(items.map((i) => [i.id, i.title, i.detail])).toEqual([
      ['invoices:overdue', t.attention.invoicesOverdue(1), formatMoney(1000)],
      ['invoices:today', t.attention.invoicesToday(2), formatMoney(5000)],
    ]);
  });

  it('counts only the rest of a part-paid invoice', async () => {
    await inv({
      dueDate: '2026-09-30',
      amountMinor: 10000,
      payments: [{ id: 'p1', date: '2026-09-20', amountMinor: 4000 }],
    });
    const items = await attention({ today: TODAY });
    expect(items[0]?.detail).toBe(formatMoney(6000));
  });

  it('keeps currencies apart in the sum', async () => {
    await inv({ dueDate: '2026-09-30', amountMinor: 1000 });
    await inv({ dueDate: '2026-09-29', amountMinor: 2000, currency: 'USD' });
    const items = await attention({ today: TODAY });
    expect(items[0]?.detail).toContain(formatMoney(1000));
    expect(items[0]?.detail).toContain(formatMoney(2000, 'USD'));
  });
});

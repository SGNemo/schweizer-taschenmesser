/**
 * Planner day room 3 (CONCEPT-LINKS L1): a tick on an invoice in the plan pays it as of today (`onDone` = `markPaid`)
 * inside the planner's undoable action. The planner's undo is a replay of the recorded writes and never emits
 * `invoice.unpaid` – so it is complete only because `markPaid` awaits finance's booking. Pinned here: after the undo
 * the invoice is open again, the booking `inv-<id>` is gone, the series' next invoice is gone, earlier part payments
 * are untouched and finance defaults that existed before survive. Cross-module on purpose, so it lives in core.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { bus } from '@/core/events';
import type { PlannableEntry } from '@/core/modules/contributions';
import { setNow } from '@/core/time/now';
import { resetUndoJournal, undoDepth, undoLast } from '@/core/undo';
import { useUiStore } from '@/stores/ui';
import startFinance, { invoiceTransactionId } from '@/modules/finance/services';
import { addPayment, markPaid, saveInvoice } from '@/modules/invoices/actions';
import { invoiceRepo } from '@/modules/invoices/repo';
import { invoiceSchema } from '@/modules/invoices/schema';
import { getManifest } from '@/core/modules/registry';
import { doneMany, markDone } from '@/modules/planner/actions';

const TODAY = '2026-11-09';
const TABLES = [
  'invoices_invoice',
  'finance_account',
  'finance_category',
  'finance_transaction',
  'todos_task',
  'todos_list',
  'planner_item',
  'planner_assignment',
  'planner_day',
  '_settings',
  '_meta',
];
const entry = (moduleId: string, id: string, title: string): PlannableEntry =>
  ({ moduleId, id, title, kind: 'invoice', to: '/invoices', durationMin: 10 }) as PlannableEntry;
const snapshot = async () =>
  Object.fromEntries(
    await Promise.all(
      TABLES.map(async (n) => [
        n,
        (await db.table(n).toArray())
          // Every planner action stamps its run (`planner.lastRun`, device-local); the rest is the person's data.
          .filter(
            (r: { deletedAt?: number | null; key?: string }) =>
              r.deletedAt == null && r.key !== 'planner.lastRun',
          )
          .map((r: Record<string, unknown>) => {
            // The envelope's clocks move on a restore; what the person sees is the content.
            const { updatedAt: _u, _f, ...rest } = r;
            return rest;
          })
          .sort((a, b) => String(a.id ?? a.key).localeCompare(String(b.id ?? b.key))),
      ]),
    ),
  );

let stopFinance: () => void;
beforeEach(async () => {
  setNow(() => new Date(2026, 10, 9, 10, 0).getTime());
  bus.clear();
  for (const n of TABLES) await db.table(n).clear();
  resetUndoJournal();
  stopFinance = startFinance();
});
afterEach(() => {
  vi.restoreAllMocks();
  stopFinance();
  setNow();
});

async function invoice(payee: string, over: Record<string, unknown> = {}) {
  return saveInvoice(
    null,
    invoiceSchema.parse({ payee, amountMinor: 10000, dueDate: '2026-11-05', ...over }),
  );
}

describe('a tick on an invoice in the plan', () => {
  it('pays it as of today; the undo takes back booking and next invoice, keeps parts and defaults', async () => {
    // Defaults exist before: an earlier invoice was paid by hand (finance created account and category then).
    const earlier = await invoice('Hausverwaltung');
    await markPaid(earlier.id, '2026-11-01');
    const accounts = (await db.table('finance_account').toArray()).map((a) => a.id);
    expect(accounts.length).toBeGreaterThan(0);
    const inv = await invoice('Stadtwerke', { repeat: 'monthly' });
    await addPayment(inv.id, 4000, '2026-11-02');
    const before = await snapshot();

    expect(await markDone(entry('invoices', inv.id, 'Stadtwerke bezahlen'), {})).toBe(true);
    const paid = await invoiceRepo.get(inv.id);
    expect(paid?.status).toBe('paid');
    expect(paid?.paidAt).toBe(TODAY);
    expect(await db.table('finance_transaction').get(invoiceTransactionId(inv.id))).toBeTruthy();
    expect(
      (await invoiceRepo.active().toArray()).some(
        (i) => i.repeatOf === inv.id && i.status === 'open',
      ),
    ).toBe(true);
    expect(undoDepth()).toBe(1);

    await undoLast();
    expect(await snapshot()).toEqual(before);
    expect((await invoiceRepo.get(inv.id))?.status).toBe('open');
    const booking = await db.table('finance_transaction').get(invoiceTransactionId(inv.id));
    expect(booking == null || booking.deletedAt != null).toBe(true);
    expect(
      await db
        .table('finance_transaction')
        .get(invoiceTransactionId(inv.id, paid!.payments![0]!.id)),
    ).toMatchObject({ amountMinor: 4000, deletedAt: null });
    expect((await db.table('finance_account').toArray()).map((a) => a.id)).toEqual(accounts);
  });

  it('a single tick says what happened to money (P18c); several say it once (P18b)', async () => {
    useUiStore.setState({ toasts: [] });
    const toasts = () => useUiStore.getState().toasts.map((x) => x.message);
    const a = await invoice('Stadtwerke');
    const b = await invoice('Telefon');
    await markDone(entry('invoices', a.id, 'Stadtwerke bezahlen'), {});
    expect(toasts().at(-1)).toBe('Erledigt, als heute bezahlt.');
    await undoLast();
    await doneMany([entry('invoices', a.id, 'a'), entry('invoices', b.id, 'b')], {});
    expect(toasts().at(-1)).toBe('2 erledigt, Rechnungen als heute bezahlt.');
    // A batch of one invoice is a single tick (P18c).
    await undoLast();
    await doneMany([entry('invoices', b.id, 'b')], {});
    expect(toasts().at(-1)).toBe('Erledigt, als heute bezahlt.');
  });

  it('a batch that fails after paying one invoice takes the payment back: open, no booking, no next invoice', async () => {
    const a = await invoice('Stadtwerke', { repeat: 'monthly' });
    const b = await invoice('Telefon');
    const before = await snapshot();
    const src = (await getManifest('invoices')!.contributions!.plannable!()).default;
    const real = src.onDone!.bind(src);
    let n = 0;
    vi.spyOn(src, 'onDone').mockImplementation(async (id: string) => {
      n += 1;
      if (n === 2) throw new Error('source failed');
      return real(id);
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await doneMany([entry('invoices', a.id, 'a'), entry('invoices', b.id, 'b')], {})).toBe(
      false,
    );
    expect(await snapshot()).toEqual(before);
    expect((await invoiceRepo.get(a.id))?.status).toBe('open');
    expect(undoDepth()).toBe(0);
  });
});

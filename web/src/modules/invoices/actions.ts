import { withBlob } from '@/core/blobs';
import { changedFields } from '@/core/db/patch';
import { untouchedSinceCreated } from '@/core/db/repo';
import type { Stored } from '@/core/db/types';
import { bus } from '@/core/events';
import { today } from '@/core/time/dates';
import { randomId } from '@/core/db/util';
import { attachmentKey } from './pay';
import { fullyCovered, nextDueDate, remainingMinor } from './logic';
import { invoiceRepo } from './repo';
import type { Invoice } from './schema';

async function announcePaid(invoice: Stored<Invoice>, bookedBy?: string): Promise<void> {
  await bus.emit('invoice.paid', {
    ...(bookedBy ? { bookedBy } : {}),
    invoiceId: invoice.id,
    payee: invoice.payee,
    // Part payments were announced (and booked) on their own: this carries what was still open.
    amountMinor: remainingMinor(invoice),
    paidAt: invoice.paidAt ?? today(),
    note: invoice.note,
    ...(invoice.currency ? { currency: invoice.currency } : {}),
  });
}

/** Invoices created by `repeat` from `id` that are still open (nothing was done with them yet). */
async function openSuccessors(id: string): Promise<Stored<Invoice>[]> {
  return (await invoiceRepo.active().toArray()).filter(
    (i) => i.repeatOf === id && i.status === 'open',
  );
}

/** Due date of the first invoice of the series (`repeatOf` back to its start; deleted ones count too). */
async function seriesStart(invoice: Stored<Invoice>): Promise<string> {
  const byId = new Map((await invoiceRepo.table.toArray()).map((i) => [i.id, i]));
  const seen = new Set<string>();
  let cur = invoice;
  while (cur.repeatOf && !seen.has(cur.id)) {
    seen.add(cur.id);
    const prev = byId.get(cur.repeatOf);
    if (!prev) break;
    cur = prev;
  }
  return cur.dueDate;
}

/**
 * The id of the invoice that follows `id`: the same on every device, so two devices that mark the same invoice paid
 * before they sync end up with one next invoice, not two. One that was deleted (its invoice was reopened) keeps its id
 * as a tombstone; the next try then takes the following one.
 */
async function nextId(id: string): Promise<string> {
  for (let n = 0; ; n++) {
    const text = new TextEncoder().encode(`invoice-next|${id}|${n}`);
    const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', text));
    const next = [...hash.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('');
    if (!(await invoiceRepo.table.get(next))) return next;
  }
}

/**
 * A repeating invoice that was paid brings the next one: same payee, amount, reference and
 * repeat, due one period later, open. Paying again never creates a second one.
 */
async function createNext(invoice: Stored<Invoice>): Promise<void> {
  if (!invoice.repeat) return;
  const existing = (await invoiceRepo.active().toArray()).some((i) => i.repeatOf === invoice.id);
  if (existing) return;
  const next = {
    payee: invoice.payee,
    amountMinor: invoice.amountMinor,
    ...(invoice.currency ? { currency: invoice.currency } : {}),
    dueDate: nextDueDate(invoice.dueDate, invoice.repeat, await seriesStart(invoice)),
    status: 'open' as const,
    reference: invoice.reference,
    note: invoice.note,
    repeat: invoice.repeat,
    repeatOf: invoice.id,
    // The bank details stay for the next one; payments, reminder level and the file belong to this one.
    ...(invoice.iban ? { iban: invoice.iban } : {}),
    ...(invoice.bic ? { bic: invoice.bic } : {}),
  };
  await invoiceRepo.create(next, { id: await nextId(invoice.id) });
}

/** Marks an invoice as paid and tells other modules (finance books the expense). */
export async function markPaid(id: string, paidAt: string = today()): Promise<void> {
  const invoice = await invoiceRepo.update(id, { status: 'paid', paidAt });
  await announcePaid(invoice);
  await createNext(invoice);
}

/**
 * Finance's import found the booking that paid an open invoice (`invoice.settleRequested`): marked paid on that day,
 * announced with `bookedBy` so finance books nothing more. Already paid: nothing happens.
 */
export async function settleByBooking(id: string, date: string, bookingId: string): Promise<void> {
  const current = await invoiceRepo.get(id);
  if (!current || current.status !== 'open') return;
  const invoice = await invoiceRepo.update(id, { status: 'paid', paidAt: date });
  await announcePaid(invoice, bookingId);
  await createNext(invoice);
}

/**
 * The import that settled it was undone: open again, and the next invoice it brought goes (while still open).
 * No `invoice.unpaid`: the import's own undo takes its booking back, every other booking stays untouched.
 */
export async function unsettleByBooking(id: string, date: string): Promise<void> {
  const current = await invoiceRepo.get(id);
  // Only the settle of that import: paid on another day (by hand, meanwhile) stays paid.
  if (!current || current.status !== 'paid' || current.paidAt !== date) return;
  await invoiceRepo.update(id, { status: 'open', paidAt: undefined });
  // The next invoice it brought goes only while nobody touched it.
  for (const next of await openSuccessors(id))
    if (untouchedSinceCreated(next)) await invoiceRepo.remove(next.id);
}

/** Reopens a paid invoice; finance removes the expense it booked, and so does the next invoice it brought (while still open). */
export async function markOpen(id: string): Promise<void> {
  await invoiceRepo.update(id, { status: 'open', paidAt: undefined });
  await bus.emit('invoice.unpaid', { invoiceId: id });
  for (const next of await openSuccessors(id)) await invoiceRepo.remove(next.id);
}

/**
 * Creates or changes an invoice. `base` is the record as the editor opened it: only the fields that
 * differ from it are written, so a change made meanwhile elsewhere is kept. Editing a paid invoice
 * re-announces it so the booked expense stays in sync.
 */
export async function saveInvoice(
  id: string | null,
  data: Invoice,
  base?: Invoice,
  /** A newly chosen attachment: saved with the invoice, or neither is. */
  file?: Blob,
): Promise<Stored<Invoice>> {
  const patch = base ? changedFields(base, data) : data;
  const key = id ?? randomId();
  const write = () => (id ? invoiceRepo.update(id, patch) : invoiceRepo.create(data, { id: key }));
  const saved = file ? await withBlob(attachmentKey(key), file, write) : await write();
  if (saved.status === 'paid') await announcePaid(saved);
  else if (saved.payments?.length && fullyCovered(saved)) {
    // The amount was lowered to what the part payments already cover: nothing is left to pay.
    const last = saved.payments
      .map((p) => p.date)
      .sort()
      .at(-1);
    await markPaid(saved.id, last);
    return (await invoiceRepo.get(saved.id)) ?? saved;
  }
  return saved;
}

/**
 * Records a part payment (capped at what is still open) and tells finance to book it. The payment
 * that covers the rest marks the invoice as paid (and creates the next one of a repeating invoice).
 */
export async function addPayment(
  id: string,
  amountMinor: number,
  date: string = today(),
): Promise<{ id: string; amountMinor: number } | undefined> {
  const invoice = await invoiceRepo.get(id);
  if (!invoice || invoice.status !== 'open') return undefined;
  const amount = Math.min(amountMinor, remainingMinor(invoice));
  if (amount < 1) return undefined;
  const payment = { id: randomId(), date, amountMinor: amount };
  const updated = await invoiceRepo.update(id, {
    payments: [...(invoice.payments ?? []), payment],
  });
  await bus.emit('invoice.payment', {
    invoiceId: id,
    paymentId: payment.id,
    payee: invoice.payee,
    amountMinor: amount,
    date,
    note: invoice.note,
    ...(invoice.currency ? { currency: invoice.currency } : {}),
  });
  if (fullyCovered(updated)) await markPaid(id, date);
  return payment;
}

/** Removes a part payment again (finance removes its booking); a paid invoice becomes open. */
export async function removePayment(id: string, paymentId: string): Promise<void> {
  const invoice = await invoiceRepo.get(id);
  if (!invoice) return;
  const payments = (invoice.payments ?? []).filter((p) => p.id !== paymentId);
  if (payments.length === (invoice.payments ?? []).length) return;
  await invoiceRepo.update(id, { payments: payments.length ? payments : undefined });
  await bus.emit('invoice.paymentRemoved', { invoiceId: id, paymentId });
  if (invoice.status === 'paid') await markOpen(id);
}

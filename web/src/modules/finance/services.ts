import { bus } from '@/core/events';
import type { EventMap } from '@/core/events/events';
import type { Repo } from '@/core/db/repo';
import type { Transaction } from './schema';
import { buildTransfer, requestedTransferIds, transferValid } from './transfer';
import { currencyOf } from '@/core/money';
import { today } from '@/core/time/dates';
import { undoableWithToast } from '@/core/undo/withToast';
import { t } from '@/strings';
import { paidInvoiceBookingOn } from '@/modules/invoices/public';
import { getSettings } from '@/core/settings/settings';
import { addDaysStr, daysBetween } from '@/core/time/dates';
import { listSubscriptionCharges } from '@/modules/subscriptions/public';
import { chargeAlreadyBooked } from './subscriptionLink';
import { settings } from './settings';
import { accountRepo } from './repo';
import { nextRepeatDate, occurrenceDue, planRepeats, seriesAnchor, seriesAnchors } from './logic';
import { mainIncomeRoot } from './income';
import { normalizePayee } from './rules';
import { invoiceTransactionId } from './free';
import {
  categoryRepo,
  ensureDefaults,
  INVOICE_CATEGORY_ID,
  SUBSCRIPTIONS_CATEGORY_ID,
  primaryAccountId,
  transactionRepo,
} from './repo';
import { startFolderWatch } from './intake/folderWatch';
import { startSharedIntake } from './intake/shared';
import { startPaymentNotes } from './notes/suggestions';
import { tFinance } from '@/strings.finance';

/** Transaction ids derived from invoice ids make bookings idempotent and convergent across devices. */
export { invoiceTransactionId };

/** Books (or updates) the expense for a paid invoice. */
export async function bookInvoiceExpense(p: {
  invoiceId: string;
  payee: string;
  amountMinor: number;
  paidAt: string;
  note?: string;
  currency?: string;
  /** Set for a part payment: it gets its own booking next to the one for the rest. */
  paymentId?: string;
}): Promise<void> {
  await ensureDefaults();
  const id = invoiceTransactionId(p.invoiceId, p.paymentId);
  const existing = await transactionRepo.table.get(id);
  if (existing) {
    if (existing.deletedAt !== null) await transactionRepo.restore(id);
    // Keep account and category the user may have changed; only sync what the invoice owns.
    await transactionRepo.update(id, {
      amountMinor: p.amountMinor,
      date: p.paidAt,
      payee: p.payee,
      note: p.note,
    });
    return;
  }
  const categoryId = (await categoryRepo.get(INVOICE_CATEGORY_ID))
    ? INVOICE_CATEGORY_ID
    : undefined;
  await transactionRepo.create(
    {
      accountId: await primaryAccountId(currencyOf(p.currency)),
      categoryId,
      kind: 'expense',
      amountMinor: p.amountMinor,
      date: p.paidAt,
      payee: p.payee,
      note: p.note,
      sourceRef: `invoice:${p.invoiceId}`,
    },
    { id },
  );
}

/** How many days a series' booking may lie from the payment day and still stand for it. */
export const REPEAT_COVER_DAYS = 7;

type CoverBooking = Pick<
  Transaction,
  'repeat' | 'repeatOf' | 'kind' | 'amountMinor' | 'payee' | 'date' | 'accountId' | 'transferId'
> & { id: string };

/**
 * A living repeating series (rent, insurance) with the same payee and amount, on an account of the invoice's
 * currency, whose booking or next occurrence lies within ±7 days of the payment, already stands for this payment:
 * booking the paid invoice too would count it twice. A series that ended (no booking carries `repeat` any more)
 * and a booking months away stand for nothing.
 */
export function repeatCovers(
  p: { payee: string; amountMinor: number; paidAt: string; currency?: string },
  txs: readonly CoverBooking[],
  accounts: readonly { id: string; currency?: string }[],
): boolean {
  const payee = normalizePayee(p.payee);
  if (!payee) return false;
  const currency = currencyOf(p.currency);
  const inCurrency = new Set(accounts.filter((a) => currencyOf(a) === currency).map((a) => a.id));
  const same = (x: CoverBooking) =>
    x.kind === 'expense' &&
    !x.transferId &&
    inCurrency.has(x.accountId) &&
    x.amountMinor === p.amountMinor &&
    normalizePayee(x.payee ?? '') === payee;
  const near = (date: string) => Math.abs(daysBetween(date, p.paidAt)) <= REPEAT_COVER_DAYS;
  const heads = txs.filter((x) => x.repeat && same(x));
  const living = new Set(heads.map((x) => x.repeatOf ?? x.id));
  if (txs.some((x) => living.has(x.repeatOf ?? x.id) && same(x) && near(x.date))) return true;
  const anchors = seriesAnchors(txs);
  const last = addDaysStr(p.paidAt, REPEAT_COVER_DAYS);
  return heads.some((head) => {
    let date = occurrenceDue(head);
    for (let i = 0; i < 60 && date <= last; i++) {
      if (near(date)) return true;
      date = nextRepeatDate(date, head.repeat!, seriesAnchor(head, anchors));
    }
    return false;
  });
}

export async function coveredByRepeatingBooking(p: {
  payee: string;
  amountMinor: number;
  paidAt: string;
  currency?: string;
}): Promise<boolean> {
  const [txs, accounts] = await Promise.all([
    transactionRepo.active().toArray(),
    accountRepo.active().toArray(),
  ]);
  return repeatCovers(p, txs, accounts);
}

/** Removes the expense of a reopened invoice. */
export async function removeInvoiceExpense(invoiceId: string): Promise<void> {
  const id = invoiceTransactionId(invoiceId);
  if (await transactionRepo.get(id)) await transactionRepo.remove(id);
}

/**
 * Books the next entries of repeating bookings (rent, a weekly income) whose date has come; not the main income. Runs when the
 * module starts; a toast says how many were added and offers "Rückgängig".
 */
export async function bookDueRepeats(): Promise<number> {
  const [all, accounts] = await Promise.all([
    transactionRepo.active().toArray(),
    accountRepo.active().toArray(),
  ]);
  // Only the main income waits for "Ist da" (CONCEPT §1.3); every other income and every expense books itself.
  const main = mainIncomeRoot(accounts, all);
  const heads = all.filter((x) => x.repeat && (x.repeatOf ?? x.id) !== main);
  const { create, clear } = planRepeats(heads, today(), seriesAnchors(all));
  const fresh: typeof create = [];
  for (const p of create) if (!(await transactionRepo.table.get(p.id))) fresh.push(p);
  if (fresh.length === 0 && clear.length === 0) return 0;
  const message = tFinance.repeatBooked(fresh.length);
  const apply = () =>
    keepBooked(async () => {
      // The new entry first: a paid invoice asking meanwhile (`coveredByRepeatingBooking`) must find the series,
      // or it is booked a second time; and a run that breaks off in between does not end the series.
      for (const p of fresh) await transactionRepo.create(p.data, { id: p.id });
      for (const id of clear) await transactionRepo.update(id, { repeat: undefined });
    });
  if (fresh.length > 0) await undoableWithToast(message, message, apply);
  else await apply();
  return fresh.length;
}

/** Booking id of a subscription charge: the same charge books once on every device, and a deleted one is not brought back. */
export const subscriptionTransactionId = (subscriptionId: string, date: string): string =>
  `sub-${subscriptionId}-${date}`;

/** Charges younger than this are booked when the setting is on (older ones are history, not news). */
const SUBSCRIPTION_BOOK_DAYS = 31;

/**
 * With the setting "Abo-Abbuchungen buchen" on: books the charges of the last month that no booking
 * stands for yet (same service and amount within three days, e.g. from a bank import). Idempotent by
 * id; a booking the user deleted stays deleted. A toast says how many and offers "Rückgängig".
 */
export async function bookDueSubscriptionCharges(): Promise<number> {
  const prefs = await getSettings('module.finance', settings.schema, settings.defaults);
  if (!prefs.bookSubscriptions) return 0;
  const day = today();
  const from = addDaysStr(day, -SUBSCRIPTION_BOOK_DAYS);
  const accounts = await accountRepo.active().toArray();
  const currencies = [...new Set(accounts.map((a) => currencyOf(a)))];
  const existing = await transactionRepo.active().toArray();
  const fresh: {
    id: string;
    currency: string;
    name: string;
    subscriptionId: string;
    amountMinor: number;
    date: string;
  }[] = [];
  for (const currency of currencies) {
    for (const c of await listSubscriptionCharges(from, day, currency)) {
      const id = subscriptionTransactionId(c.subscriptionId, c.date);
      if (await transactionRepo.table.get(id)) continue;
      if (chargeAlreadyBooked(c, existing)) continue;
      fresh.push({ ...c, id, currency });
    }
  }
  if (fresh.length === 0) return 0;
  await ensureDefaults();
  const category = (await categoryRepo.get(SUBSCRIPTIONS_CATEGORY_ID))
    ? SUBSCRIPTIONS_CATEGORY_ID
    : undefined;
  const message = t.finance.ext.subBooked(fresh.length);
  await undoableWithToast(message, message, () =>
    keepBooked(async () => {
      for (const c of fresh)
        await transactionRepo.create(
          {
            accountId: await primaryAccountId(c.currency),
            categoryId: category,
            kind: 'expense',
            amountMinor: c.amountMinor,
            date: c.date,
            payee: c.name,
            sourceRef: `subscription:${c.subscriptionId}`,
          },
          { id: c.id },
        );
    }),
  );
  return fresh.length;
}

/**
 * A booking run that fails halfway keeps what it booked and does not throw: the ids are fixed, and a rolled-back
 * booking (`undoable` takes a failed action back) would stay a tombstone that the next start skips like a booking
 * the user deleted. The rest books on the next start.
 */
async function keepBooked(book: () => Promise<void>): Promise<void> {
  try {
    await book();
  } catch (e) {
    console.error('[finance] booking stopped', e instanceof Error ? e.name : 'error');
  }
}

/**
 * `transfer.requested` (a Budgets deposit, hand-off 03): books the two halves `trf-<id>-out` / `trf-<id>-in` once.
 * Idempotent by id: halves that exist change nothing, a deleted half stays deleted (as subscription charges);
 * `undo` removes both. Two own accounts of one currency only, never the same one twice.
 */
export async function bookRequestedTransfer(
  p: EventMap['transfer.requested'],
  repo: Repo<Transaction> = transactionRepo,
): Promise<void> {
  const ids = requestedTransferIds(p.id);
  if (p.undo) {
    for (const id of [ids.out, ids.in]) if (await repo.get(id)) await repo.remove(id);
    return;
  }
  if (await repo.table.get(ids.out)) return;
  if (await repo.table.get(ids.in)) return;
  const draft = {
    fromAccountId: p.fromAccountId,
    toAccountId: p.toAccountId,
    amountMinor: p.amountMinor,
    date: p.date,
    note: p.note,
  };
  if (!transferValid(draft)) return;
  const [from, to] = await Promise.all([
    accountRepo.get(p.fromAccountId),
    accountRepo.get(p.toAccountId),
  ]);
  if (!from || !to || currencyOf(from) !== currencyOf(to)) return;
  const halves = buildTransfer(draft, p.id);
  await repo.create(halves.out, { id: ids.out });
  await repo.create(halves.in, { id: ids.in });
}

/** Runs while the finance module is enabled: reacts to invoice events from the bus. */
export default function start(): () => void {
  void bookDueRepeats().then(() => bookDueSubscriptionCharges());
  const offPaid = bus.on('invoice.paid', async (p) => {
    // An imported booking already pays it (finance's own import asked invoices to mark it paid): nothing more to book.
    if (p.bookedBy) return;
    // Only while Finances is on (this service runs only then) and the user keeps the invoice
    // setting on; an existing booking of this invoice is left to `bookInvoiceExpense` (idempotent).
    if (!(await paidInvoiceBookingOn())) return;
    // Part payments covered everything: nothing is left to book (and an earlier booking of the rest goes).
    if (p.amountMinor < 1) return removeInvoiceExpense(p.invoiceId);
    if (!(await transactionRepo.table.get(invoiceTransactionId(p.invoiceId))))
      if (await coveredByRepeatingBooking(p)) return;
    await bookInvoiceExpense(p);
  });
  const offUnpaid = bus.on('invoice.unpaid', ({ invoiceId }) => removeInvoiceExpense(invoiceId));
  const offPayment = bus.on('invoice.payment', async (p) => {
    if (!(await paidInvoiceBookingOn())) return;
    await bookInvoiceExpense({ ...p, paidAt: p.date });
  });
  const offPaymentRemoved = bus.on('invoice.paymentRemoved', async ({ invoiceId, paymentId }) => {
    const id = invoiceTransactionId(invoiceId, paymentId);
    if (await transactionRepo.get(id)) await transactionRepo.remove(id);
  });
  const offTransfer = bus.on('transfer.requested', (p) => bookRequestedTransfer(p));
  // Package 4b, while the app runs: bank files shared from another app, and the watched folder (desktop, off).
  const offShared = startSharedIntake();
  const offFolder = startFolderWatch();
  // Package 5 (Android APK): payment suggestions are drained from the plugin on start and on every return to the app.
  const offNotes = startPaymentNotes();
  return () => {
    offNotes();
    offShared();
    offFolder();
    offTransfer();
    offPaid();
    offUnpaid();
    offPayment();
    offPaymentRemoved();
  };
}

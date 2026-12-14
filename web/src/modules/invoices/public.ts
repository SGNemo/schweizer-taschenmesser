/**
 * Read-only API for modules that are allowed to look at invoices (finance).
 * Everything else must use the event bus (`invoice.paid`, `invoice.unpaid`).
 */
import { currencyOf, mainCurrency, sumMinor } from '@/core/money';
import { toDateString } from '@/core/time/now';
import { addDaysStr } from '@/core/time/dates';
import { getSettings } from '@/core/settings/settings';
import { claimMinor, remainingMinor } from './logic';
import { hardDue } from './plannable';
import { invoiceRepo } from './repo';
import { settings } from './settings';

export interface OpenInvoice {
  id: string;
  payee: string;
  /** What is still claimed: the rest after part payments, or a noted reminder's amount with fees. */
  amountMinor: number;
  /** The rest without the reminder's fees, set only when a reminder claims something else. */
  plainMinor?: number;
  currency: string;
  /** The deadline that holds: a noted reminder's own one, else the invoice's. */
  dueDate: string;
  /** The earliest day a booking can have paid it ('YYYY-MM-DD'): the invoice's own date, see `paymentFrom`. */
  date: string;
  reference?: string;
}

/** Without a date of its own, an invoice may have been issued up to this many days before its deadline. */
export const ISSUE_LOOKBACK_DAYS = 30;

/**
 * The earliest day a payment of the invoice can lie on: the date printed on it; unknown, the earlier of the day it
 * was entered and 30 days before its deadline (an invoice entered after it was paid still finds its booking).
 */
export function paymentFrom(i: { issueDate?: string; dueDate: string; createdAt: number }): string {
  if (i.issueDate) return i.issueDate;
  const entered = toDateString(new Date(i.createdAt));
  const back = addDaysStr(i.dueDate, -ISSUE_LOOKBACK_DAYS);
  return back < entered ? back : entered;
}

export async function listOpenInvoices(): Promise<OpenInvoice[]> {
  const all = await invoiceRepo.active().toArray();
  return (
    all
      .filter((i) => i.status === 'open')
      // What is still to pay: part payments are booked already and must not count twice.
      .map((i) => {
        const rest = remainingMinor(i);
        const claim = claimMinor(i);
        return {
          id: i.id,
          payee: i.payee,
          amountMinor: claim,
          ...(claim !== rest && rest > 0 ? { plainMinor: rest } : {}),
          currency: currencyOf(i.currency),
          dueDate: hardDue(i),
          date: paymentFrom(i),
          ...(i.reference ? { reference: i.reference } : {}),
        };
      })
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
  );
}

/** Open invoices in one currency (the main currency by default); other currencies never count into it. */
export async function sumOpenInvoices(currency: string = mainCurrency()): Promise<number> {
  return sumMinor(
    (await listOpenInvoices()).filter((i) => i.currency === currency).map((i) => i.amountMinor),
  );
}

/** Does the user want a paid invoice booked as an expense (Rechnungen → Einstellungen)? */
export async function paidInvoiceBookingOn(): Promise<boolean> {
  return (
    (await getSettings('module.invoices', settings.schema, settings.defaults)).bookWhenPaid !==
    false
  );
}

/** Runs while the invoices module is enabled: answers finance's import (`invoice.settleRequested`). */
import { bus } from '@/core/events';
import { settleByBooking, unsettleByBooking } from './actions';

export default function start(): () => void {
  return bus.on('invoice.settleRequested', async ({ invoiceId, date, bookingId, undo }) => {
    if (undo) await unsettleByBooking(invoiceId, date);
    else await settleByBooking(invoiceId, date, bookingId);
  });
}

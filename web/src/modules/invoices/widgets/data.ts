import { notDeleted } from '@/core/db/repo';
import { sortInvoices } from '../logic';
import { invoiceRepo } from '../repo';

/** The widget's data: the open invoices, in the list's order (through the `status` index: paid ones are never read). */
export async function loadOpenInvoices() {
  return sortInvoices(
    (await invoiceRepo.table.where('status').equals('open').toArray()).filter(notDeleted),
  );
}

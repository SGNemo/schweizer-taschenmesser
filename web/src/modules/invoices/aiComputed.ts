import { formatTotals, sumByCurrency } from '@/core/money';
import type { AiComputedResult } from '@/core/modules/types';
import { formatDay } from '@/core/time/dates';
import { tAi } from '@/strings.ai';
import { listOpenInvoices } from './public';
import { tInvoices } from '@/strings.invoices';

export default async function compute(name: string): Promise<AiComputedResult | undefined> {
  if (name !== 'open') return undefined;
  const open = await listOpenInvoices();
  const lines: AiComputedResult['lines'] = [
    { label: tAi.computed.openCount, value: String(open.length) },
    { label: tAi.computed.openTotal, value: formatTotals(sumByCurrency(open)) },
  ];
  const next = open[0];
  if (next) {
    lines.push({
      label: tAi.computed.nextDue,
      value: `${next.payee}, ${formatDay(next.dueDate, 'EEE, d. MMM yyyy')}`,
    });
  }
  return { title: tInvoices.title, lines };
}

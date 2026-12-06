import { useLiveQuery } from 'dexie-react-hooks';
import { formatMoney } from '@/core/money';
import { today } from '@/core/time/dates';
import { dueState } from '@/core/time/due';
import { t } from '@/strings';
import { Amount, DueList, SensitiveValue } from '@/ui';
import { openTotalText, remainingMinor, sortInvoices } from '../logic';
import { payWithUndo } from '../quickActions';
import { invoiceRepo } from '../repo';
import { tInvoices } from '@/strings.invoices';

export default function DueInvoicesWidget() {
  const open = useLiveQuery(
    async () =>
      sortInvoices(await invoiceRepo.active().toArray()).filter((i) => i.status === 'open'),
    [],
  );
  const day = today();
  const rows = (open ?? []).map((i) => ({ i, s: dueState(i.dueDate, day) }));
  const overdue = rows.filter((r) => r.s.tone === 'overdue').length;
  // "Werte ausblenden": the sum line is the card's figure to reveal (its note keeps the count without amounts), every
  // row keeps its name, state and action, only its amount is the dots.
  return (
    <DueList
      loading={!open}
      empty={tInvoices.widgetEmpty}
      emptyAction={{ label: t.homeEmpty.invoices, to: '/invoices?new=1' }}
      summary={
        open && open.length > 0 ? (
          <SensitiveValue compact note={tInvoices.ext.head.context(open.length, overdue)}>
            {t.widgets.invoicesSummary(openTotalText(open), overdue)}
          </SensitiveValue>
        ) : undefined
      }
      entries={rows.map(({ i, s }) => ({
        key: i.id,
        title: i.payee,
        amount: <Amount>{formatMoney(remainingMinor(i), i.currency)}</Amount>,
        tone: s.tone,
        // C27/N08: an overdue invoice shows the day it was due (the shared `dueState` label), never a count.
        label: s.label,
        action: { label: `${tInvoices.markPaid}: ${i.payee}`, run: () => void payWithUndo(i.id) },
      }))}
      moreLabel={t.widgets.more}
    />
  );
}

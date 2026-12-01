import { useLiveQuery } from 'dexie-react-hooks';
import { formatMoney } from '@/core/money';
import { today } from '@/core/time/dates';
import { dueState } from '@/core/time/due';
import { t } from '@/strings';
import { DueList, SensitiveValue } from '@/ui';
import { openTotalText, remainingMinor, sortInvoices } from '../logic';
import { payWithUndo } from '../quickActions';
import { invoiceRepo } from '../repo';

export default function DueInvoicesWidget() {
  const open = useLiveQuery(
    async () =>
      sortInvoices(await invoiceRepo.active().toArray()).filter((i) => i.status === 'open'),
    [],
  );
  const day = today();
  const rows = (open ?? []).map((i) => ({ i, s: dueState(i.dueDate, day) }));
  const overdue = rows.filter((r) => r.s.tone === 'overdue').length;
  const list = (
    <DueList
      loading={!open}
      empty={t.invoices.widgetEmpty}
      emptyAction={{ label: t.homeEmpty.invoices, to: '/invoices?new=1' }}
      summary={
        open && open.length > 0
          ? t.widgets.invoicesSummary(openTotalText(open), overdue)
          : undefined
      }
      entries={rows.map(({ i, s }) => ({
        key: i.id,
        title: i.payee,
        amount: formatMoney(remainingMinor(i), i.currency),
        tone: s.tone,
        // C27/N08: an overdue invoice shows the day it was due (the shared `dueState` label), never a count.
        label: s.label,
        action: { label: `${t.invoices.markPaid}: ${i.payee}`, run: () => void payWithUndo(i.id) },
      }))}
      moreLabel={t.widgets.more}
    />
  );
  // "Werte ausblenden": the list's sum and row amounts are plain text, so the card is one figure to reveal (as the
  // finance card); its note keeps what matters without amounts. Never the loading or empty state.
  if (!open || open.length === 0) return list;
  return (
    <SensitiveValue note={t.invoices.ext.head.context(open.length, overdue)}>{list}</SensitiveValue>
  );
}

import type { Stored } from '@/core/db/types';
import { formatMoney } from '@/core/money';
import { formatDay } from '@/core/time/dates';
import { t } from '@/strings';
import { Button, DetailPanel, SensitiveValue } from '@/ui';
import { useCurrency } from '../currency';
import { signed } from '../logic';
import type { Transaction } from '../schema';
import type { FinanceData } from '../types';
import { tFinance } from '@/strings.finance';

/**
 * The booking picked in the list, in the panel of the wide page (master–detail): what it is, its amount and the
 * few facts that tell it apart. Changing it is the dialog behind "Bearbeiten" (deleting too, or the row's menu); every number here is the
 * booking's own.
 */
export function TransactionDetail({
  tx,
  data,
  onEdit,
  onClose,
}: {
  tx: Stored<Transaction>;
  data: FinanceData;
  onEdit: () => void;
  onClose: () => void;
}) {
  const currency = useCurrency();
  const e = t.finance.ext.detail;
  const category = data.categories.find((c) => c.id === tx.categoryId);
  const account = data.accounts.find((a) => a.id === tx.accountId);
  const title = tx.payee || tx.note || category?.name || '–';
  const facts = [
    { label: tFinance.account, value: account?.name ?? '–' },
    {
      label: tFinance.category,
      value: tx.splits?.length
        ? t.finance.ext.split.parts(tx.splits.length)
        : (category?.name ?? tFinance.noCategory),
    },
    ...(tx.note && tx.note !== title ? [{ label: t.form.note, value: tx.note }] : []),
    ...(tx.repeat ? [{ label: tFinance.repeat, value: tFinance.repeatOptions[tx.repeat] }] : []),
  ];
  return (
    <DetailPanel
      testId="booking-detail"
      eyebrow={e.eyebrow(formatDay(tx.date, 'EEEE, d. MMMM yyyy'))}
      title={title}
      figure={
        // "Werte ausblenden": the panel's figure is the view's placeholder; one tap reveals the page.
        <SensitiveValue>
          <span data-testid="booking-detail-amount">
            {tx.kind === 'income' ? '+' : '−'}
            {formatMoney(Math.abs(signed(tx)), currency)}
          </span>
        </SensitiveValue>
      }
      facts={facts}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onEdit} data-row-edit>
            {t.actions.edit}
          </Button>
        </>
      }
    >
      {tx.sourceRef ? (
        <p data-source-note="">
          {tx.sourceRef.startsWith('subscription:')
            ? tFinance.fromSubscription
            : tFinance.fromInvoice}
        </p>
      ) : null}
    </DetailPanel>
  );
}

import { useNavigate } from 'react-router';
import type { Stored } from '@/core/db/types';
import { useAmountMask } from '@/core/focus/maskAmounts';
import { formatMoney } from '@/core/money';
import { formatDay, today } from '@/core/time/dates';
import { dueState } from '@/core/time/due';
import { t } from '@/strings';
import { Button, DetailPanel, NoReadAid, SensitiveValue } from '@/ui';
import { remainingMinor } from '../logic';
import type { Invoice } from '../schema';
import { InvoicePlanMark, useInvoiceLinkFacts } from './InvoiceLinks';
import { tInvoices } from '@/strings.invoices';

/**
 * The invoice picked in the list, in the panel of the wide page (master–detail): payee, what is still open, the
 * date and the payment data. Paying stays the row's own button; changing it is the dialog behind
 * "Bearbeiten"; deleting and copying the payment data stay in the row's menu and in that dialog. An invoice that
 * came from a mail says so („Aus Mail“, „Mahnung aus Mail vom …“: one tap to the thread), and while the planner
 * is on, the day it stands on („Im Plan“).
 */
export function InvoiceDetail({
  invoice: i,
  onEdit,
  onClose,
}: {
  invoice: Stored<Invoice>;
  onEdit: () => void;
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const e = tInvoices.ext;
  const open = i.status === 'open';
  const state = dueState(i.dueDate, today(), { done: !open });
  const rest = remainingMinor(i);
  const money = (minor: number) => formatMoney(minor, i.currency);
  const mask = useAmountMask();
  const linkFacts = useInvoiceLinkFacts(i.id);
  const facts = [
    open
      ? {
          label: tInvoices.dueDate,
          // The row carries the coloured badge ("war am … fällig"); here the same fact is plain text, once.
          value:
            state.tone !== 'later'
              ? `${formatDay(i.dueDate, 'EEEE, d. MMMM yyyy')} · ${state.label}`
              : formatDay(i.dueDate, 'EEEE, d. MMMM yyyy'),
        }
      : { label: tInvoices.paidAt, value: formatDay(i.paidAt ?? i.dueDate, 'd. MMMM yyyy') },
    ...(open && rest !== i.amountMinor
      ? [{ label: e.state.partial, value: mask(e.detail.rest(money(rest), money(i.amountMinor))) }]
      : []),
    // Reference and account number are read character by character: no reading aid on them.
    ...(i.reference
      ? [{ label: e.pay.reference, value: <NoReadAid>{i.reference}</NoReadAid> }]
      : []),
    ...(i.iban ? [{ label: e.pay.iban, value: <NoReadAid>{i.iban}</NoReadAid> }] : []),
    ...(i.repeat ? [{ label: tInvoices.repeat, value: tInvoices.repeatOptions[i.repeat] }] : []),
    ...(i.dunningLevel ? [{ label: e.dunning.label, value: e.dunning.level(i.dunningLevel) }] : []),
    ...(i.note ? [{ label: t.form.note, value: i.note }] : []),
    ...linkFacts,
  ];
  return (
    <DetailPanel
      testId="invoice-detail"
      eyebrow={e.detail.eyebrow}
      title={i.payee}
      figure={
        <span data-testid="invoice-detail-amount">
          <SensitiveValue compact>{money(open ? rest : i.amountMinor)}</SensitiveValue>
        </span>
      }
      facts={facts}
      // „Im Plan · Mi“ (package 10b): its own line under the title; nothing while the invoice is not in the plan.
      mark={<InvoicePlanMark invoiceId={i.id} done={!open} />}
      onClose={onClose}
      actions={
        <>
          {/* Paying and reopening are the row's own button, one click in the list: not repeated here. */}
          <Button onClick={onEdit} data-row-edit>
            {t.actions.edit}
          </Button>
          {!open ? (
            <Button variant="ghost" onClick={() => void navigate(`/finance?open=inv-${i.id}`)}>
              {e.openBooking}
            </Button>
          ) : null}
        </>
      }
    />
  );
}

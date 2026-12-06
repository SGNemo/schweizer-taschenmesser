import { today } from '@/core/time/now';
import { Button } from '@/ui';
import { offerText, planDayLabel, type InvoiceOffer } from '../invoiceRow';
import styles from './mail.module.css';
import { tMail } from '@/strings.mail';

/**
 * The muted second line of an invoice row („Kopf leer“ 3b): payee, amount and date as text – exactly
 * what one tap writes – then one verb, or the quiet word for what is done. A debit has no verb.
 */
export function InvoiceLine({ offer, onAct }: { offer: InvoiceOffer; onAct: () => void }) {
  const { text, late } = offerText(offer, today());
  const line = late ? `${text} · ${late}` : text;
  const verb =
    offer.kind === 'create'
      ? offer.state === 'live'
        ? {
            done: offer.planned
              ? tMail.invoice.inPlan(planDayLabel(offer.planned))
              : tMail.invoice.createdMark,
          }
        : { label: tMail.invoice.create, aria: tMail.invoice.createFor(line) }
      : offer.kind === 'note'
        ? offer.noted
          ? { done: tMail.invoice.notedMark }
          : { label: tMail.invoice.note, aria: tMail.invoice.noteFor(line) }
        : offer.kind === 'check'
          ? { label: tMail.invoice.check, aria: tMail.invoice.checkFor(line) }
          : undefined;
  return (
    <p className={styles.invoiceLine} data-testid="mail-invoice-line">
      <span className={styles.invoiceText}>
        {text}
        {late ? <span className={styles.invoiceLate}> · {late}</span> : null}
        {verb && 'done' in verb ? (
          <span data-testid="mail-invoice-done"> · {verb.done}</span>
        ) : null}
      </span>
      {verb && 'label' in verb ? (
        <Button size="sm" variant="ghost" aria-label={verb.aria} onClick={onAct}>
          {verb.label}
        </Button>
      ) : null}
    </p>
  );
}

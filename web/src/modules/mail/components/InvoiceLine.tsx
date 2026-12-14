import type { ReactNode } from 'react';
import type { MailFinding } from '@/core/connectors/types';
import { dateTimeFormat } from '@/core/i18n/format';
import { formatMoney } from '@/core/money';
import { formatDay } from '@/core/time/dates';
import { today } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { Button, Icon, LeadPlate, type IconName } from '@/ui';
import { CalendarLeaf } from '@/ui/identity';
import { offerText, planDayLabel, type InvoiceOffer } from '../invoiceRow';
import styles from './mail.module.css';
import { tMail } from '@/strings.mail';

const day = (d: string) => formatDay(d, 'd. MMM');

/** One fact of a find with its icon; `tone="late"` is the warning ink with its words (never red: nothing in mail is overdue). */
function FindChip({
  icon,
  children,
  tone,
  testId,
}: {
  icon: IconName;
  children: ReactNode;
  tone?: 'late' | 'done';
  testId?: string;
}) {
  return (
    <span className={styles.findChip} data-tone={tone} data-testid={testId}>
      <Icon name={icon} size={14} />
      <span>{children}</span>
    </span>
  );
}

/**
 * What Nemo found in a mail, as a card under its row (CONCEPT ui-ideas-2026-12 E-Mail, P2): a plate that names the
 * kind, the one large value, one line, up to two chips, and at most one verb at the end.
 */
function FindCard({
  plate,
  figure,
  line,
  chips,
  verb,
  testId,
  kind,
}: {
  plate: ReactNode;
  figure?: ReactNode;
  line?: ReactNode;
  chips?: ReactNode;
  verb?: ReactNode;
  testId: string;
  kind: 'invoice' | 'event';
}) {
  return (
    <div className={styles.find} data-testid={testId} data-find={kind}>
      {plate}
      <span className={styles.findBody}>
        {figure ? <span className={styles.findFigure}>{figure}</span> : null}
        {line ? <span className={styles.findLine}>{line}</span> : null}
        {chips ? <span className={styles.findChips}>{chips}</span> : null}
      </span>
      {verb}
    </div>
  );
}

/**
 * An invoice or payment reminder read from the row („Kopf leer“ 3b) as a card: the amount large, payee (and the
 * reminder's level) as its line, the due day as a chip – exactly what one tap writes – then one verb, or the quiet
 * chip for what is done. A debit has no verb.
 */
export function InvoiceLine({ offer, onAct }: { offer: InvoiceOffer; onAct: () => void }) {
  const todayStr = today();
  const { text, late } = offerText(offer, todayStr);
  const line = late ? `${text} · ${late}` : text;
  const { read } = offer;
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
  const amount = read.amountMinor !== undefined ? formatMoney(read.amountMinor) : undefined;
  // The card's one line: who is paid (a reminder that makes a new invoice names its level), or for a reminder on an
  // open invoice the invoice it belongs to.
  const who =
    offer.kind === 'note'
      ? tMail.invoice.reminderFor(
          offer.match.payee,
          day(offer.match.dueDate),
          formatMoney(offer.match.restMinor),
        )
      : [read.dunning ? tMail.invoice.reminderWord(read.dunning) : undefined, read.payee]
          .filter(Boolean)
          .join(' · ');
  const when =
    offer.kind === 'debit' ? (
      <FindChip icon="repeat">
        {read.date ? tMail.invoice.debit(day(read.date)) : tMail.invoice.debitNoDay}
      </FindChip>
    ) : offer.kind === 'note' ? (
      // The reminder's own demand: its amount and new deadline („92,40 € bis 20. Nov.“).
      amount && read.date ? (
        <FindChip icon="clock">{tMail.invoice.reminderNew(amount, day(read.date))}</FindChip>
      ) : null
    ) : offer.kind === 'check' || !read.date ? null : read.date < todayStr ? (
      <FindChip icon="alert" tone="late">
        {tMail.invoice.late(day(read.date))}
      </FindChip>
    ) : (
      <FindChip icon="clock">{tMail.invoice.due(day(read.date))}</FindChip>
    );
  return (
    <FindCard
      kind="invoice"
      testId="mail-invoice-line"
      plate={<LeadPlate icon="receipt" />}
      figure={amount}
      line={who}
      chips={
        when || (verb && 'done' in verb) ? (
          <>
            {when}
            {verb && 'done' in verb ? (
              <FindChip icon="check" tone="done" testId="mail-invoice-done">
                {verb.done}
              </FindChip>
            ) : null}
          </>
        ) : undefined
      }
      verb={
        verb && 'label' in verb ? (
          <Button size="sm" aria-label={verb.aria} onClick={onAct}>
            {verb.label}
          </Button>
        ) : undefined
      }
    />
  );
}

/** The appointment a mail names (local rules, `analyzeMessage`): a calendar leaf, the day in words, time and place as chips. */
export function EventLine({ finding }: { finding: MailFinding }) {
  // „Bilder: Aufgeräumt“: the leaf is a picture, so the plate shows the calendar icon instead (the day stays as text).
  const tidy = useUiStore((s) => s.pictures === 'tidy');
  if (!finding.date) return null;
  const at = new Date(`${finding.date}T${finding.time ?? '12:00'}:00`);
  const time = finding.time
    ? dateTimeFormat({ hour: '2-digit', minute: '2-digit' }).format(at)
    : undefined;
  const place = finding.place?.trim();
  return (
    <FindCard
      kind="event"
      testId="mail-event-find"
      plate={
        tidy ? (
          <LeadPlate icon="calendar" />
        ) : (
          <span className={styles.findLeaf} aria-hidden="true">
            <CalendarLeaf
              size="sm"
              month={dateTimeFormat({ month: 'short' }).format(at)}
              day={dateTimeFormat({ day: 'numeric' }).format(at)}
            />
          </span>
        )
      }
      figure={formatDay(finding.date, 'EEEE, d. MMMM')}
      line={tMail.finds.event}
      chips={
        time || place ? (
          <>
            {time ? <FindChip icon="clock">{tMail.finds.at(time)}</FindChip> : null}
            {place ? <FindChip icon="mapPin">{place}</FindChip> : null}
          </>
        ) : undefined
      }
    />
  );
}

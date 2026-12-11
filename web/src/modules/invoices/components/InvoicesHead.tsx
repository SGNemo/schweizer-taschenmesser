import type { Stored } from '@/core/db/types';
import { today } from '@/core/time/dates';
import { dueState } from '@/core/time/due';
import { HeroFigure, HeroSlot } from '@/ui/identity';
import { PHONE_QUERY } from '@/ui/Patterns';
import { useMediaQuery } from '@/ui/useMediaQuery';
import { openTotalText } from '../logic';
import type { Invoice } from '../schema';
import { tInvoices } from '@/strings.invoices';

/**
 * The head figure of the invoices page (Identity 4.0): the open sum with one context line. The line leads with what
 * matters – invoices past their date – and then the count, so a line shortened on the phone still says the right
 * thing (finding B2). The invoice due first is the first row of the list, with its own "bezahlt" button: the head
 * repeats neither. With no invoice at all the page's empty state speaks alone (QA 7 E4: "Nichts offen" + "Keine offenen
 * Rechnungen" said the same twice).
 */
export function InvoicesHead({ invoices }: { invoices: Stored<Invoice>[] }) {
  const e = tInvoices.ext.head;
  const phone = useMediaQuery(PHONE_QUERY);
  const day = today();
  const open = invoices.filter((i) => i.status === 'open');
  const overdue = open.filter((i) => dueState(i.dueDate, day).tone === 'overdue').length;
  // Claimed but empty: the head band folds away (it collapses only when its target has no child at all).
  if (invoices.length === 0) return <HeroSlot area="figure">{null}</HeroSlot>;
  return (
    <HeroSlot area="figure">
      <div data-testid="invoices-head">
        {open.length > 0 ? (
          <HeroFigure
            value={openTotalText(open)}
            unit={e.open}
            detail={(phone ? e.contextShort : e.context)(open.length, overdue)}
            sensitive
          />
        ) : (
          <HeroFigure value={e.nothing} />
        )}
      </div>
    </HeroSlot>
  );
}

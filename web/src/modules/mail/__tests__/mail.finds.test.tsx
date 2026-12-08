// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MailFinding } from '@/core/connectors/types';
import type { InvoiceRead } from '@/core/mail/heuristics';
import { setNow } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { EventLine, InvoiceLine } from '../components/InvoiceLine';
import type { InvoiceOffer } from '../invoiceRow';

/** The find cards under a mail row (E1): the invoice card and the appointment card. Invented data. */
const read = (over: Partial<InvoiceRead> = {}): InvoiceRead => ({
  payee: 'Stadtwerke Musterstadt',
  amountMinor: 8430,
  date: '2026-11-20',
  debit: false,
  sure: true,
  mailDate: '2026-11-01',
  ...over,
});

beforeEach(() => setNow(() => new Date(2026, 10, 5, 10, 0).getTime()));
afterEach(() => {
  setNow();
  useUiStore.setState({ pictures: 'playful' });
});

describe('InvoiceLine', () => {
  it('shows amount, payee, a due chip and one verb with its aria-label', async () => {
    const onAct = vi.fn();
    const offer: InvoiceOffer = { kind: 'create', read: read(), id: 'inv-1' };
    render(<InvoiceLine offer={offer} onAct={onAct} />);
    const card = screen.getByTestId('mail-invoice-line');
    expect(card).toHaveTextContent('Stadtwerke Musterstadt');
    expect(card).toHaveTextContent(/84,30/);
    expect(card).toHaveTextContent(/fällig .*20/);
    expect(card.querySelector('[data-tone="late"]')).toBeNull();
    const button = within(card).getByRole('button', { name: /^Rechnung anlegen: / });
    expect(button).toHaveTextContent('Anlegen');
    await userEvent.click(button);
    expect(onAct).toHaveBeenCalledTimes(1);
  });

  it('marks a passed due day with the late chip (warning tone, words)', () => {
    const offer: InvoiceOffer = { kind: 'create', read: read({ date: '2026-10-20' }), id: 'inv-1' };
    render(<InvoiceLine offer={offer} onAct={() => {}} />);
    const late = screen.getByTestId('mail-invoice-line').querySelector('[data-tone="late"]');
    expect(late).not.toBeNull();
    expect(late).toHaveTextContent(/Frist war .*20/);
  });

  it('shows a debit as a chip without a button', () => {
    const offer: InvoiceOffer = {
      kind: 'debit',
      read: read({ debit: true, date: '2026-11-12' }),
    };
    render(<InvoiceLine offer={offer} onAct={() => {}} />);
    const card = screen.getByTestId('mail-invoice-line');
    expect(card).toHaveTextContent(/Abbuchung am .*12/);
    expect(within(card).queryByRole('button')).toBeNull();
  });

  it('shows the done chip instead of a button when the invoice is live', () => {
    const offer: InvoiceOffer = { kind: 'create', read: read(), id: 'inv-1', state: 'live' };
    render(<InvoiceLine offer={offer} onAct={() => {}} />);
    const card = screen.getByTestId('mail-invoice-line');
    expect(within(card).getByTestId('mail-invoice-done')).toHaveTextContent('angelegt');
    expect(within(card).queryByRole('button')).toBeNull();
  });
});

describe('EventLine', () => {
  const finding: MailFinding = {
    ref: 'gmail:m1',
    kind: 'event',
    title: 'Ablesung',
    mailDate: '2026-09-28',
    date: '2026-10-01',
    time: '09:00',
  };

  it('names the day, the event and the time chip', () => {
    render(<EventLine finding={finding} />);
    const card = screen.getByTestId('mail-event-find');
    expect(card).toHaveTextContent('Donnerstag, 1. Oktober');
    expect(card).toHaveTextContent('Termin in dieser Mail');
    expect(card).toHaveTextContent('um 09:00');
    expect(screen.getByTestId('calendar-leaf')).toBeInTheDocument();
  });

  it('shows a plain plate instead of the leaf with pictures tidy', () => {
    useUiStore.setState({ pictures: 'tidy' });
    render(<EventLine finding={finding} />);
    expect(screen.getByTestId('mail-event-find')).toBeInTheDocument();
    expect(screen.queryByTestId('calendar-leaf')).toBeNull();
  });

  it('has no time chip without a time', () => {
    render(<EventLine finding={{ ...finding, time: undefined }} />);
    expect(screen.getByTestId('mail-event-find')).not.toHaveTextContent(/um \d/);
  });
});

// @vitest-environment jsdom
/**
 * „Werte ausblenden“ on every invoices view: with the switch off the formatted amount shows; with it on no amount is
 * in the DOM at all – not in the text, not in an `aria-label` or `title` (screen readers hear „Ausgeblendet“). Editor
 * forms are out of scope (the person opened editing on purpose).
 */
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import type { Stored } from '@/core/db/types';
import { bus } from '@/core/events';
import { setHideValues } from '@/core/focus/hideValues';
import { AMOUNT_IN_TEXT } from '@/core/focus/maskAmounts';
import { RevealScope } from '@/core/focus/reveal';
import { PlanPanelHost } from '@/core/modules/PlanPanelHost';
import { formatMoney } from '@/core/money';
import { setNow } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { addPayment } from '../actions';
import { InvoiceDetail } from '../components/InvoiceDetail';
import { PaymentsSection } from '../components/PaymentsSection';
import PlanPanel from '../components/PlanPanel';
import { PayStep } from '../components/PayStep';
import { invoiceRepo } from '../repo';
import InvoicesPage from '../routes/InvoicesPage';
import type { Invoice } from '../schema';
import DueInvoicesWidget from '../widgets/DueInvoicesWidget';

const mod = (id: string) => ({
  id,
  enabled: true,
  dataPolicy: null,
  createdAt: 1,
  updatedAt: 1,
  deviceId: 't',
  deletedAt: null,
  _f: {},
});

/** Open rest of „Stadtwerke“ after its part payment, its whole sum, the part payment, the other invoices. */
const REST = formatMoney(6430);
const WHOLE = formatMoney(8430);
const PART = formatMoney(2000);
const OTHER = formatMoney(3999);
const PAID = formatMoney(75000);
const ALL = [REST, WHOLE, PART, OTHER, PAID];

let stadtwerke: Stored<Invoice>;

beforeEach(async () => {
  bus.clear();
  for (const name of ['invoices_invoice', '_modules']) await db.table(name).clear();
  await db.table('_modules').bulkPut([mod('invoices'), mod('planner')]);
  await setHideValues(false);
  useUiStore.setState({ toasts: [] });
  setNow(() => new Date(2026, 10, 15, 10, 0).getTime());
  const s = await invoiceRepo.create(
    { payee: 'Stadtwerke', amountMinor: 8430, dueDate: '2026-11-10', status: 'open' } as never,
    { id: 'inv1' },
  );
  await addPayment(s.id, 2000, '2026-11-05');
  stadtwerke = (await invoiceRepo.get(s.id))!;
  await invoiceRepo.create({
    payee: 'Telekom',
    amountMinor: 3999,
    dueDate: '2026-11-30',
    status: 'open',
  } as never);
  await invoiceRepo.create({
    payee: 'Hausverwaltung',
    amountMinor: 75000,
    dueDate: '2026-11-01',
    status: 'paid',
    paidAt: '2026-11-02',
  } as never);
});
afterEach(async () => {
  cleanup();
  setNow();
  await setHideValues(false);
});

const show = (ui: ReactNode) =>
  render(
    <MemoryRouter initialEntries={['/invoices']}>
      <RevealScope>{ui}</RevealScope>
    </MemoryRouter>,
  );

/** Everything the DOM carries for people and screen readers: text, `aria-label`s and `title`s. */
function carried(): string[] {
  const attrs = Array.from(document.body.querySelectorAll('[aria-label], [title]')).flatMap(
    (el) => [el.getAttribute('aria-label') ?? '', el.getAttribute('title') ?? ''],
  );
  return [document.body.textContent ?? '', ...attrs];
}

function expectNoAmount() {
  const re = new RegExp(AMOUNT_IN_TEXT.source, 'i');
  for (const s of carried()) {
    expect(s).not.toMatch(re);
    for (const a of ALL) expect(s).not.toContain(a);
  }
}

/** Off: the amount shows once the switch is read. On: masked, and nothing carries an amount. */
async function bothWays(
  ui: () => ReactNode,
  visible: string | (() => void),
  ready: () => Promise<unknown>,
  masked: () => Promise<unknown> = () =>
    waitFor(() =>
      expect(
        screen.queryAllByTestId('sensitive-value').length +
          screen.queryAllByTestId('amount-hidden').length,
      ).toBeGreaterThan(0),
    ),
) {
  show(ui());
  await ready();
  await waitFor(
    typeof visible === 'string'
      ? () => expect(document.body.textContent).toContain(visible)
      : visible,
  );
  cleanup();

  await setHideValues(true);
  show(ui());
  await ready();
  await masked();
  expectNoAmount();
}

describe('„Werte ausblenden“ on the invoices views', () => {
  // The head figure (the page's tap to reveal) stands in the frame's hero slot, which this render has not.
  it('page with the open list', async () => {
    await bothWays(
      () => <InvoicesPage />,
      OTHER,
      () => screen.findByText('Telekom'),
    );
  });

  it('page with the paid list', async () => {
    await bothWays(
      () => <InvoicesPage />,
      PAID,
      async () => {
        await screen.findByText('Telekom');
        await userEvent.click(screen.getByRole('button', { name: 'Bezahlt' }));
        await screen.findByText('Hausverwaltung');
      },
    );
  });

  it('overview tab', async () => {
    await bothWays(
      () => <InvoicesPage />,
      OTHER,
      async () => {
        await screen.findByText('Telekom');
        await userEvent.click(screen.getByRole('button', { name: 'Überblick' }));
        await screen.findByTestId('invoices-overview');
      },
    );
  });

  it('detail panel', async () => {
    await bothWays(
      () => <InvoiceDetail invoice={stadtwerke} onEdit={() => {}} onClose={() => {}} />,
      WHOLE,
      () => screen.findByTestId('invoice-detail'),
    );
  });

  it('pay step: no amount, not even prefilled; its open line reveals inside the dialog', async () => {
    await bothWays(
      () => <PayStep invoice={stadtwerke} onClose={() => {}} />,
      REST,
      () => screen.findByRole('dialog', { name: 'Stadtwerke bezahlt?' }),
    );
    const sum = screen.getByLabelText(/Gezahlte Summe/) as HTMLInputElement;
    expect(sum.value).toBe('');
    await userEvent.click(screen.getByTestId('sensitive-value'));
    await waitFor(() => expect(screen.getByTestId('pay-step-open')).toHaveTextContent(/64,30/));
    expect(sum.value).toBe('64,30');
  });

  it('part payments section', async () => {
    await bothWays(
      () => <PaymentsSection invoiceId={stadtwerke.id} currency="EUR" onPaid={() => {}} />,
      PART,
      () => screen.findByText(/Teilzahlungen/),
    );
    expect(screen.getByLabelText(/Gezahlte Summe/).getAttribute('placeholder')).toBeNull();
  });

  it('plan panel (pay line)', async () => {
    await bothWays(
      () => <PlanPanelHost moduleId="invoices" id="inv1" to="/invoices?open=inv1" />,
      () =>
        expect((screen.getByLabelText(/Gezahlte Summe/) as HTMLInputElement).value).toBe('64,30'),
      () => screen.findByLabelText(/Gezahlte Summe/),
      // No placeholder here: the sum just stays empty (an empty sum pays what is open). Let the switch be read.
      () => new Promise((done) => setTimeout(done, 200)),
    );
    expect((screen.getByLabelText(/Gezahlte Summe/) as HTMLInputElement).value).toBe('');
  });

  it('plan panel (compact pile line)', async () => {
    await bothWays(
      () => <PlanPanel id="inv1" compact />,
      WHOLE,
      () => screen.findByText('Stadtwerke'),
    );
  });

  it('widget „Offene Rechnungen“: one tap reveals the card', async () => {
    await bothWays(
      () => <DueInvoicesWidget />,
      OTHER,
      () => screen.findAllByText(/Rechnungen|Telekom/),
    );
    await userEvent.click(screen.getByTestId('sensitive-value'));
    await waitFor(() => expect(document.body.textContent).toContain(OTHER));
  });
});

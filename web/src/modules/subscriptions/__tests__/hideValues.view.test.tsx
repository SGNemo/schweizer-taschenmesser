// @vitest-environment jsdom
/**
 * „Werte ausblenden“ on every subscriptions view: with the switch off the formatted amount shows; with it on no amount
 * is in the DOM at all – not in the text, not in an `aria-label` or `title` (screen readers hear „Ausgeblendet“). The
 * editor form is out of scope (the person opened editing on purpose).
 */
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { setHideValues } from '@/core/focus/hideValues';
import { AMOUNT_IN_TEXT } from '@/core/focus/maskAmounts';
import { RevealScope } from '@/core/focus/reveal';
import { PlanPanelHost } from '@/core/modules/PlanPanelHost';
import { formatMoney } from '@/core/money';
import { setNow } from '@/core/time/now';
import { subscriptionRepo } from '../repo';
import SubscriptionsPage from '../routes/SubscriptionsPage';
import NextChargesWidget from '../widgets/NextChargesWidget';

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

const ZEITUNG = formatMoney(1299);
const KURS = formatMoney(4999);
const VIDEO = formatMoney(500, 'USD');
const ALL = [ZEITUNG, KURS, VIDEO, formatMoney(1199)];

beforeEach(async () => {
  for (const name of ['subscriptions_subscription', '_modules', '_settings'])
    await db.table(name).clear();
  await db.table('_modules').bulkPut([mod('subscriptions'), mod('planner')]);
  await setHideValues(false);
  setNow(() => new Date(2026, 10, 9, 10, 0).getTime());
  // Monthly on the 20th, 7 days' notice (deadline on the 13th), a price rise, marked „Kaum genutzt“.
  await subscriptionRepo.create(
    {
      name: 'Zeitung',
      amountMinor: 1299,
      startDate: '2026-01-20',
      recurrence: { freq: 'monthly', interval: 1 },
      cancelNoticeDays: 7,
      active: true,
      priceHistory: [{ date: '2026-10-01', fromMinor: 1199, toMinor: 1299 }],
      unusedSince: '2026-11-01',
    } as never,
    { id: 's1' },
  );
  // Yearly: the list names its monthly equivalent.
  await subscriptionRepo.create({
    name: 'Kurs',
    amountMinor: 4999,
    startDate: '2026-01-25',
    recurrence: { freq: 'yearly', interval: 1 },
    active: true,
    unusedSince: '2026-10-01',
  } as never);
  // Another currency: its monthly sum is a line of its own.
  await subscriptionRepo.create({
    name: 'Video',
    amountMinor: 500,
    currency: 'USD',
    startDate: '2026-01-15',
    recurrence: { freq: 'monthly', interval: 1 },
    active: true,
  } as never);
});
afterEach(async () => {
  cleanup();
  setNow();
  await setHideValues(false);
});

const show = (ui: ReactNode, url = '/subscriptions') =>
  render(
    <MemoryRouter initialEntries={[url]}>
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
  visible: string,
  ready: () => Promise<unknown>,
  url?: string,
) {
  show(ui(), url);
  await ready();
  await waitFor(() => expect(document.body.textContent).toContain(visible));
  cleanup();

  await setHideValues(true);
  show(ui(), url);
  await ready();
  await waitFor(() =>
    expect(
      screen.queryAllByTestId('sensitive-value').length +
        screen.queryAllByTestId('amount-hidden').length,
    ).toBeGreaterThan(0),
  );
  expectNoAmount();
}

// The page's head figure (its tap to reveal) stands in the frame's hero slot, which these renders have not.
describe('„Werte ausblenden“ on the subscriptions views', () => {
  it('page with the list', async () => {
    await bothWays(
      () => <SubscriptionsPage />,
      ZEITUNG,
      () => screen.findByText('Kurs'),
    );
  });

  it('page with the list sorted by cost (yearly cost in the rows)', async () => {
    await bothWays(
      () => <SubscriptionsPage />,
      KURS,
      () => screen.findByText('Kurs'),
      '/subscriptions?sort=cost',
    );
  });

  it('overview tab with its charts and cards', async () => {
    await bothWays(
      () => <SubscriptionsPage />,
      ZEITUNG,
      async () => {
        await screen.findByTestId('subscriptions-overview');
        await screen.findByTestId('subscriptions-unused');
        await screen.findByTestId('subscriptions-prices');
        await screen.findByTestId('subscriptions-deadlines');
      },
      '/subscriptions?view=overview',
    );
  });

  it('cancel step (dialog): its price reveals inside the dialog', async () => {
    await bothWays(
      () => <SubscriptionsPage />,
      ZEITUNG,
      () => screen.findByRole('dialog', { name: 'Zeitung kündigen?' }),
      '/subscriptions?open=s1&do=cancel',
    );
    const dialog = screen.getByRole('dialog', { name: 'Zeitung kündigen?' });
    await userEvent.click(dialog.querySelector('[data-testid="sensitive-value"]')!);
    await waitFor(() => expect(dialog.textContent).toContain(ZEITUNG));
  });

  it('cancel step (plan panel)', async () => {
    await bothWays(
      () => (
        <PlanPanelHost moduleId="subscriptions" id="s1:2026-11-13" to="/subscriptions?open=s1" />
      ),
      ZEITUNG,
      () => screen.findByText('Zeitung'),
    );
  });

  it('widget „Nächste Abbuchungen“: one tap reveals the card', async () => {
    await bothWays(
      () => <NextChargesWidget />,
      ZEITUNG,
      () => screen.findAllByText(/Zeitung|Abos/),
    );
    await userEvent.click(screen.getByTestId('sensitive-value'));
    await waitFor(() => expect(document.body.textContent).toContain(ZEITUNG));
  });
});

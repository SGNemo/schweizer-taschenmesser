// @vitest-environment jsdom
/** The goal card (mockup `p3-save-states`): account line, the one question, "Werte ausblenden". Invented data. */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import type { Stored } from '@/core/db/types';
import { setHideValues } from '@/core/focus/hideValues';
import { GoalCard } from '../components/GoalCard';
import { goalRepo } from '../repo';
import type { Deposit, Goal } from '../schema';

const ACCOUNTS = [
  { id: 'giro', name: 'Girokonto', counts: true, currency: 'EUR' },
  { id: 'save', name: 'Sparkonto', counts: false, currency: 'EUR' },
];
const dep = (amountMinor: number, date: string): Stored<Deposit> =>
  ({
    id: date,
    goalId: 'g',
    amountMinor,
    date,
    createdAt: 1,
    updatedAt: 1,
    deviceId: 'd',
    deletedAt: null,
    _f: {},
  }) as Stored<Deposit>;

async function show(
  over: Partial<Goal> = {},
  deposits = [dep(79000, '2026-10-01')],
  allAccounts?: typeof ACCOUNTS,
) {
  const goal = await goalRepo.create(
    { name: 'Urlaub', targetMinor: 120000, monthlyRateMinor: 15000, ...over },
    { id: 'g' },
  );
  const noop = () => undefined;
  return render(
    <ul>
      <GoalCard
        goal={goal}
        deposits={deposits}
        accounts={ACCOUNTS}
        allAccounts={allAccounts}
        today="2026-11-12"
        reachedNow={false}
        onEdit={noop}
        onDeposit={noop}
        onWithdraw={noop}
        onHistory={noop}
      />
    </ul>,
  );
}

beforeEach(async () => {
  for (const t of ['budgets_goal', '_meta']) await db.table(t).clear();
  await setHideValues(false);
});
afterEach(() => setHideValues(false));

describe('goal card', () => {
  it('says where the money lies, with the figure, the plan and a named bar', async () => {
    await show({ accountId: 'save' });
    expect((await screen.findByTestId('goal-figure')).textContent).toBe(
      '790,00\u00a0€ von 1.200,00\u00a0€',
    );
    expect(screen.getByTestId('goal-plan').textContent).toBe(
      '150,00\u00a0€ im Monat · im Februar erreicht',
    );
    expect(screen.getByTestId('goal-lies').textContent).toBe('Liegt auf: Sparkonto');
    expect(screen.getByRole('progressbar', { name: 'Urlaub' }).getAttribute('aria-valuetext')).toBe(
      '790,00\u00a0€ von 1.200,00\u00a0€',
    );
    expect(screen.queryByTestId('goal-where')).toBeNull();
    expect(screen.getByRole('button', { name: 'Urlaub: weitere Aktionen' })).toBeTruthy();
  });

  it('on a counting account: "(zählt nicht als frei)"', async () => {
    await show({ accountId: 'giro' });
    expect(screen.getByTestId('goal-lies').textContent).toBe(
      'Liegt auf: Girokonto (zählt nicht als frei)',
    );
  });

  it('a goal from before asks once; the answer writes the account', async () => {
    await show();
    expect(screen.getByTestId('goal-where').textContent).toContain('Wo liegt das Geld?');
    fireEvent.click(screen.getByRole('button', { name: 'Sparkonto' }));
    await waitFor(async () => expect((await goalRepo.get('g'))?.accountId).toBe('save'));
  });

  it('an account of another currency still says where the money lies, no question', async () => {
    await show({ accountId: 'chf' }, undefined, [
      ...ACCOUNTS,
      { id: 'chf', name: 'Franken', counts: false, currency: 'CHF' },
    ]);
    expect(screen.getByTestId('goal-lies').textContent).toBe('Liegt auf: Franken');
    expect(screen.queryByTestId('goal-where')).toBeNull();
  });

  it('a withdrawal reads "Aus dem Topf genommen"', async () => {
    await show({ accountId: 'save' }, [dep(79000, '2026-10-01'), dep(-10000, '2026-11-03')]);
    expect(screen.getByTestId('goal-withdrawn').textContent).toContain('Aus dem Topf genommen');
  });

  it('with "Werte ausblenden" no amount and an empty, hidden bar', async () => {
    await setHideValues(true);
    const { container } = await show({ accountId: 'save' });
    await waitFor(() => expect(container.textContent).not.toMatch(/\d\s?€/));
    expect(screen.queryByRole('progressbar')).toBeNull();
  });
});

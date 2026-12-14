// @vitest-environment jsdom
/**
 * A deposit link that names no goal (the Merkliste's "In ein Sparziel legen", `?deposit=1&amount=…`, handoff 02):
 * the open goals to choose from, the one nearest to its target preselected – the card's order. Invented data.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { DepositDialog } from '../components/Editors';
import { openGoalsByNearest } from '../compute';
import { depositRepo, goalRepo } from '../repo';

const g = (id: string, name: string, targetMinor: number) => ({ id, name, targetMinor });

describe('openGoalsByNearest', () => {
  it('the highest share saved first, then the name; reached goals are left out', () => {
    const saved: Record<string, number> = { rad: 40000, urlaub: 79000, sofa: 30000, laptop: 90000 };
    const list = openGoalsByNearest(
      [
        g('rad', 'Fahrrad', 80000), // 50 %
        g('urlaub', 'Urlaub', 120000), // 65,8 %
        g('sofa', 'Sofa', 60000), // 50 %
        g('laptop', 'Laptop', 90000), // reached
      ],
      (id) => saved[id] ?? 0,
    );
    expect(list.map((x) => x.id)).toEqual(['urlaub', 'rad', 'sofa']);
  });
});

describe('DepositDialog with a choice of goals', () => {
  beforeEach(async () => {
    for (const name of ['budgets_goal', 'budgets_deposit', '_meta', '_settings'])
      await db.table(name).clear();
  });

  it('preselects the first goal, can switch, and books the amount on the chosen one', async () => {
    const urlaub = await goalRepo.create({ name: 'Urlaub', targetMinor: 120000 }, { id: 'urlaub' });
    const rad = await goalRepo.create({ name: 'Fahrrad', targetMinor: 80000 }, { id: 'rad' });
    let open = true;
    render(
      <DepositDialog
        target={{ goal: urlaub, mode: 'in', amount: 8900, choices: [urlaub, rad] }}
        savedOf={() => 0}
        onClose={() => (open = false)}
      />,
    );
    const select = screen.getByLabelText('Ziel') as HTMLSelectElement;
    expect(select.value).toBe('urlaub');
    expect((screen.getByLabelText('Betrag') as HTMLInputElement).value).toBe('89,00');
    fireEvent.change(select, { target: { value: 'rad' } });
    fireEvent.click(screen.getByRole('button', { name: 'Dazulegen' }));
    await waitFor(() => expect(open).toBe(false));
    const deposits = await depositRepo.active().toArray();
    expect(deposits).toEqual([expect.objectContaining({ goalId: 'rad', amountMinor: 8900 })]);
  });

  it('one goal only: no choice', async () => {
    const urlaub = await goalRepo.create({ name: 'Urlaub', targetMinor: 120000 }, { id: 'urlaub' });
    render(
      <DepositDialog
        target={{ goal: urlaub, mode: 'in', choices: [urlaub] }}
        savedOf={() => 0}
        onClose={() => {}}
      />,
    );
    expect(screen.queryByLabelText('Ziel')).toBeNull();
  });
});

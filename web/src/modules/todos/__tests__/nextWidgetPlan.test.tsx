// @vitest-environment jsdom
/**
 * Planner day room 4 (CONCEPT-LINKS L7): with the planner on, the „Heute“ card's next step and count come from today's
 * room (`planToday`) – a routine or an invoice may lead. Without a plan (`null`, the planner off) the card is exactly as
 * before. ToDos never imports the planner: the plan arrives through core.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import type { PlanToday } from '@/core/modules/types';
import { setNow } from '@/core/time/now';
import { taskRepo } from '../repo';
import NextWidget from '../widgets/NextWidget';

let plan: PlanToday | null = null;
vi.mock('@/core/modules/contributions', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  usePlanToday: () => plan,
}));
vi.mock('@/core/modules/activation', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useModuleStates: () => ({ todos: true, planner: plan !== null }),
}));

const NOW = new Date(2026, 9, 2, 10, 0).getTime();
const TODAY = '2026-10-02';

function Where() {
  const loc = useLocation();
  return <p data-testid="where">{loc.pathname + loc.search}</p>;
}
const draw = () =>
  render(
    <MemoryRouter initialEntries={['/']}>
      <Routes>
        <Route
          path="*"
          element={
            <>
              <NextWidget />
              <Where />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );

beforeEach(async () => {
  setNow(() => NOW);
  for (const t of ['todos_task', '_settings', '_meta']) await db.table(t).clear();
  await taskRepo.create({
    listId: 'inbox',
    done: false,
    priority: 0,
    order: 0,
    title: 'Formular ausfüllen',
    dueDate: TODAY,
  });
});
afterEach(() => {
  cleanup();
  setNow();
  plan = null;
});

describe('the „Heute“ card reads today’s plan', () => {
  it('the next step may be an invoice: its title opens the room at it, „Anfangen“ starts the round there', async () => {
    plan = {
      next: { key: 'invoices:i1', title: 'Stadtwerke bezahlen' },
      rows: 3,
      routinesOpen: 2,
    };
    draw();
    const card = await screen.findByTestId('next-card');
    expect(card).toHaveAttribute('data-from', 'plan');
    expect(card).not.toHaveTextContent('Formular ausfüllen');
    const title = within(card).getByRole('link', { name: /Stadtwerke bezahlen/ });
    expect(title).toHaveAttribute('href', `/planner?day=${TODAY}&item=invoices%3Ai1`);
    expect(within(card).getByTestId('plan-count')).toHaveTextContent(
      '3 Dinge heute · Routinen · 2 offen',
    );
    expect(within(card).getByTestId('plan-count')).toHaveAttribute('href', `/planner?day=${TODAY}`);
    const start = within(card).getByRole('button', { name: 'Anfangen · 5 Min' });
    expect(start).toHaveAccessibleDescription(/Stadtwerke bezahlen/);
    fireEvent.click(start);
    expect(screen.getByTestId('where')).toHaveTextContent(
      `/planner?day=${TODAY}&item=invoices%3Ai1&run=1`,
    );
  });

  it('a routine chosen as next step leads too; only routines open: the count alone', async () => {
    plan = { next: { key: 'routines:r1:2026-10-02', title: 'Lüften' }, rows: 1, routinesOpen: 0 };
    draw();
    expect(await screen.findByTestId('next-card')).toHaveTextContent('Lüften');
    cleanup();
    plan = { rows: 0, routinesOpen: 2 };
    draw();
    const card = await screen.findByTestId('next-card');
    expect(within(card).queryByRole('button', { name: /Anfangen/ })).toBeNull();
    expect(card).toHaveTextContent('Routinen · 2 offen');
  });

  it('without a plan (planner off) the card is as before: the ToDo is next', async () => {
    plan = null;
    draw();
    const card = await screen.findByTestId('next-card');
    expect(card).not.toHaveAttribute('data-from');
    expect(card).toHaveTextContent('Formular ausfüllen');
  });
});

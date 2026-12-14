// @vitest-environment jsdom
/**
 * QA round 7 H3: the card „Heute“ shows the modules' groups „Heute dran“ and „Gewohnheiten“ (through core, no module
 * import) – at most three rows each, the rest counted, no group while its module is off or has nothing today.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import type { TodayEntry, TodayGroups } from '@/core/modules/contributions';
import { setNow } from '@/core/time/now';
import { HiddenWidgetsContext } from '@/ui';
import { taskRepo } from '../repo';
import NextWidget from '../widgets/NextWidget';

let groups: TodayGroups = {};
const tap = vi.fn(async () => {});
vi.mock('@/core/modules/contributions', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  usePlanToday: () => null,
  useTodayGroups: () => groups,
  tapTodayRow: (...a: unknown[]) => tap(...(a as [])),
}));
vi.mock('@/core/modules/activation', async (orig) => ({
  ...(await orig<Record<string, unknown>>()),
  useModuleStates: () => ({ todos: true, routines: true, habits: true }),
}));

const NOW = new Date(2026, 10, 9, 10, 0).getTime();
const rows = (n: number, group: 'due' | 'habits'): TodayEntry[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `${group}${i}`,
    moduleId: group === 'due' ? 'routines' : 'habits',
    group,
    title: `${group === 'due' ? 'Routine' : 'Gewohnheit'} ${i + 1}`,
    tap: group === 'due' ? ('tick' as const) : ('plus' as const),
    to: '/',
  }));
const draw = () =>
  render(
    <MemoryRouter>
      <NextWidget />
    </MemoryRouter>,
  );

beforeEach(async () => {
  setNow(() => NOW);
  for (const t of ['todos_task', '_settings', '_meta']) await db.table(t).clear();
  await taskRepo.create({ listId: 'inbox', done: false, priority: 0, order: 0, title: 'Formular' });
});
afterEach(() => {
  cleanup();
  setNow();
  groups = {};
  tap.mockClear();
});

describe('the card „Heute“ with the modules’ groups', () => {
  it.each([0, 1, 3, 5])('%i rows per group: at most three, the rest as „n weitere“', async (n) => {
    groups = { due: rows(n, 'due'), habits: rows(n, 'habits') };
    draw();
    await screen.findByText('Formular');
    if (n === 0) {
      expect(screen.queryByTestId('today-due')).toBeNull();
      expect(screen.queryByTestId('today-habits')).toBeNull();
      return;
    }
    const due = screen.getByTestId('today-due');
    const habits = screen.getByTestId('today-habits');
    expect(due).toHaveTextContent('Heute dran');
    expect(habits).toHaveTextContent('Gewohnheiten');
    expect(within(due).getAllByRole('checkbox')).toHaveLength(Math.min(n, 3));
    expect(within(habits).getAllByRole('button', { name: / \+1$/ })).toHaveLength(Math.min(n, 3));
    if (n > 3) {
      // a count, not a link to the module's page (DESIGN-SPEC §4a)
      expect(within(due).getByText('+ 2 weitere')).toBeInTheDocument();
      expect(within(habits).getByText('+ 2 weitere')).toBeInTheDocument();
      expect(within(due).queryByRole('link')).toBeNull();
      expect(within(habits).queryByRole('link')).toBeNull();
    } else expect(screen.queryByText(/weitere/)).toBeNull();
    // no percent, no „0 von n“
    expect(habits.textContent).not.toMatch(/%|von/);
  });

  it('a group whose own card is hidden stays away (its off switch)', async () => {
    groups = { due: rows(1, 'due'), habits: rows(1, 'habits') };
    render(
      <MemoryRouter>
        <HiddenWidgetsContext.Provider value={['habits:today']}>
          <NextWidget />
        </HiddenWidgetsContext.Provider>
      </MemoryRouter>,
    );
    await screen.findByTestId('today-due');
    expect(screen.queryByTestId('today-habits')).toBeNull();
  });

  it('a module that is off gives no group', async () => {
    groups = { habits: rows(2, 'habits') };
    draw();
    await screen.findByTestId('today-habits');
    expect(screen.queryByTestId('today-due')).toBeNull();
  });

  it('a tick and a „+1“ go to the module through core; a reached goal is a calm chip without a tap', async () => {
    groups = {
      due: rows(1, 'due'),
      habits: [...rows(1, 'habits'), { ...rows(2, 'habits')[1]!, done: true }],
    };
    draw();
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Routine 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Gewohnheit 1 +1' }));
    await vi.waitFor(() => expect(tap).toHaveBeenCalledTimes(2));
    expect(tap.mock.calls.map((c) => (c as unknown as [TodayEntry])[0].id)).toEqual([
      'due0',
      'habits0',
    ]);
    expect(screen.queryByRole('button', { name: /Gewohnheit 2/ })).toBeNull();
    expect(screen.getByText('Gewohnheit 2: für heute geschafft')).toBeInTheDocument();
  });
});

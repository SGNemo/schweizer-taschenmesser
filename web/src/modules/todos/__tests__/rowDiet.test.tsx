// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { patchFocusSettings } from '@/core/settings/focus';
import { setNow } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { BoardView, stepsOf } from '../components/BoardView';
import { listHue } from '../components/ListDot';
import { TodayCard, todayProgress } from '../components/TodayCard';
import TodosPage from '../routes/TodosPage';
import { listRepo, taskRepo } from '../repo';

// T1 (CONCEPT ui-ideas-2026-12): the row diet, the quick button, today's ring and the board card.
const NOW = new Date(2026, 10, 3, 10, 0).getTime(); // 2026-11-03
const base = { listId: 'inbox', done: false, priority: 0, order: 0 };
const card = (o: { id: string; title: string } & Record<string, unknown>) => ({
  ...base,
  createdAt: NOW,
  ...o,
});
const draw = (url = '/todos') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <TodosPage />
    </MemoryRouter>,
  );
const rowOf = (title: string) => screen.getByText(title).closest('li') as HTMLElement;

beforeEach(async () => {
  setNow(() => NOW);
  await db.table('todos_task').clear();
  await db.table('todos_list').clear();
  await db.table('_settings').clear();
  await db.table('_meta').clear();
  await listRepo.create({ name: 'Eingang', order: 0 }, { id: 'inbox' });
  await listRepo.create({ name: 'Haushalt', order: 1 }, { id: 'home' });
});
afterEach(() => {
  cleanup();
  setNow();
  useUiStore.setState({ pictures: 'playful' });
});

describe('ToDos row diet', () => {
  it('a row has the list as a dot, the due date as its one chip, and counts the rest as +n', async () => {
    await taskRepo.create({
      ...base,
      listId: 'home',
      title: 'Fenster putzen',
      dueDate: '2026-11-06',
      tags: ['haus'],
      recurrence: { freq: 'weekly', interval: 1 },
      startDate: '2026-11-01',
    });
    draw('/todos');
    const row = await waitFor(() => rowOf('Fenster putzen'));
    // the lists load after the tasks: the dot comes with its name
    expect(await within(row).findByRole('img', { name: 'Liste: Haushalt' })).toBeVisible();
    expect(within(row).getByText(/Fr/)).toBeVisible();
    // tags and the repeat rule are not on the row any more
    expect(within(row).queryByText('#haus')).toBeNull();
    expect(row.textContent).not.toMatch(/↻/);
    expect(within(row).getByText('+2')).toBeVisible();
    expect(within(row).getByText('2 weitere Angaben im Detail')).toBeInTheDocument();
  });

  it('„Bilder: Aufgeräumt“ writes the list as a word instead of a dot', async () => {
    useUiStore.setState({ pictures: 'tidy' });
    await taskRepo.create({ ...base, listId: 'home', title: 'Fenster putzen' });
    draw('/todos');
    const row = await waitFor(() => rowOf('Fenster putzen'));
    expect(await within(row).findByText('Haushalt')).toBeVisible();
    expect(within(row).queryByRole('img', { name: 'Liste: Haushalt' })).toBeNull();
  });

  it('the priority is a mark at the tick, said in words for a screen reader', async () => {
    await taskRepo.create({ ...base, title: 'Wichtig', priority: 3 });
    await taskRepo.create({ ...base, title: 'Egal', priority: 0 });
    draw('/todos');
    const row = await waitFor(() => rowOf('Wichtig'));
    const tick = within(row).getByRole('checkbox', { name: 'Wichtig' });
    expect(tick).toHaveAccessibleDescription('Priorität: Hoch');
    expect(
      within(rowOf('Egal')).getByRole('checkbox', { name: 'Egal' }),
    ).not.toHaveAccessibleDescription();
  });

  it('QA 8 H1: an overdue row stands in „Heute“ with the quick „Auf morgen“, its deadline in words', async () => {
    await patchFocusSettings({ calmAttention: true });
    await taskRepo.create({ ...base, title: 'Alte Sache', dueDate: '2026-11-01' });
    draw('/todos?view=today');
    const button = await screen.findByRole('button', { name: 'Auf morgen: Alte Sache' });
    expect(button.className).toMatch(/rowQuick/);
    expect(button.closest('[data-group]')).toHaveAttribute('data-group', 'today');
    expect(button.closest('li')).toHaveTextContent('seit 2 Tagen fällig');
  });
});

describe('ToDos stage', () => {
  it('counts what is ticked off today of what lay on the day', () => {
    const done = (completedAt: number) =>
      card({ id: `d${completedAt}`, title: 'x', done: true, completedAt });
    const open = (id: string) => card({ id, title: id, dueDate: '2026-11-03' });
    const tasks = [
      done(NOW),
      done(NOW - 3 * 86_400_000), // another day
      open('a'),
      open('b'),
      open('c'),
    ];
    expect(todayProgress(tasks, '2026-11-03')).toEqual({ done: 1, total: 4 });
    expect(todayProgress([], '2026-11-03')).toEqual({ done: 0, total: 0 });
  });

  it('draws the ring with the count, or the count as text under „Aufgeräumt“', () => {
    const tasks = [
      card({ id: 'a', title: 'Eins', dueDate: '2026-11-03' }),
      card({ id: 'b', title: 'Zwei', done: true, completedAt: NOW }),
    ];
    const { unmount } = render(<TodayCard tasks={tasks} day="2026-11-03" />);
    const ring = screen.getByTestId('today-ring');
    expect(within(ring).getByRole('img')).toHaveAccessibleName(/1 von 2 heute erledigt/);
    unmount();
    useUiStore.setState({ pictures: 'tidy' });
    render(<TodayCard tasks={tasks} day="2026-11-03" />);
    expect(screen.getByTestId('today-ring')).toHaveTextContent('1 von 2 heute erledigt');
    expect(screen.queryByRole('img')).toBeNull();
  });

  it('has no ring on an empty day', () => {
    render(<TodayCard tasks={[]} day="2026-11-03" />);
    expect(screen.queryByTestId('today-ring')).toBeNull();
  });
});

describe('ToDos board card', () => {
  it('shows the list dot, the due chip and the step bar', () => {
    const task = {
      ...base,
      id: 't',
      listId: 'home',
      title: 'Balkon',
      dueDate: '2026-11-04',
      checklist: [
        { id: 'c1', text: 'a', done: true },
        { id: 'c2', text: 'b', done: false },
      ],
    } as Parameters<typeof BoardView>[0]['tasks'][number];
    const sub = { ...base, id: 's', parentId: 't', title: 'Sub', done: true } as typeof task;
    render(
      <BoardView
        tasks={[task]}
        all={[task, sub]}
        day="2026-11-03"
        listName={(id) => (id === 'home' ? 'Haushalt' : '')}
        onOpen={() => {}}
        onMove={() => {}}
        onTomorrow={() => {}}
      />,
    );
    expect(screen.getByRole('img', { name: 'Liste: Haushalt' })).toBeVisible();
    expect(screen.getByText('Morgen')).toBeVisible();
    expect(screen.getByRole('progressbar', { name: 'Balkon' })).toHaveAttribute(
      'aria-valuetext',
      '2 von 3',
    );
    expect(screen.getByText('2/3')).toBeVisible();
  });

  it('counts subtasks and checklist lines as steps', () => {
    expect(
      stepsOf({ id: 't', checklist: [{ id: 'c', text: 'x', done: true }] }, [
        { parentId: 't', done: false },
        { parentId: 'other', done: true },
      ]),
    ).toEqual({ done: 1, total: 2 });
  });
});

describe('list hue', () => {
  it('is stable per list, slate for the inbox', () => {
    expect(listHue('inbox')).toBe('slate');
    expect(listHue('abc')).toBe(listHue('abc'));
    expect(listHue('abc')).not.toBe('slate');
  });
});

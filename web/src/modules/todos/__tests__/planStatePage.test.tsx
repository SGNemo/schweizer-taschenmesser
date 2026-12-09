// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { bus, type EventMap } from '@/core/events';
import { setNow } from '@/core/time/now';
import TodosPage from '../routes/TodosPage';
import { listRepo, taskRepo } from '../repo';

const NOW = new Date(2026, 10, 18, 10, 0).getTime(); // Wednesday 2026-11-18
const base = { listId: 'inbox', done: false, priority: 0, order: 0 };
const mark = (date: string) => ({ plannedFor: date, planMark: { date, order: 0 } });

function Where() {
  const loc = useLocation();
  return <p data-testid="where">{`${loc.pathname}${loc.search}`}</p>;
}
const draw = (url = '/todos') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/todos" element={<TodosPage />} />
        <Route path="/planner" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
const planner = (enabled: boolean) =>
  db.table('_modules').put({
    id: 'planner',
    enabled,
    dataPolicy: null,
    createdAt: 1,
    updatedAt: 1,
    deviceId: 't',
    deletedAt: null,
    _f: {},
  });
const rowOf = (title: string) =>
  screen
    .getAllByText(title)
    .find((el) => el.closest('li'))!
    .closest('li')!;

beforeEach(async () => {
  setNow(() => NOW);
  for (const t of [
    'todos_task',
    'todos_list',
    '_settings',
    '_meta',
    '_modules',
    'planner_item',
    'planner_assignment',
  ])
    await db.table(t).clear();
  localStorage.clear();
  bus.clear();
  await listRepo.create({ name: 'Eingang', order: 0 }, { id: 'inbox' });
});
afterEach(() => {
  cleanup();
  setNow();
  bus.clear();
});

/** The planner's placement row of a task (the shared mark reads these, package 10b). */
const placed = (id: string, date: string) =>
  db.table('planner_assignment').put({
    id: `todos:${id}#0`,
    itemKey: `todos:${id}`,
    k: 0,
    of: 1,
    date,
    minutes: 30,
    order: 0,
    reason: 'new',
    createdAt: 1,
    updatedAt: 1,
    deviceId: 't',
    deletedAt: null,
    _f: {},
  });

async function seed() {
  await taskRepo.create({ ...base, title: 'Heute im Plan', ...mark('2026-11-18') }, { id: 'a' });
  await taskRepo.create({ ...base, title: 'Freitag im Plan', ...mark('2026-11-20') }, { id: 'b' });
  await taskRepo.create({ ...base, title: 'Weit weg', ...mark('2026-12-02') }, { id: 'c' });
  await taskRepo.create({ ...base, title: 'War Montag', ...mark('2026-11-16') }, { id: 'd' });
  await taskRepo.create({ ...base, title: 'Lose eins' }, { id: 'e' });
  await taskRepo.create({ ...base, title: 'Lose zwei', plannedFor: '2026-11-19' }, { id: 'f' });
  await taskRepo.create({ ...base, title: 'Irgendwann', someday: true }, { id: 'g' });
  await taskRepo.create({ ...base, title: 'Unteraufgabe', parentId: 'e' }, { id: 'h' });
  await placed('a', '2026-11-18');
  await placed('b', '2026-11-20');
  await placed('c', '2026-12-02');
  await placed('d', '2026-11-16');
}

describe('the plan state in ToDos', () => {
  it('marks every planned task with the shared mark, read from the planner; none for the rest, someday and subtasks', async () => {
    await planner(true);
    await seed();
    draw('/todos');
    await waitFor(() => expect(screen.getAllByTestId('plan-mark').length).toBe(4));
    const markOf = (title: string) => within(rowOf(title)).getByTestId('plan-mark');
    expect(markOf('Heute im Plan')).toHaveTextContent('Im Plan · heute');
    expect(markOf('Freitag im Plan')).toHaveTextContent('Im Plan · Fr');
    expect(markOf('Weit weg')).toHaveTextContent(/^Im Plan · Mi 2\.12\.?$/);
    expect(markOf('War Montag')).toHaveTextContent('Im Plan · war Mo');
    // Words in the meta line, no control of its own (the page's stimulus budget): the way is ⋯ and the detail.
    expect(markOf('Freitag im Plan').tagName).toBe('SPAN');
    // Not in the plan (a date set in ToDos is no day in the plan): no mark – the entry is in ⋯.
    expect(within(rowOf('Lose zwei')).queryByTestId('plan-mark')).toBeNull();
    expect(within(rowOf('Lose eins')).queryByTestId('plan-mark')).toBeNull();
    expect(within(rowOf('Unteraufgabe')).queryByTestId('plan-mark')).toBeNull();
    // No colour: the marks carry no tone of their own.
    expect(markOf('War Montag').className).not.toMatch(/overdue/);
  });

  it('the filter shows its number, keeps its choice on this device and works with the views', async () => {
    await planner(true);
    await seed();
    const first = draw('/todos');
    // T1: the filter is one select; its options carry the words and the number.
    const filter = await screen.findByTestId('plan-filter');
    const option = (value: string) =>
      filter.querySelector<HTMLOptionElement>(`option[value="${value}"]`)!;
    expect([...filter.querySelectorAll('option')].map((o) => o.value)).toEqual([
      'all',
      'unplanned',
      'planned',
    ]);
    await waitFor(() => expect(option('unplanned')).toHaveTextContent('Noch nicht im Plan · 2'));
    await userEvent.selectOptions(filter, 'unplanned');
    expect(filter).toHaveValue('unplanned');
    await waitFor(() => expect(screen.queryByText('Freitag im Plan')).toBeNull());
    expect(rowOf('Lose eins')).toBeTruthy();
    // The subtask rides along with its main task.
    expect(screen.getAllByText('Unteraufgabe').length).toBeGreaterThan(0);
    first.unmount();
    // Remembered per device.
    draw('/todos?view=soon');
    await waitFor(() => expect(screen.getByTestId('plan-filter')).toHaveValue('unplanned'));
    // Bald with the filter: only „Lose zwei“ (Thursday, its own date).
    await waitFor(() =>
      expect(
        screen
          .getByTestId('plan-filter')
          .querySelector<HTMLOptionElement>('option[value="unplanned"]'),
      ).toHaveTextContent('· 1'),
    );
    await waitFor(() => expect(rowOf('Lose zwei')).toBeTruthy());
    expect(screen.queryByText('Freitag im Plan')).toBeNull();
    await userEvent.selectOptions(screen.getByTestId('plan-filter'), 'planned');
    await waitFor(() => expect(rowOf('Freitag im Plan')).toBeTruthy());
    expect(screen.queryAllByText('Lose zwei').filter((el) => el.closest('li'))).toEqual([]);
  });

  it('planner off: no mark, no filter, no selection – also with a stored filter', async () => {
    localStorage.setItem('todos.planFilter', 'unplanned');
    await planner(false);
    await seed();
    draw('/todos');
    await waitFor(() => expect(rowOf('Freitag im Plan')).toBeTruthy());
    expect(rowOf('Lose eins')).toBeTruthy();
    expect(screen.queryByTestId('plan-mark')).toBeNull();
    expect(screen.queryByTestId('plan-filter')).toBeNull();
    expect(screen.queryByTestId('todos-select')).toBeNull();
  });

  it('⋯ → „Im Planer zeigen“ opens the planner on that day with the row; a passed one opens „Noch offen“', async () => {
    await planner(true);
    await seed();
    const show = async (title: string) => {
      const row = await waitFor(() => rowOf(title));
      // The mark is words in the meta line; ⋯ „Im Planer zeigen“ leads to the row it matched.
      expect((await within(row).findByTestId('plan-mark')).tagName).toBe('SPAN');
      await userEvent.click(within(row).getAllByRole('button', { name: 'Weitere Aktionen' })[0]!);
      await userEvent.click(await screen.findByRole('menuitem', { name: 'Im Planer zeigen' }));
    };
    const view = draw('/todos');
    await show('Freitag im Plan');
    expect(await screen.findByTestId('where')).toHaveTextContent(
      '/planner?day=2026-11-20&item=todos%3Ab',
    );
    view.unmount();
    draw('/todos');
    await show('War Montag');
    expect(await screen.findByTestId('where')).toHaveTextContent(
      '/planner?tab=open&item=todos%3Ad',
    );
  });

  it('several at once: „Auswählen“ → „In den Plan …“ → Morgen asks the planner for exactly those', async () => {
    await planner(true);
    await seed();
    const seen: EventMap['plan.requested'][] = [];
    bus.on('plan.requested', (req) => void seen.push(req));
    draw('/todos');
    await userEvent.click(await screen.findByTestId('todos-select'));
    await userEvent.click(
      within(rowOf('Lose eins')).getByRole('checkbox', { name: '„Lose eins“ auswählen' }),
    );
    await userEvent.click(
      within(rowOf('Lose zwei')).getByRole('checkbox', { name: '„Lose zwei“ auswählen' }),
    );
    await userEvent.click(screen.getByTestId('todos-to-plan'));
    const dialog = await screen.findByRole('dialog', { name: 'In den Plan: 2 Aufgaben' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Morgen' }));
    await waitFor(() => expect(seen).toHaveLength(1));
    expect(seen[0]!.refs).toEqual([
      { module: 'todos', id: 'e' },
      { module: 'todos', id: 'f' },
    ]);
    expect(seen[0]!.day).toBe('2026-11-19');
    // The mode ends after the action.
    await waitFor(() => expect(screen.queryByTestId('todos-to-plan')).toBeNull());
  });

  it('not in the plan: no mark; ⋯ → „In den Plan …“ → „Noch ohne Tag“ asks without a day', async () => {
    await planner(true);
    await seed();
    const seen: EventMap['plan.requested'][] = [];
    bus.on('plan.requested', (req) => void seen.push(req));
    draw('/todos');
    const row = await waitFor(() => rowOf('Lose eins'));
    expect(within(row).queryByTestId('plan-mark')).toBeNull();
    await userEvent.click(within(row).getAllByRole('button', { name: 'Weitere Aktionen' })[0]!);
    await userEvent.click(await screen.findByRole('menuitem', { name: 'In den Plan …' }));
    const dialog = await screen.findByRole('dialog', { name: 'In den Plan: Lose eins' });
    await userEvent.click(within(dialog).getByRole('button', { name: 'Noch ohne Tag' }));
    await waitFor(() => expect(seen).toHaveLength(1));
    expect(seen[0]).toMatchObject({ refs: [{ module: 'todos', id: 'e' }], day: null });
  });

  it('QA 7 T9/T10: with the planner the row menu has one plan entry, „Auf morgen“ first, „Heute“ before „Morgen“', async () => {
    await planner(true);
    await seed();
    draw('/todos');
    for (const title of ['Freitag im Plan', 'Lose eins', 'War Montag']) {
      const row = await waitFor(() => rowOf(title));
      await userEvent.click(within(row).getAllByRole('button', { name: 'Weitere Aktionen' })[0]!);
      const items = (await screen.findAllByRole('menuitem')).map((m) => m.textContent ?? '');
      expect(items[0], title).toBe('Auf morgen');
      const planEntries = items.filter((x) => x === 'Im Planer zeigen' || x === 'In den Plan …');
      expect(planEntries, title).toHaveLength(1);
      expect(items, title).not.toContain('Auf heute');
      expect(items.indexOf('Heute'), title).toBe(items.indexOf('Morgen') - 1);
      await userEvent.keyboard('{Escape}');
      await waitFor(() => expect(screen.queryAllByRole('menuitem')).toHaveLength(0));
    }
  });

  it('QA 7 T4: while „Auswählen“ runs a row has one control – the selection box, no tick', async () => {
    await planner(true);
    await seed();
    draw('/todos');
    await userEvent.click(await screen.findByTestId('todos-select'));
    const row = rowOf('Lose zwei');
    expect(within(row).getAllByRole('checkbox')).toHaveLength(1);
    expect(within(row).getByRole('checkbox', { name: '„Lose zwei“ auswählen' })).toBeVisible();
  });

  it('QA 8 H1: an overdue row stands in „Heute“, first, with „seit n Tagen fällig“ – no „Wartet noch“', async () => {
    await planner(false);
    await taskRepo.create({ ...base, title: 'Für heute', plannedFor: '2026-11-18' }, { id: 'x' });
    await taskRepo.create({ ...base, title: 'Alt', dueDate: '2026-11-01' }, { id: 'y' });
    const { container } = draw('/todos');
    await waitFor(() => rowOf('Für heute'));
    const groups = [...container.querySelectorAll('[data-group]')].map((g) =>
      g.getAttribute('data-group'),
    );
    expect(groups).not.toContain('overdue');
    const today = container.querySelector('[data-group="today"]') as HTMLElement;
    expect(
      within(today)
        .getAllByRole('checkbox')
        .map((c) => c.getAttribute('aria-label')),
    ).toEqual(['Alt', 'Für heute']);
    expect(today).toHaveTextContent('seit 17 Tagen fällig');
    expect(screen.queryByText('Wartet noch')).toBeNull();
  });
});

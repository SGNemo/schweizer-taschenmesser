// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { setNow, toDateString } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { PictureKindContext, type PictureKind } from '@/ui/scene';
import { resetActs } from '@/ui/scene/act';
import { resetPictureVars } from '@/ui/scene/usePictureVars';
import manifest from '../manifest';
import type { PickTask } from '../next';
import { lakeVars } from '../picture';
import { taskRepo } from '../repo';
import OpenTasksWidget from '../widgets/OpenTasksWidget';

/**
 * Package 6 – the lake on "Offene ToDos" (modules/todos.md "Variables", handoff/06-todos; 00-common "Every package
 * proves" 1, 2, 4a, 5, 6): `doneToday` → vars, nothing for what is open, the summary's third part, "Aufgeräumt"
 * as before, and the boat that sails in only after the user's own tick.
 */
const DAY = '2026-10-02';
const at = (h: number, m = 0, d = 2) => new Date(2026, 9, d, h, m).getTime();
let id = 0;
const task = (over: Partial<PickTask> = {}): PickTask => ({
  id: `t${++id}`,
  createdAt: at(8),
  done: false,
  priority: 0,
  order: 0,
  ...over,
});
const doneAt = (time: number, over: Partial<PickTask> = {}) =>
  task({ done: true, completedAt: time, ...over });
const many = (n: number) => Array.from({ length: n }, (_, i) => doneAt(at(9, i)));

describe('lakeVars (datum → vars)', () => {
  const rows: [string, PickTask[], number, number][] = [
    ['nothing ticked: the still lake', [task(), task({ dueDate: '2026-09-01' })], 0, 0],
    ['one ticked today', [doneAt(at(9)), task()], 1, 1],
    ['two ticked today', many(2), 2, 2],
    ['seven ticked today', many(7), 7, 3],
    ['twelve ticked today: seven boats, the text names 12', many(12), 7, 3],
    ['a sub-task does not count', [doneAt(at(9), { parentId: 'p' }), doneAt(at(10))], 1, 1],
    ['ticked yesterday does not count', [doneAt(at(22, 0, 1)), doneAt(at(9))], 1, 1],
    ['un-ticked again: gone', [task({ completedAt: undefined })], 0, 0],
  ];
  for (const [name, tasks, done, sign] of rows)
    it(name, () => expect(lakeVars(tasks, DAY)).toEqual({ done, sign }));

  it('rule 3: open, waiting and overdue things change nothing, and time alone takes nothing away', () => {
    const ticked = many(3);
    const base = lakeVars(ticked, DAY);
    const open = [
      task(),
      task({ dueDate: '2026-09-01' }),
      task({ plannedFor: DAY }),
      task({ someday: true }),
      task({ parentId: 'x' }),
    ];
    expect(lakeVars([...ticked, ...open], DAY)).toEqual(base);
    // the same day from morning to the minute before midnight: the same vars (only the light of the sky moves)
    for (let h = 9; h < 24; h++)
      expect(lakeVars(ticked, toDateString(new Date(at(h, 59))))).toEqual(base);
    // the next day starts with the still lake (the count changes with the date, never while one looks)
    expect(lakeVars(ticked, '2026-10-03')).toEqual({ done: 0, sign: 0 });
  });

  it('carries numbers only (no title, no string)', () => {
    const v = lakeVars([doneAt(at(9), { title: 'Geheimnis' } as Partial<PickTask>)], DAY);
    expect(Object.values(v).every((x) => typeof x === 'number')).toBe(true);
    expect(JSON.stringify(v)).not.toContain('Geheimnis');
  });

  it('the widget declares the lake and its fallback sign; "Heute" keeps no picture', () => {
    const open = manifest.widgets.find((w) => w.id === 'open')!;
    expect(open.picture).toMatchObject({ step: 2, spot: 'lake', sign: 'ticks' });
    expect(manifest.widgets.find((w) => w.id === 'next')!.picture).toBeUndefined();
  });
});

class RO {
  constructor(private cb: () => void) {}
  observe() {
    this.cb();
  }
  disconnect() {}
}
const base = { listId: 'inbox', done: false, priority: 0, order: 0 };

function renderCard(kind: PictureKind) {
  return render(
    <MemoryRouter>
      <PictureKindContext.Provider value={kind}>
        <section data-size="m" data-picture={kind}>
          <OpenTasksWidget />
        </section>
      </PictureKindContext.Provider>
    </MemoryRouter>,
  );
}
const summary = () => document.querySelector('p[class*="summary"]')?.textContent ?? '';
const hulls = (el: Element) =>
  [...el.querySelectorAll('[data-part="hull"]')].reduce(
    (n, p) => n + (p.getAttribute('d')?.match(/[Mm]/g) ?? []).length,
    0,
  );

describe('the card "Offene ToDos" with its lake', () => {
  beforeEach(async () => {
    setNow(() => at(10));
    await db.table('todos_task').clear();
    resetPictureVars();
    resetActs();
    vi.stubGlobal('ResizeObserver', RO);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 336,
      height: 269,
      top: 0,
      left: 0,
      right: 336,
      bottom: 269,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    useUiStore.getState().setPictures('playful');
    useUiStore.getState().setPictureShown('todos', true);
    await taskRepo.create({ ...base, title: 'Formular ausfüllen' });
    await taskRepo.create({ ...base, title: 'Termin vereinbaren' });
    await taskRepo.create({ ...base, title: 'Recherche', done: true, completedAt: at(9) });
    await taskRepo.create({ ...base, title: 'Bücher', done: true, completedAt: at(9, 30) });
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    setNow();
  });

  it('shows the lake with one boat per thing ticked today and names them in the summary', async () => {
    renderCard('scene');
    const pic = await screen.findByTestId('card-picture');
    await waitFor(() => expect(hulls(pic)).toBe(2));
    expect(pic).toHaveAttribute('aria-hidden', 'true');
    expect(summary()).toBe('2 offen · 2 heute erledigt');
  });

  it('nothing open but things ticked: the empty line names them beside the boats', async () => {
    for (const x of await taskRepo.active().toArray())
      if (!x.done) await taskRepo.update(x.id, { done: true, completedAt: at(9, 45) });
    const { container } = renderCard('scene');
    const pic = await screen.findByTestId('card-picture');
    await waitFor(() => expect(hulls(pic)).toBe(4));
    expect(container).toHaveTextContent('Keine offenen Aufgaben · 4 heute erledigt');
  });

  it('"Aufgeräumt": the card as before the package – no picture, two-part summary', async () => {
    useUiStore.getState().setPictures('tidy');
    // tidy: home gives the card no picture kind
    const { container } = renderCard('none');
    await waitFor(() => expect(summary()).toBe('2 offen'));
    expect(container.querySelector('[data-card-picture]')).toBeNull();
    expect(container.querySelector('svg')).toBeNull();
  });

  it('a tick lets the new boat sail in; an undo takes it away without one', async () => {
    renderCard('scene');
    const pic = await screen.findByTestId('card-picture');
    await waitFor(() => expect(hulls(pic)).toBe(2));
    expect(pic.querySelector('[data-new]')).toBeNull();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Formular ausfüllen' }));
    await waitFor(() => expect(hulls(pic)).toBe(3));
    expect(pic.querySelectorAll('[data-new="sail"]').length).toBeGreaterThan(0);
    expect(summary()).toBe('1 offen · 3 heute erledigt');
    // the undo of the toast: the boat leaves, nothing plays
    await act(async () => {
      const t = (await taskRepo.active().toArray()).find((x) => x.title === 'Formular ausfüllen')!;
      await taskRepo.update(t.id, { done: false, completedAt: undefined });
    });
    await waitFor(() => expect(hulls(pic)).toBe(2));
    expect(pic.querySelector('[data-new]')).toBeNull();
  });

  it('a tick from elsewhere (another device, a sync) brings the boat without a celebration', async () => {
    renderCard('scene');
    const pic = await screen.findByTestId('card-picture');
    await waitFor(() => expect(hulls(pic)).toBe(2));
    await act(async () => {
      const t = (await taskRepo.active().toArray()).find((x) => x.title === 'Termin vereinbaren')!;
      await taskRepo.update(t.id, { done: true, completedAt: at(10) });
    });
    await waitFor(() => expect(hulls(pic)).toBe(3));
    expect(pic.querySelector('[data-new]')).toBeNull();
  });
});

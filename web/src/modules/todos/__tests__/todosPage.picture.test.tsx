// @vitest-environment jsdom
/**
 * Pictures round 2, package 2 (handoff 2 "Tests" 1–4): the lake on the page `/todos` – its places, its caption, the
 * off switches and the board. QA round 7: only while no ToDo is open (beside open rows the list carries the day).
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { setNow } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import type * as Ui from '@/ui';
import { resetActs } from '@/ui/scene/act';
import { resetPictureVars } from '@/ui/scene/usePictureVars';
import { listRepo, taskRepo } from '../repo';
import TodosPage from '../routes/TodosPage';

const split = vi.hoisted(() => ({ wide: false }));
vi.mock('@/ui', async (orig) => ({
  ...(await orig<typeof Ui>()),
  useSplitView: () => split.wide,
}));

class RO {
  constructor(private cb: () => void) {}
  observe() {
    this.cb();
  }
  disconnect() {}
}

const at = (h: number, m = 0) => new Date(2026, 10, 3, h, m).getTime(); // 2026-11-03
const base = { listId: 'inbox', done: false, priority: 0, order: 0 };
const draw = (url = '/todos') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <TodosPage />
    </MemoryRouter>,
  );
const box = () => screen.getByTestId('todos-picture');
const caption = () => screen.queryByTestId('todos-picture-caption');
const hulls = (el: Element) =>
  [...el.querySelectorAll('[data-part="hull"]')].reduce(
    (n, p) => n + (p.getAttribute('d')?.match(/[Mm]/g) ?? []).length,
    0,
  );
const ticked = async (n: number) => {
  for (let i = 0; i < n; i++)
    await taskRepo.create({
      ...base,
      title: `Erledigt ${i + 1}`,
      done: true,
      completedAt: at(9, i),
    });
};

beforeEach(async () => {
  split.wide = false;
  setNow(() => at(10));
  await db.table('todos_task').clear();
  await db.table('todos_list').clear();
  await db.table('_settings').clear();
  await db.table('_meta').clear();
  await listRepo.create({ name: 'Eingang', order: 0 }, { id: 'inbox' });
  resetPictureVars();
  resetActs();
  vi.stubGlobal('ResizeObserver', RO);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    width: 476,
    height: 250,
    top: 0,
    left: 0,
    right: 476,
    bottom: 250,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  });
  useUiStore.getState().setPictures('playful');
  useUiStore.getState().setPictureShown('todos', true);
});
afterEach(async () => {
  // Let the page's pending loads land while jsdom still stands: resolving after the file's last test they hit a
  // torn-down environment and React fails with "window is not defined" (seen with vitest --shard, cf. StatusHead).
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 50));
  });
  cleanup();
  setNow();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('ToDos page: the lake', () => {
  it('a ToDo open: no lake beside the list – narrow, wide with its detail, wide without (QA round 7)', async () => {
    await taskRepo.create({ ...base, title: 'Formular ausfüllen', dueDate: '2026-11-03' });
    await ticked(2);
    const narrow = draw();
    await screen.findByRole('checkbox', { name: 'Formular ausfüllen' });
    expect(screen.queryByTestId('todos-picture')).toBeNull();
    narrow.unmount();
    split.wide = true;
    draw();
    const aside = await screen.findByRole('complementary');
    expect(screen.queryByTestId('todos-picture')).toBeNull();
    fireEvent.click(within(aside).getByRole('button', { name: /schließen/i }));
    await waitFor(() => expect(screen.queryByRole('complementary')).toBeNull());
    expect(screen.queryByTestId('todos-picture')).toBeNull();
    expect(screen.queryByTestId('card-picture')).toBeNull();
  });

  it('nothing open, wide: the 340 × 250 panel beside the empty view', async () => {
    split.wide = true;
    await ticked(2);
    draw();
    expect(await screen.findByText('2 heute erledigt')).toBeVisible();
    expect(screen.getAllByTestId('todos-picture')).toHaveLength(1);
    expect(box()).toHaveAttribute('data-place', 'beside');
    const pic = within(box()).getByTestId('card-picture');
    expect(pic).toHaveAttribute('aria-hidden', 'true');
    await waitFor(() => expect(hulls(pic)).toBe(2));
    expect(pic.querySelector('text')).toBeNull();
  });

  it('the board and the empty page: no picture', async () => {
    const empty = draw();
    expect(await screen.findByTestId('todos-empty')).toBeVisible();
    expect(screen.queryByTestId('todos-picture')).toBeNull();
    empty.unmount();
    await taskRepo.create({ ...base, title: 'Formular ausfüllen' });
    await ticked(1);
    draw('/todos?view=board');
    expect((await screen.findAllByText('Formular ausfüllen'))[0]).toBeVisible();
    expect(screen.queryByTestId('todos-picture')).toBeNull();
    expect(screen.queryByTestId('card-picture')).toBeNull();
  });

  it('everything ticked off: the view’s empty state, and the lake with its boats stays', async () => {
    await ticked(3);
    draw();
    expect(await screen.findByTestId('todos-empty')).toBeVisible();
    expect(box()).toHaveAttribute('data-place', 'strip');
    expect(screen.getByText('3 heute erledigt')).toBeVisible();
    await waitFor(() => expect(hulls(within(box()).getByTestId('card-picture'))).toBe(3));
  });

  it('caption: none at 0 – no line, no room', async () => {
    // nothing open, nothing ticked today: the still lake
    await taskRepo.create({
      ...base,
      title: 'Gestern',
      done: true,
      completedAt: new Date(2026, 10, 2, 18).getTime(),
    });
    draw();
    expect(await screen.findByTestId('todos-picture')).toBeVisible();
    expect(caption()).toBeNull();
    expect(box().querySelector('p')).toBeNull();
  });

  it('caption: the true number above seven (seven boats) and the link to the tab „Erledigt“', async () => {
    await ticked(12);
    draw('/todos?list=inbox');
    expect(await screen.findByText('12 heute erledigt')).toBeVisible();
    const pic = within(box()).getByTestId('card-picture');
    await waitFor(() => expect(hulls(pic)).toBe(7));
    const link = within(caption()!).getByRole('link', { name: 'Erledigt ansehen' });
    // the page's other filters stay
    expect(link.getAttribute('href')).toContain('view=done');
    expect(link.getAttribute('href')).toContain('list=inbox');
  });

  it('caption on the tab „Erledigt“: the number, no link', async () => {
    await ticked(1);
    draw('/todos?view=done');
    expect(await screen.findByText('1 heute erledigt')).toBeVisible();
    expect(within(caption()!).queryByRole('link')).toBeNull();
  });

  it('a sub-task or a thing done yesterday does not count', async () => {
    const parent = await taskRepo.create({ ...base, title: 'Umzug' });
    await taskRepo.create({
      ...base,
      title: 'Kisten',
      parentId: parent.id,
      done: true,
      completedAt: at(9),
    });
    await taskRepo.create({
      ...base,
      title: 'Gestern',
      done: true,
      completedAt: new Date(2026, 10, 2, 18).getTime(),
    });
    draw();
    await screen.findByRole('checkbox', { name: 'Umzug' });
    expect(caption()).toBeNull();
  });

  it('the last tick on the page brings the lake with its boats; an un-tick takes it away (QA round 7)', async () => {
    await taskRepo.create({ ...base, title: 'Formular ausfüllen' });
    await ticked(1);
    // the list itself shows the done rows ("Alle" hides them), so the un-tick happens on the page too
    draw('/todos?list=inbox');
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Formular ausfüllen' }));
    expect(await screen.findByText('2 heute erledigt')).toBeVisible();
    const pic = await waitFor(() => within(box()).getByTestId('card-picture'));
    await waitFor(() => expect(hulls(pic)).toBe(2));
    // something open again: the list carries the day
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Erledigt 1' }));
    await waitFor(() => expect(screen.queryByTestId('todos-picture')).toBeNull());
  });

  it('midnight: the caption and the picture go back to 0 together at the minute tick', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] });
    try {
      setNow(() => at(23, 59));
      await ticked(1);
      draw();
      await vi.waitFor(() => expect(caption()).not.toBeNull());
      setNow(() => new Date(2026, 10, 4, 0, 0, 30).getTime());
      await act(async () => {
        vi.advanceTimersByTime(61_000);
      });
      await vi.waitFor(() => expect(caption()).toBeNull());
    } finally {
      vi.useRealTimers();
    }
  });

  it('"Aufgeräumt", "Dezent" and "Bild zeigen" off: neither picture nor caption', async () => {
    // nothing open, so only the switches keep the lake away
    await ticked(2);
    for (const step of [
      () => useUiStore.getState().setPictures('tidy'),
      () => useUiStore.getState().setPictures('subtle'),
      () => {
        useUiStore.getState().setPictures('playful');
        useUiStore.getState().setPictureShown('todos', false);
      },
    ]) {
      step();
      const r = draw();
      await screen.findByTestId('todos-empty');
      expect(screen.queryByTestId('todos-picture')).toBeNull();
      expect(screen.queryByTestId('card-picture')).toBeNull();
      expect(screen.queryByText('2 heute erledigt')).toBeNull();
      r.unmount();
    }
  });
});

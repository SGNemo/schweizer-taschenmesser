// @vitest-environment jsdom
/**
 * Living scenes, package 3: the way stands in the room of today only – right at the top of its right column (the
 * picture's place of planner-day-look) – never in a later day's room, nor in „Woche“. Monday 2026-11-09, invented data.
 */
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { createCollectionRepo } from '@/core/db/repo';
import { getManifest } from '@/core/modules/registry';
import { setNow } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { assignmentRepo } from '../repo';
import { rememberRoom } from '../room';
import PlannerPage from '../routes/PlannerPage';

const NOW = new Date(2026, 10, 9, 10, 0).getTime();
const TODAY = '2026-11-09';
const taskRepo = createCollectionRepo(getManifest('todos')!, 'task');
const draw = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <PlannerPage />
    </MemoryRouter>,
  );

beforeEach(async () => {
  setNow(() => NOW);
  rememberRoom(TODAY, '');
  for (const t of db.tables) await t.clear();
  await db.table('_modules').put({
    id: 'todos',
    enabled: true,
    dataPolicy: null,
    createdAt: 1,
    updatedAt: 1,
    deviceId: 't',
    deletedAt: null,
    _f: {},
  });
  for (const [title, date] of [
    ['Heute A', TODAY],
    ['Morgen B', '2026-11-10'],
  ] as const) {
    const task = await taskRepo.create({
      listId: 'inbox',
      title,
      done: false,
      priority: 0,
      order: 0,
    });
    await assignmentRepo.upsert(`todos:${task.id}#0`, {
      itemKey: `todos:${task.id}`,
      k: 0,
      of: 1,
      date,
      minutes: 10,
      order: 0,
      reason: 'new',
    });
  }
  useUiStore.getState().setPictures('playful');
  useUiStore.getState().setPictureShown('planner', true);
});
afterEach(() => setNow());

describe('the way in the day room', () => {
  it('today: at the top of the right column', async () => {
    draw(`/planner?day=${TODAY}`);
    const room = await screen.findByTestId(`day-${TODAY}`);
    await within(room).findByText('Heute A');
    const way = within(room).getByTestId('room-way');
    expect(way).toHaveAttribute('aria-hidden', 'true');
    expect(way.parentElement!.firstElementChild).toBe(way);
  });
  it('a later day: none', async () => {
    draw('/planner?day=2026-11-10');
    const room = await screen.findByTestId('day-2026-11-10');
    await within(room).findByText('Morgen B');
    expect(screen.queryByTestId('room-way')).toBeNull();
  });
  it('„Woche“: none', async () => {
    draw(`/planner?week=${TODAY}`);
    const sheet = await screen.findByTestId(`day-${TODAY}`);
    await within(sheet).findByText('Heute A');
    expect(screen.queryByTestId('room-way')).toBeNull();
  });
});

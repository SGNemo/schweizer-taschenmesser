// @vitest-environment jsdom
/** „Mit KI planen …“ in the planner's page menu: there while AI is on and the chat is active, gone with „KI abschalten“. */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { switchAiOff, switchAiOn } from '@/core/ai/switch';
import { db } from '@/core/db/db';
import { setNow } from '@/core/time/now';
import { tPlanner } from '@/strings.planner';
import PlannerPage from '../routes/PlannerPage';

const NOW = new Date(2026, 10, 9, 10, 0).getTime(); // Monday 2026-11-09

const draw = () =>
  render(
    <MemoryRouter initialEntries={['/planner?week=2026-11-09']}>
      <PlannerPage />
    </MemoryRouter>,
  );

async function openMenu() {
  fireEvent.click(await screen.findByRole('button', { name: tPlanner.head.menu }));
  // The paste entry is always there: the menu is open and complete when it shows.
  await screen.findByRole('menuitem', { name: tPlanner.paste.menu });
}

beforeEach(async () => {
  setNow(() => NOW);
  for (const t of [
    'planner_day',
    'planner_item',
    'planner_assignment',
    '_settings',
    '_meta',
    '_modules',
  ])
    await db.table(t).clear();
  for (const id of ['todos', 'chat'])
    await db.table('_modules').put({
      id,
      enabled: true,
      dataPolicy: null,
      createdAt: 1,
      updatedAt: 1,
      deviceId: 't',
      deletedAt: null,
      _f: {},
    });
});
afterEach(async () => {
  cleanup();
  await switchAiOn();
  setNow();
});

describe('planner page menu: „Mit KI planen …“', () => {
  it('is offered while AI is on', async () => {
    draw();
    await openMenu();
    expect(await screen.findByRole('menuitem', { name: tPlanner.chatAi.menu })).toBeInTheDocument();
  });

  it('is hidden when AI is switched off', async () => {
    await switchAiOff('device');
    draw();
    await openMenu();
    // The module states load after the first paint; give the menu time to take the entry in, were it going to.
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(screen.queryByRole('menuitem', { name: tPlanner.chatAi.menu })).toBeNull();
  });
});

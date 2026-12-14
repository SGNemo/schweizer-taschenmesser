// @vitest-environment jsdom
/**
 * A chat answer opens „Plan einfügen“ through `ChatPasteDialog` (own confirm label, the context's „· fest“ marks
 * stripped). A „fest“ thing that the answer moves stays unticked by default and stays where it is; applying is one undo.
 */
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { createCollectionRepo } from '@/core/db/repo';
import { enableModule } from '@/core/modules/activation';
import { getManifest } from '@/core/modules/registry';
import { setNow } from '@/core/time/now';
import { resetUndoJournal, undoDepth, undoLast } from '@/core/undo';
import { tPlanner } from '@/strings.planner';
import manifest from '../manifest';
import ChatPasteDialog from '../components/ChatPasteDialog';
import { assignmentRepo } from '../repo';
import { runsSettled, setManifestsForTests } from '../services';

const SA = '2026-11-28';
const SO = '2026-11-29';

const todos = getManifest('todos')!;
const taskRepo = createCollectionRepo(todos, 'task');

const place = async () => {
  const rows = await assignmentRepo.active().toArray();
  return Object.fromEntries(
    ['a', 'b'].map((id) => [id, rows.find((r) => r.itemKey === `todos:${id}`)?.date ?? 'none']),
  );
};

beforeEach(async () => {
  setNow(() => new Date(`${SA}T16:00:00`).getTime());
  for (const t of [
    'planner_day',
    'planner_item',
    'planner_assignment',
    'todos_task',
    'todos_list',
    '_settings',
    '_meta',
    '_modules',
  ])
    await db.table(t).clear();
  setManifestsForTests(async () => [todos]);
  await createCollectionRepo(todos, 'list').create({ name: 'Eingang', order: 0 }, { id: 'inbox' });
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
  await enableModule(manifest);
  for (const [id, title, locked] of [
    ['a', 'Miete überweisen', true],
    ['b', 'Bad putzen', false],
  ] as const) {
    await taskRepo.create(
      { listId: 'inbox', done: false, priority: 0, order: 0, title, estimateMin: 30 },
      { id },
    );
    await assignmentRepo.create(
      {
        itemKey: `todos:${id}`,
        k: 0,
        of: 1,
        date: SA,
        minutes: 30,
        order: 0,
        reason: locked ? 'pinned' : 'new',
        ...(locked ? { locked: true } : {}),
      },
      { id: `todos:${id}#0` },
    );
  }
  resetUndoJournal();
});
afterEach(async () => {
  cleanup();
  await runsSettled();
  setNow();
  setManifestsForTests(undefined);
  resetUndoJournal();
});

// The answer copies the context's mark „· fest“ back and moves both things to Sunday.
const ANSWER = `Hier mein Vorschlag:\n\nSonntag 29.11.:\n- Miete überweisen (30 Min) · fest\n- Bad putzen (30 Min)`;

describe('ChatPasteDialog', () => {
  it('uses the chat’s confirm label and note; a moved „fest“ thing is unticked, the other one ticked', async () => {
    render(<ChatPasteDialog text={ANSWER} onClose={() => undefined} />);
    expect(await screen.findByRole('button', { name: tPlanner.chatAi.apply })).toBeInTheDocument();
    expect(screen.getByText(tPlanner.chatAi.lockedStay)).toBeInTheDocument();
    // „· fest“ was stripped: both lines are known things, not new ones.
    const fest = await screen.findByRole('checkbox', { name: /Miete überweisen/ });
    const free = await screen.findByRole('checkbox', { name: /Bad putzen/ });
    expect(fest).not.toBeChecked();
    expect(free).toBeChecked();
    expect(fest.getAttribute('aria-label') ?? fest.closest('label')?.textContent).not.toMatch(
      /neu/i,
    );
  });

  it('applies as one undo step: the locked thing stays, the free one moves, one undo brings it back', async () => {
    const onClose = vi.fn();
    render(<ChatPasteDialog text={ANSWER} onClose={onClose} />);
    await screen.findByRole('checkbox', { name: /Bad putzen/ }); // the preview is read
    await userEvent.click(screen.getByRole('button', { name: tPlanner.chatAi.apply }));
    await waitFor(() => expect(onClose).toHaveBeenCalledWith(true));
    await runsSettled();
    expect(await place()).toEqual({ a: SA, b: SO });
    expect(undoDepth()).toBe(1);
    expect(await undoLast()).toBeTruthy();
    await runsSettled();
    expect(await place()).toEqual({ a: SA, b: SA });
  });

  it('with the locked line ticked by hand it moves; nothing else changes', async () => {
    const onClose = vi.fn();
    render(<ChatPasteDialog text={ANSWER} onClose={onClose} />);
    await userEvent.click(await screen.findByRole('checkbox', { name: /Miete überweisen/ }));
    await userEvent.click(screen.getByRole('button', { name: tPlanner.chatAi.apply }));
    await waitFor(() => expect(onClose).toHaveBeenCalledWith(true));
    await runsSettled();
    expect((await place()).a).toBe(SO);
    expect(undoDepth()).toBe(1);
  });

  it('closing without the confirm button writes nothing', async () => {
    const onClose = vi.fn();
    render(<ChatPasteDialog text={ANSWER} onClose={onClose} />);
    await screen.findByRole('button', { name: tPlanner.chatAi.apply });
    await userEvent.click(screen.getByRole('button', { name: /Abbrechen|Cancel/ }));
    expect(onClose).toHaveBeenCalledWith(false);
    expect(await place()).toEqual({ a: SA, b: SA });
    expect(undoDepth()).toBe(0);
  });
});

describe('shrinking through the answer (a known thing with other minutes)', () => {
  const SHRINK = 'Samstag 28.11.:\n- Bad putzen (20 Min)';
  const estimate = async () => (await taskRepo.get('b'))?.estimateMin;
  const rowMinutes = async () =>
    (await assignmentRepo.active().toArray()).find((r) => r.itemKey === 'todos:b')?.minutes;

  it('is a change of its own: „Übernehmen“ is offered, not „Es ist schon alles so“, and old and new are shown in words', async () => {
    render(<ChatPasteDialog text={SHRINK} onClose={() => undefined} />);
    const apply = await screen.findByRole('button', { name: tPlanner.chatAi.apply });
    await waitFor(() => expect(apply).toBeEnabled());
    expect(screen.queryByText(tPlanner.paste.nothing)).toBeNull();
    expect(screen.getByRole('checkbox', { name: /Bad putzen/ })).toBeChecked();
    expect(
      screen.getByText(new RegExp(tPlanner.paste.resized('30 Min', '20 Min'))),
    ).toBeInTheDocument();
    expect(screen.queryByText(/→/)).toBeNull();
  });

  it('writes the new duration, keeps the day, and one undo brings the old one back', async () => {
    const onClose = vi.fn();
    render(<ChatPasteDialog text={SHRINK} onClose={onClose} />);
    const apply = await screen.findByRole('button', { name: tPlanner.chatAi.apply });
    await waitFor(() => expect(apply).toBeEnabled());
    await userEvent.click(apply);
    await waitFor(() => expect(onClose).toHaveBeenCalledWith(true));
    await runsSettled();
    expect(await estimate()).toBe(20);
    expect(await rowMinutes()).toBe(20);
    expect((await place()).b).toBe(SA);
    expect(undoDepth()).toBe(1);
    await undoLast();
    await runsSettled();
    expect(await estimate()).toBe(30);
    expect(await rowMinutes()).toBe(30);
    expect((await place()).b).toBe(SA);
  });

  it('a „fest“ thing’s new length is unticked by default: nothing to write until he ticks it', async () => {
    render(
      <ChatPasteDialog
        text={'Samstag 28.11.:\n- Miete überweisen (20 Min) · fest'}
        onClose={() => undefined}
      />,
    );
    const box = await screen.findByRole('checkbox', { name: /Miete überweisen/ });
    expect(box).not.toBeChecked();
    // Said as such: a locked thing's length changes only when he ticks it.
    expect(screen.getByText(new RegExp(tPlanner.paste.fixedResize))).toBeInTheDocument();
    expect(
      screen.getByText(new RegExp(tPlanner.paste.resized('30 Min', '20 Min'))),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: tPlanner.chatAi.apply })).toBeDisabled();
    await userEvent.click(box);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: tPlanner.chatAi.apply })).toBeEnabled(),
    );
  });
});

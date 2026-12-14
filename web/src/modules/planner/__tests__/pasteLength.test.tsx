// @vitest-environment jsdom
/**
 * A pasted length (matchPaste / pasteKnown / applyPaste): only a thing whose source keeps an estimate takes it, never a
 * routine's turn, never a thing in parts; a thing that has no estimate yet takes it as one. Where it cannot, the line
 * says so calmly and nothing is written.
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
import { applyPaste, pasteKnown } from '../actions';
import ChatPasteDialog from '../components/ChatPasteDialog';
import manifest from '../manifest';
import { lengthIgnored, matchPaste, readPastedPlan, resized } from '../pastePlan';
import { assignmentRepo, itemRepo } from '../repo';
import { runsSettled, setManifestsForTests } from '../services';

const SA = '2026-11-28';
const SO = '2026-11-29';
const MO = '2026-11-30';

const todos = getManifest('todos')!;
const routines = getManifest('routines')!;
const lists = getManifest('lists')!;
const taskRepo = createCollectionRepo(todos, 'task');
const routineRepo = createCollectionRepo(routines, 'routine');
const listRepo = createCollectionRepo(lists, 'list');
const listItemRepo = createCollectionRepo(lists, 'item');

const rowsOf = async (key: string) =>
  (await assignmentRepo.active().toArray()).filter((r) => r.itemKey === key);

async function preview(text: string) {
  return matchPaste(readPastedPlan(text, SA), await pasteKnown(), SA, 'none');
}

beforeEach(async () => {
  setNow(() => new Date(`${SA}T16:00:00`).getTime());
  for (const t of [
    'planner_day',
    'planner_item',
    'planner_assignment',
    'todos_task',
    'todos_list',
    'routines_routine',
    'lists_list',
    'lists_item',
    '_settings',
    '_meta',
    '_modules',
  ])
    await db.table(t).clear();
  setManifestsForTests(async () => [todos, routines, lists]);
  await createCollectionRepo(todos, 'list').create({ name: 'Eingang', order: 0 }, { id: 'inbox' });
  for (const id of ['todos', 'routines', 'lists'])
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
  await enableModule(manifest);
  resetUndoJournal();
});
afterEach(async () => {
  cleanup();
  await runsSettled();
  setNow();
  setManifestsForTests(undefined);
  resetUndoJournal();
});

describe('a routine’s turn takes no pasted length', () => {
  const routineMinutes = async () => (await routineRepo.get('r'))?.minutes;
  beforeEach(async () => {
    await routineRepo.create(
      {
        name: 'Fenster putzen',
        repeat: { freq: 'weekly', interval: 1 },
        startDate: SO,
        dueDate: SO,
        people: [],
        turn: 0,
        minutes: 30,
      },
      { id: 'r' },
    );
  });

  it('is known with its length staying (not resizable) and the paste is no resize', async () => {
    const known = (await pasteKnown()).find((k) => k.title === 'Fenster putzen');
    expect(known).toBeDefined();
    expect(known!.resizable).toBeUndefined();
    expect(known!.lengthStays).toEqual({ minutes: 30 });
    expect(resized(known!, 45)).toBe(false);
    expect(lengthIgnored(known!, 45)).toBe(true);
    expect(lengthIgnored(known!, 30)).toBe(false);
    const { lines } = await preview(`Sonntag 29.11.:\n- Fenster putzen (45 Min)`);
    expect(lines[0]!.change).toBe('same');
  });

  it('the preview says „Länge bleibt“, and nothing is written', async () => {
    render(
      <ChatPasteDialog
        text={'Sonntag 29.11.:\n- Fenster putzen (45 Min)'}
        onClose={() => undefined}
      />,
    );
    expect(await screen.findByText(new RegExp(tPlanner.paste.lengthStays))).toBeInTheDocument();
    expect(screen.queryByText(/von 30 Min auf 45 Min/)).toBeNull();
    const { lines } = await preview(`Sonntag 29.11.:\n- Fenster putzen (45 Min)`);
    expect(await applyPaste(lines, [], {})).toBe(false);
    expect(await routineMinutes()).toBe(30);
    expect(undoDepth()).toBe(0);
  });

  it('a move to another day keeps the routine’s minutes (and writes no plan length)', async () => {
    const { lines } = await preview(`Montag 30.11.:\n- Fenster putzen (45 Min)`);
    expect(lines[0]!.change).toBe('move');
    expect(await applyPaste(lines, [], {})).toBe(true);
    await runsSettled();
    expect(await routineMinutes()).toBe(30);
    expect((await itemRepo.get('routines:r:' + SO))?.durationMin).toBeUndefined();
    const rows = await rowsOf(`routines:r:${SO}`);
    expect(rows.map((r) => r.date)).toEqual([MO]);
    expect(rows[0]!.minutes).toBe(30);
  });
});

describe('a move of a thing whose length stays, with no row yet', () => {
  it('lays the routine’s occurrence with its own minutes, not the pasted ones', async () => {
    await routineRepo.create(
      {
        name: 'Bad putzen',
        repeat: { freq: 'weekly', interval: 1 },
        startDate: SO,
        dueDate: SO,
        people: [],
        turn: 0,
        minutes: 25,
      },
      { id: 'b' },
    );
    expect(await rowsOf(`routines:b:${SO}`)).toEqual([]);
    const { lines } = await preview(`Montag 30.11.:\n- Bad putzen (90 Min)`);
    expect(lines[0]!.change).toBe('move');
    expect(await applyPaste(lines, [], {})).toBe(true);
    await runsSettled();
    const rows = await rowsOf(`routines:b:${SO}`);
    expect(rows.map((r) => r.date)).toEqual([MO]);
    expect(rows[0]!.minutes).toBe(25);
    expect((await routineRepo.get('b'))?.minutes).toBe(25);
  });
});

describe('a thing in parts', () => {
  beforeEach(async () => {
    await taskRepo.create(
      {
        listId: 'inbox',
        done: false,
        priority: 0,
        order: 0,
        title: 'Keller räumen',
        estimateMin: 30,
      },
      { id: 'k' },
    );
    for (const [k, date] of [
      [0, SA],
      [1, SO],
    ] as const)
      await assignmentRepo.create(
        { itemKey: 'todos:k', k, of: 2, date, minutes: 15, order: 0, reason: 'new' },
        { id: `todos:k#${k}` },
      );
  });

  it('keeps the sum of its parts, is no resize, and says „in Teilen geplant“', async () => {
    const known = (await pasteKnown()).find((k) => k.title === 'Keller räumen')!;
    expect(known.resizable).toBeUndefined();
    expect(known.lengthStays).toEqual({ minutes: 30, parts: true });
    expect(resized(known, 20)).toBe(false);
    render(
      <ChatPasteDialog
        text={'Samstag 28.11.:\n- Keller räumen (20 Min)'}
        onClose={() => undefined}
      />,
    );
    expect(
      await screen.findByText(new RegExp(tPlanner.paste.lengthStaysParts)),
    ).toBeInTheDocument();
    const { lines } = await preview('Samstag 28.11.:\n- Keller räumen (20 Min)');
    expect(await applyPaste(lines, [], {})).toBe(false);
    expect((await taskRepo.get('k'))?.estimateMin).toBe(30);
    expect((await rowsOf('todos:k')).map((r) => r.minutes)).toEqual([15, 15]);
  });
});

describe('a resizable thing without an estimate', () => {
  beforeEach(async () => {
    await taskRepo.create(
      { listId: 'inbox', done: false, priority: 0, order: 0, title: 'Steuer machen' },
      { id: 's' },
    );
  });

  it('takes pasted minutes as its estimate, in one undo step', async () => {
    const known = (await pasteKnown()).find((k) => k.title === 'Steuer machen')!;
    expect(known.resizable).toBe(true);
    expect(known.minutes).toBeUndefined();
    expect(resized(known, 20)).toBe(true);
    const { lines } = await preview('Samstag 28.11.:\n- Steuer machen (20 Min)');
    expect(lines[0]!.change).not.toBe('same');
    const onClose = vi.fn();
    render(
      <ChatPasteDialog text={'Samstag 28.11.:\n- Steuer machen (20 Min)'} onClose={onClose} />,
    );
    // No „old“ value to show: just what it becomes.
    expect(
      await screen.findByText(new RegExp(tPlanner.paste.minutes('20 Min'))),
    ).toBeInTheDocument();
    const apply = screen.getByRole('button', { name: tPlanner.chatAi.apply });
    await waitFor(() => expect(apply).toBeEnabled());
    await userEvent.click(apply);
    await waitFor(() => expect(onClose).toHaveBeenCalledWith(true));
    await runsSettled();
    expect((await taskRepo.get('s'))?.estimateMin).toBe(20);
    expect(undoDepth()).toBe(1);
    await undoLast();
    await runsSettled();
    expect((await taskRepo.get('s'))?.estimateMin).toBeUndefined();
  });
});

describe('a source without an estimate', () => {
  beforeEach(async () => {
    await listRepo.create(
      { name: 'Urlaub', kind: 'packing', order: 0, tripDate: MO },
      { id: 'pl' },
    );
    await listItemRepo.create({ listId: 'pl', name: 'Hut', done: false, order: 0 });
  });

  it('is not resizable and nothing is written to the plan item or the source', async () => {
    const known = (await pasteKnown()).find((k) => k.key === 'lists:pl')!;
    expect(known).toBeDefined();
    expect(known.resizable).toBeUndefined();
    expect(known.lengthStays).toBeDefined();
    expect(resized(known, 5)).toBe(false);
    // Pasted onto another day with other minutes: it moves, its length is not touched.
    const { lines } = await preview(`Montag 30.11.:\n- ${known.title} (5 Min)`);
    expect(lines[0]!.known?.key).toBe('lists:pl');
    expect(lines[0]!.change).toBe('move');
    expect(await applyPaste(lines, [], {})).toBe(true);
    await runsSettled();
    expect((await itemRepo.get('lists:pl'))?.durationMin).toBeUndefined();
    const rows = await rowsOf('lists:pl');
    expect(rows.map((r) => r.date)).toEqual([MO]);
    // The new row has the source's own length, not the pasted 5 minutes.
    expect(rows[0]!.minutes).not.toBe(5);
    expect(rows[0]!.minutes).toBeGreaterThan(0);
  });
});

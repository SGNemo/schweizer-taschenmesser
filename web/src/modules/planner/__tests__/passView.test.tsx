// @vitest-environment jsdom
/**
 * Planner day room 3: the pass „Einmal durchgehen“ on the page – the offer, the three steps, the draft and what each
 * step writes (key-level spy). Monday 2026-11-09, invented data.
 */
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { db } from '@/core/db/db';
import { getMeta } from '@/core/db/metaKv';
import { createCollectionRepo } from '@/core/db/repo';
import { getManifest } from '@/core/modules/registry';
import { setSettings } from '@/core/settings/settings';
import { setNow } from '@/core/time/now';
import { resetUndoJournal, undoDepth } from '@/core/undo';
import { PASS_DISMISSED_KEY, PASS_DRAFT_KEY, PASS_KNOWN_KEY } from '../pass';
import { assignmentRepo } from '../repo';
import { rememberRoom } from '../room';
import PlannerPage from '../routes/PlannerPage';
import { afterText } from '../routes/PassView';
import { LAST_RUN_KEY } from '../run';
import { setManifestsForTests } from '../services';
import { DEFAULT_PLANNER_SETTINGS, PLANNER_SCOPE } from '../settings';
import { written } from './metaSpy';

const NOW = new Date(2026, 10, 9, 10, 0).getTime();
const TODAY = '2026-11-09';
const todos = getManifest('todos')!;
const taskRepo = createCollectionRepo(todos, 'task');
const ids: Record<string, string> = {};

function Where() {
  const loc = useLocation();
  return <p data-testid="where">{loc.pathname + loc.search}</p>;
}
const draw = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route
          path="*"
          element={
            <>
              <PlannerPage />
              <Where />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
const settle = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 80));
  });
const plannerTables = (tables: string[]) =>
  tables.filter((x) => x.startsWith('planner_') && x !== 'planner_run');
const metaOf = (keys: string[]) => keys.filter((k) => k !== LAST_RUN_KEY);

async function task(title: string, date?: string, extra: Record<string, unknown> = {}) {
  const x = await taskRepo.create({
    listId: 'inbox',
    title,
    done: false,
    priority: 0,
    order: Object.keys(ids).length,
    estimateMin: 15,
    ...extra,
  });
  ids[title] = x.id;
  if (date)
    await assignmentRepo.upsert(`todos:${x.id}#0`, {
      itemKey: `todos:${x.id}`,
      k: 0,
      of: 1,
      date,
      minutes: 15,
      order: 0,
      reason: 'new',
    });
  return x;
}

beforeEach(async () => {
  setNow(() => NOW);
  rememberRoom(TODAY, '');
  for (const t of db.tables) await t.clear();
  for (const k of Object.keys(ids)) delete ids[k];
  resetUndoJournal();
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
  setManifestsForTests(async () => [todos]);
  await task('Steuer sortieren', '2026-11-02');
  await task('Keller', '2026-11-03');
  await task('Fahrrad', '2026-11-04');
  await task('Arzt anrufen', '2026-11-05');
  await task('Paket', '2026-11-06');
  await task('Heute schon', TODAY);
});
afterEach(() => {
  setNow();
  setManifestsForTests(undefined);
});

describe('the offer', () => {
  it('five from before: first hint in today’s room; ✕ writes only `passDismissed` and `passKnown`', async () => {
    draw(`/planner?day=${TODAY}`);
    const offer = await screen.findByTestId('pass-offer');
    expect(offer).toHaveTextContent('Einiges wartet.');
    const w = await written(async () => {
      fireEvent.click(within(offer).getByRole('button', { name: 'Hinweis schließen' }));
      await waitFor(() => expect(screen.queryByTestId('pass-offer')).toBeNull());
      await settle();
    });
    expect(metaOf(w.meta).sort()).toEqual([PASS_DISMISSED_KEY, PASS_KNOWN_KEY].sort());
    expect(w.tables.filter((x) => x !== '_outbox')).toEqual([]);
    expect(((await getMeta<string[]>(PASS_DISMISSED_KEY)) ?? []).length).toBe(5);
  });

  it('four from before: no offer; the ⋯ entry stays', async () => {
    await taskRepo.update(ids['Paket']!, { done: true });
    draw(`/planner?day=${TODAY}`);
    await screen.findByText('Heute schon');
    await settle();
    expect(screen.queryByTestId('pass-offer')).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: 'Weitere Optionen' })[0]!);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Einmal durchgehen' }));
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/planner?pass=1'));
    await screen.findByTestId('planner-pass');
  });

  it('the setting „Durchgang anbieten“ off: no offer', async () => {
    await setSettings(PLANNER_SCOPE, { passOffer: false }, DEFAULT_PLANNER_SETTINGS);
    draw(`/planner?day=${TODAY}`);
    await screen.findByText('Heute schon');
    await settle();
    expect(screen.queryByTestId('pass-offer')).toBeNull();
  });
});

describe('the pass', () => {
  it('walks three steps: tick → lay on today → spread; one undo entry each; the end lands in today’s room', async () => {
    draw('/planner?pass=1');
    await screen.findByRole('heading', { name: /Was davon ist schon erledigt\?/ });
    // Step 1: tick two of „Von vorher“.
    const w1 = await written(async () => {
      fireEvent.click(await screen.findByRole('checkbox', { name: 'Steuer sortieren' }));
      const keller = screen.getByRole('checkbox', { name: 'Keller' });
      keller.focus();
      fireEvent.click(keller);
      await settle();
      // A tick never takes the focus to the heading (A11Y: Tab / Space on the checkboxes).
      expect(keller).toHaveFocus();
    });
    // A tick only keeps the draft (keys).
    expect(metaOf(w1.meta)).toEqual([PASS_DRAFT_KEY]);
    expect(await getMeta(PASS_DRAFT_KEY)).toEqual({
      step: 1,
      ticked: [`todos:${ids['Steuer sortieren']}`, `todos:${ids['Keller']}`],
    });
    const w2 = await written(async () => {
      fireEvent.click(screen.getByRole('button', { name: '2 abhaken' }));
      await screen.findByRole('heading', { name: /Was ist heute dran\?/ });
      await settle();
    });
    expect(plannerTables(w2.tables)).toEqual([]);
    expect(w2.tables).toContain('todos_task');
    expect(undoDepth()).toBe(1);
    // Step 2: „Schon auf heute“ is a quiet block; lay one on today.
    expect(screen.getByTestId('pass-on-today')).toHaveTextContent('Heute schon');
    fireEvent.click(screen.getByRole('checkbox', { name: 'Fahrrad' }));
    fireEvent.click(screen.getByRole('button', { name: 'Auf heute legen' }));
    await screen.findByRole('heading', { name: /Wohin mit dem Rest\?/ });
    expect(undoDepth()).toBe(2);
    const fahrrad = await assignmentRepo.active().toArray();
    expect(fahrrad.find((r) => r.itemKey === `todos:${ids['Fahrrad']}`)?.date).toBe(TODAY);
    // Step 3: the preview is dry; „Übernehmen“ spreads from tomorrow on.
    await screen.findByTestId('pass-preview');
    await waitFor(() => expect(screen.getByTestId('pass-confirm')).not.toBeDisabled());
    // QA 7 P12: a day that gets things names the room the spread leaves, not the room before it.
    await waitFor(() =>
      expect(
        screen.getAllByTestId('pass-day-free').some((e) => /^danach /.test(e.textContent ?? '')),
      ).toBe(true),
    );
    fireEvent.click(screen.getByTestId('pass-confirm'));
    await waitFor(() =>
      expect(screen.getByTestId('where')).toHaveTextContent(`/planner?day=${TODAY}`),
    );
    // The spread's journal entry lands with its run (queued): wait for it rather than for the navigation.
    await waitFor(() => expect(undoDepth()).toBe(3));
    for (const name of ['Arzt anrufen', 'Paket']) {
      const r = (await assignmentRepo.active().toArray()).find(
        (x) => x.itemKey === `todos:${ids[name]}`,
      );
      expect(r?.date && r.date > TODAY).toBe(true);
    }
    expect(await getMeta(PASS_DRAFT_KEY)).toBeUndefined();
    expect(await getMeta(PASS_KNOWN_KEY)).toEqual(
      expect.arrayContaining([`todos:${ids['Heute schon']}`]),
    );
    expect(await getMeta(PASS_DISMISSED_KEY)).toEqual([]);
  });

  it('a reload resumes the draft; Esc leaves for today’s room and writes nothing', async () => {
    await db.table('_meta').put({
      key: PASS_DRAFT_KEY,
      value: { step: 2, ticked: [] },
    });
    draw('/planner?pass=1');
    await screen.findByRole('heading', { name: /Was ist heute dran\?/ });
    const w = await written(async () => {
      fireEvent.keyDown(window, { key: 'Escape' });
      await waitFor(() =>
        expect(screen.getByTestId('where')).toHaveTextContent(`/planner?day=${TODAY}`),
      );
      await settle();
    });
    expect(plannerTables(w.tables)).toEqual([]);
    // Back on the page with a draft standing: leaving later writes no `passKnown` either.
    expect(metaOf(w.meta)).toEqual([]);
  });

  it('step 3 „Ohne Tag lassen“ takes the passed rows off; a „fest“ one stays and is named', async () => {
    const fest = await assignmentRepo.active().toArray();
    const paket = fest.find((r) => r.itemKey === `todos:${ids['Paket']}`)!;
    await assignmentRepo.update(paket.id, { locked: true });
    await db.table('_meta').put({ key: PASS_DRAFT_KEY, value: { step: 3, ticked: [] } });
    draw('/planner?pass=1');
    await screen.findByRole('heading', { name: /Wohin mit dem Rest\?/ });
    fireEvent.click(await screen.findByRole('radio', { name: 'Ohne Tag lassen' }));
    expect(screen.getByText('1 ist fest und bleibt auf seinem Tag.')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('pass-confirm'));
    await waitFor(() =>
      expect(screen.getByTestId('where')).toHaveTextContent(`/planner?day=${TODAY}`),
    );
    const rows = await assignmentRepo.active().toArray();
    expect(rows.find((r) => r.itemKey === `todos:${ids['Keller']}`)).toBeUndefined();
    expect(rows.find((r) => r.itemKey === `todos:${ids['Paket']}`)?.date).toBe('2026-11-06');
    expect(rows.find((r) => r.itemKey === `todos:${ids['Heute schon']}`)?.date).toBe(TODAY);
    // What he saw and left (the „fest“ one) is not offered again.
    expect(await getMeta(PASS_DISMISSED_KEY)).toEqual([`todos:${ids['Paket']}`]);
  });
});

describe('QA 7 P12: the day card of step 3', () => {
  it('names the room before the spread without landings, after it with them; an eaten buffer is said', () => {
    expect(afterText({ free: 45 }, undefined, false)).toBe('45 Min frei');
    expect(afterText({ free: 45 }, { free: 0, over: 0 }, false)).toBe('45 Min frei');
    expect(afterText({ free: 45 }, { free: 20, over: 0 }, true)).toBe('danach 20 Min frei');
    expect(afterText({ free: 0 }, { free: 0, over: 13 }, true)).toBe(
      'danach 13 Min mehr als planbar',
    );
  });
});

describe('QA 7 P19: step 2 without anything to lay on today', () => {
  it('the pass ends instead of showing only what lies on today', async () => {
    for (const name of ['Steuer sortieren', 'Keller', 'Fahrrad', 'Arzt anrufen', 'Paket'])
      await assignmentRepo.update(`todos:${ids[name]}#0`, { date: TODAY } as never);
    await db.table('_meta').put({ key: PASS_DRAFT_KEY, value: { step: 2, ticked: [] } });
    draw('/planner?pass=1');
    await waitFor(() =>
      expect(screen.getByTestId('where')).toHaveTextContent(`/planner?day=${TODAY}`),
    );
    expect(screen.queryByRole('heading', { name: /Was ist heute dran\?/ })).toBeNull();
  });
});

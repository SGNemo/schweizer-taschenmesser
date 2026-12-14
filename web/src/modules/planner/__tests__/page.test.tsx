// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Link, MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { findModel } from '@/core/ai/local/catalogue';
import { writeLocalPrefs } from '@/core/ai/local/prefs';
import { useLocalModel } from '@/core/ai/local/state';
import { db } from '@/core/db/db';
import { createCollectionRepo } from '@/core/db/repo';
import { setPlatform } from '@/core/platform';
import { createFakeLocalModel } from '@/core/platform/fakeLocalModel';
import { createWebPlatform } from '@/core/platform/web';
import { getManifest } from '@/core/modules/registry';
import { getMeta } from '@/core/db/metaKv';
import { FOCUS_SCOPE } from '@/core/settings/focus';
import { setSettings } from '@/core/settings/settings';
import { setNow } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { assignmentRepo, dayRepo, itemRepo } from '../repo';
import PlannerPage, { DAY_KEY, THEN_WIDE_KEY, WEEK_CHECK_KEY } from '../routes/PlannerPage';

const NOW = new Date(2026, 10, 9, 10, 0).getTime(); // Monday 2026-11-09
const todos = getManifest('todos')!;
const taskRepo = createCollectionRepo(todos, 'task');

const draw = () =>
  render(
    <MemoryRouter initialEntries={['/planner?week=2026-11-09']}>
      <PlannerPage />
    </MemoryRouter>,
  );

beforeEach(async () => {
  setNow(() => NOW);
  for (const t of [
    'planner_day',
    'planner_item',
    'planner_assignment',
    'todos_task',
    '_settings',
    '_meta',
    '_modules',
  ])
    await db.table(t).clear();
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
});
afterEach(() => setNow());

describe('planner page', () => {
  it('shows the week as a band of seven tiles, the picked day as a sheet with parts and a blocker, the waiting group', async () => {
    const a = await taskRepo.create({
      listId: 'inbox',
      title: 'Steuer',
      done: false,
      priority: 2,
      order: 0,
      estimateMin: 120,
    });
    const b = await taskRepo.create({
      listId: 'inbox',
      title: 'Keller',
      done: false,
      priority: 0,
      order: 0,
    });
    await dayRepo.upsert('2026-11-10', {
      date: '2026-11-10',
      blockers: [{ id: 'z', label: 'Zahnarzt', min: 60 }],
    });
    await assignmentRepo.upsert(`todos:${a.id}#0`, {
      itemKey: `todos:${a.id}`,
      k: 0,
      of: 2,
      date: '2026-11-09',
      minutes: 60,
      order: 0,
      reason: 'new',
    });
    await assignmentRepo.upsert(`todos:${a.id}#1`, {
      itemKey: `todos:${a.id}`,
      k: 1,
      of: 2,
      date: '2026-11-10',
      minutes: 60,
      order: 0,
      reason: 'new',
    });
    await itemRepo.upsert(`todos:${b.id}`, {
      source: { module: 'todos', id: b.id },
      excluded: true,
      order: 0,
    });
    draw();
    // (The head figure renders into the frame's hero slot, which only exists inside the shell: e2e covers it.)
    // Planner hub R1: one day at a time, as a sheet under the week band (seven tiles at every width). The page
    // opens on the first day that holds things – here today.
    const band = await screen.findByRole('group', { name: 'Woche' });
    const chips = within(band).getAllByRole('button');
    expect(chips).toHaveLength(7);
    await waitFor(() => expect(chips[0]).toHaveAttribute('aria-pressed', 'true'));
    expect(chips[0]).toHaveAttribute('aria-current', 'date');
    expect(chips[0]).toHaveAccessibleName(
      'Heute, Montag, 9. November: 2 h 12 frei von 3 h 12 · 1 Ding',
    );
    expect(chips[1]).toHaveAccessibleName(
      'Morgen, Dienstag, 10. November: 1 h 24 frei von 2 h 24 · 1 Ding',
    );
    const sheet = screen.getByTestId('day-2026-11-09');
    expect(sheet).toHaveTextContent('2 h 12 frei von 3 h 12');
    expect(
      within(sheet).getByRole('heading', { level: 2, name: 'Heute · Montag, 9. November' }),
    ).toBeInTheDocument();
    // Direction A: one card – the day's rows (no „Zuerst“ heading), „Noch ohne Tag“ inside it.
    expect(within(sheet).queryByRole('heading', { level: 3, name: 'Zuerst' })).toBeNull();
    expect(within(sheet).getByRole('list', { name: 'Zuerst' })).not.toHaveTextContent('ToDo');
    expect(within(sheet).getByRole('list', { name: 'Zuerst' })).toHaveTextContent('1 h');
    expect(screen.getByText('Teil 1 von 2')).toHaveClass('sr-only');
    // Another day is one click away: its blocker shows then.
    expect(screen.queryByText('Zahnarzt')).toBeNull();
    fireEvent.click(chips[1]!);
    expect(screen.getByTestId('day-2026-11-10')).toHaveTextContent('1 h 24 frei von 2 h 24');
    expect(screen.getByTestId('day-2026-11-10')).toHaveTextContent(
      'Morgen · Dienstag, 10. November',
    );
    expect(screen.getByText('Zahnarzt')).toBeInTheDocument();
    // The pick is said for screen readers; it lives in the URL (`&at=`, package 1a) – nothing is stored for it.
    expect(screen.getByTestId('planner-status')).toHaveTextContent(
      'Morgen, Dienstag, 10. November: 1 h 24 frei von 2 h 24 · 1 Ding',
    );
    expect(await getMeta(DAY_KEY)).toBeUndefined();
    fireEvent.click(chips[0]!);
    // „Nicht planen“ things sit in the waiting group with a way back.
    expect(screen.getByText('Noch ohne Tag')).toBeInTheDocument();
    expect(screen.getByText('Keller')).toBeInTheDocument();
    // The overview (package 1a): a row on today is a link into the day's room – no tick; „Warum hier?“ sits in the ⋯
    // menu, no reason text at rest.
    expect(screen.queryByRole('checkbox', { name: 'Erledigt: Steuer' })).toBeNull();
    expect(screen.getByRole('link', { name: /^Steuer.*\. Öffnet den Tag\.$/ })).toHaveAttribute(
      'href',
      `/planner?day=2026-11-09&item=todos%3A${a.id}`,
    );
    expect(screen.queryByText('neu, nach Priorität')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Warum hier?' })).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: 'Aktionen für Steuer' })[0]!);
    // Behind „Mehr …“ (QA 7 P14).
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Mehr …' }));
    fireEvent.click(await screen.findByRole('menuitemcheckbox', { name: 'Warum hier?' }));
    // „Warum hier?“ names the source first (QA 7 P24).
    await waitFor(() =>
      expect(screen.getByText('Aus ToDos · neu, nach Priorität')).toBeInTheDocument(),
    );
    // The waiting group starts folded with its calming sentence (Q4 a); its rows keep the reason
    // behind „Warum hier?“ too. Excluded things carry a state, not a verb.
    expect(screen.getByText('· Nichts davon muss heute sein.')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Noch ohne Tag/ }).getAttribute('aria-expanded'),
    ).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: /Noch ohne Tag/ }));
    expect(screen.queryByText('nicht im Plan')).toBeNull();
    fireEvent.click(screen.getAllByRole('button', { name: 'Aktionen für Keller' })[0]!);
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Mehr …' }));
    fireEvent.click(await screen.findByRole('menuitemcheckbox', { name: 'Warum hier?' }));
    await waitFor(() => expect(screen.getByText('Aus ToDos · nicht im Plan')).toBeInTheDocument());
  });

  it('the row ⋯ has „Dauer …“ and „Als Pause …“: each opens its choice, one tap acts', async () => {
    const a = await taskRepo.create({
      listId: 'inbox',
      title: 'Duschen',
      done: false,
      priority: 0,
      order: 0,
    });
    await assignmentRepo.upsert(`todos:${a.id}#0`, {
      itemKey: `todos:${a.id}`,
      k: 0,
      of: 1,
      date: '2026-11-09',
      minutes: 30,
      order: 0,
      reason: 'new',
    });
    draw();
    const open = async () => {
      fireEvent.click((await screen.findAllByRole('button', { name: 'Aktionen für Duschen' }))[0]!);
    };
    await open();
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Dauer …' }));
    const sheet = await screen.findByRole('dialog', { name: 'Dauer: Duschen' });
    expect(
      within(sheet)
        .getAllByRole('button', { pressed: false })
        .map((b) => b.textContent),
    ).toEqual(['5 Min', '15 Min', '30 Min', '1 h']);
    fireEvent.click(within(sheet).getByRole('button', { name: '15 Min' }));
    await waitFor(async () => expect((await taskRepo.get(a.id))!.estimateMin).toBe(15));
    await open();
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Mehr …' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Als Pause …' }));
    const pause = await screen.findByRole('dialog', { name: 'Duschen als Pause' });
    fireEvent.click(within(pause).getByRole('button', { name: '1 h' }));
    await waitFor(async () =>
      expect((await dayRepo.get('2026-11-09'))?.blockers.map((b) => [b.label, b.min])).toEqual([
        ['Duschen', 60],
      ]),
    );
    expect(await taskRepo.get(a.id)).toBeUndefined();
  });

  it('a day off says so in the head and the empty board offers the one field', async () => {
    await dayRepo.upsert('2026-11-09', { date: '2026-11-09', availableMin: 0, blockers: [] });
    draw();
    expect(await screen.findByTestId('day-2026-11-09')).toHaveTextContent('frei');
    expect(screen.getByTestId('day-2026-11-09')).not.toHaveTextContent('frei von');
    expect(screen.getByLabelText('Was steht an?')).toBeInTheDocument();
    // One empty state for the whole board, not seven „Nichts geplant“.
    expect(screen.getByTestId('planner-empty')).toHaveTextContent(
      'Noch nichts geplant. Eine Sache reicht.',
    );
    expect(screen.queryAllByText('Nichts geplant')).toHaveLength(0);
    expect(screen.queryByText('Wartet auf freie Zeit')).toBeNull();
  });

  it('the day sheet offers „2 h · 4 h · 6 h · ganzer Tag“: one tap sets the day, the pick shows as chosen (W09)', async () => {
    draw();
    const day = await screen.findByTestId('day-2026-11-09');
    // R2: the capacity opens „Warum?“, „Zeit ändern“ in it the day's settings.
    fireEvent.click(within(day).getByTestId('planner-why'));
    fireEvent.click(within(day).getByRole('button', { name: /^Zeit für .* ändern$/ }));
    const sheet = await screen.findByRole('dialog');
    const picks = within(
      within(sheet).getByRole('group', { name: 'Verfügbare Zeit schnell wählen' }),
    );
    expect(picks.getAllByRole('button').map((b) => b.textContent)).toEqual([
      '2 h',
      '4 h',
      '6 h',
      'ganzer Tag',
    ]);
    fireEvent.click(picks.getByRole('button', { name: '6 h' }));
    // The day's own row only, never the weekday setting.
    await waitFor(async () => expect((await dayRepo.get('2026-11-09'))?.availableMin).toBe(360));
    await waitFor(() =>
      expect(picks.getByRole('button', { name: '6 h' })).toHaveAttribute('aria-pressed', 'true'),
    );
    expect(await db.table('_settings').count()).toBe(0);
    fireEvent.click(picks.getByRole('button', { name: 'ganzer Tag' }));
    await waitFor(async () => expect((await dayRepo.get('2026-11-09'))?.availableMin).toBe(720));
  });

  it('„Donnerstag frei“ → preview first, nothing stored; „Übernehmen“ stores it; no model, no request', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    draw();
    const field = await screen.findByLabelText('Was steht an?');
    fireEvent.change(field, { target: { value: 'Donnerstag frei' } });
    fireEvent.submit(field.closest('form')!);
    const preview = await screen.findByTestId('plan-preview');
    expect(preview).toHaveTextContent('Do ist frei.');
    expect(await dayRepo.get('2026-11-12')).toBeUndefined();
    expect(await db.table('todos_task').count()).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'Übernehmen' }));
    await waitFor(async () => expect((await dayRepo.get('2026-11-12'))?.availableMin).toBe(0));
    await waitFor(() => expect(screen.queryByTestId('plan-preview')).toBeNull());
    expect(await db.table('todos_task').count()).toBe(0);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it('a sentence the rules cannot read: the local model (desktop, model loaded) reads it, the preview says so, nothing is stored before „Übernehmen“', async () => {
    const MODEL = findModel('qwen3.5-4b')!;
    const model = (answer: () => string) => {
      const fake = createFakeLocalModel({
        models: [{ file: MODEL.file, bytes: MODEL.bytes }],
        answer,
      });
      setPlatform({ ...createWebPlatform(), localModel: fake });
      return fake;
    };
    let fake = model(() =>
      JSON.stringify({ ops: [{ op: 'available', date: '2026-11-20', value: 0 }] }),
    );
    writeLocalPrefs({ file: MODEL.file, first: true, autoLoad: true, gpu: true });
    await useLocalModel.getState().refresh();
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    try {
      const steuer = await taskRepo.create({
        listId: 'inbox',
        title: 'Steuer',
        done: false,
        priority: 0,
        order: 0,
      });
      await assignmentRepo.upsert(`todos:${steuer.id}#0`, {
        itemKey: `todos:${steuer.id}`,
        k: 0,
        of: 1,
        date: '2026-11-09',
        minutes: 30,
        order: 0,
        reason: 'new',
      });
      draw();
      const field = await screen.findByLabelText('Was steht an?');
      await screen.findAllByText('Steuer');
      // (a) A planning verb the rules cannot read: the model's reading, as a preview with the note.
      fireEvent.change(field, { target: { value: 'schieb mal den übernächsten Freitag frei' } });
      fireEvent.submit(field.closest('form')!);
      const preview = await screen.findByTestId('plan-preview');
      expect(preview).toHaveTextContent('Vom lokalen Modell gelesen – bitte prüfen.');
      expect(preview).toHaveTextContent('Fr 20.11. ist frei.');
      expect(fake.requests).toHaveLength(1);
      expect(fake.requests[0]!.prompt).toContain('Satz: schieb mal den übernächsten Freitag frei');
      expect(await dayRepo.get('2026-11-20')).toBeUndefined();
      // „Verwerfen“: the sentence stays, the rules' own line stands (no ToDo promised), the field has focus.
      fireEvent.click(screen.getByRole('button', { name: 'Verwerfen' }));
      expect(screen.queryByTestId('plan-preview')).toBeNull();
      expect(await dayRepo.get('2026-11-20')).toBeUndefined();
      expect(screen.getByTestId('plan-say')).toHaveTextContent('Ich kann: Tag frei');
      expect(field).toHaveValue('schieb mal den übernächsten Freitag frei');
      expect(document.activeElement).toBe(field);
      // The same sentence again skips the model.
      fireEvent.submit(field.closest('form')!);
      await waitFor(() =>
        expect(screen.getByTestId('plan-say')).toHaveTextContent('Ich kann: Tag frei'),
      );
      expect(fake.requests).toHaveLength(1);
      expect(await db.table('todos_task').count()).toBe(1);

      // (b) A sentence the rules saw no instruction in, but the model did: discard → the next „Eintragen“ makes the ToDo.
      fake = model(() => JSON.stringify({ ops: [{ op: 'pin', key: 'k1', value: '2026-11-13' }] }));
      await useLocalModel.getState().refresh();
      fireEvent.change(field, { target: { value: 'Steuer lieber am Freitag' } });
      fireEvent.submit(field.closest('form')!);
      expect(await screen.findByTestId('plan-preview')).toHaveTextContent(
        'Steuer festgenagelt auf Fr',
      );
      fireEvent.click(screen.getByRole('button', { name: 'Verwerfen' }));
      expect(screen.getByTestId('plan-say')).toHaveTextContent(
        'Verworfen. Noch einmal „Eintragen“ legt ein ToDo an.',
      );
      fireEvent.submit(field.closest('form')!);
      await waitFor(async () => expect(await db.table('todos_task').count()).toBe(2));
      expect(fake.requests).toHaveLength(1);
      expect(screen.queryByTestId('plan-say')).toBeNull();

      // (c) A sentence the model reads as "no instruction" becomes a ToDo at once, no status line stays behind.
      fake = model(() => JSON.stringify({ ops: [] }));
      await useLocalModel.getState().refresh();
      fireEvent.change(field, { target: { value: 'Steuer Unterlagen sortieren' } });
      fireEvent.submit(field.closest('form')!);
      await waitFor(async () => expect(await db.table('todos_task').count()).toBe(3));
      expect(fake.requests).toHaveLength(1);
      await waitFor(() => expect(screen.queryByTestId('plan-say')).toBeNull());
      expect(screen.queryByTestId('plan-preview')).toBeNull();

      // (d) Escape while the model reads: the wait ends, the sentence stays, one line says what is next.
      fake = model(() => JSON.stringify({ ops: [{ op: 'pin', key: 'k1', value: '2026-11-13' }] }));
      // A generation that only ends when the signal aborts (a slow shell).
      fake.generate = (_req, opts) =>
        new Promise((_resolve, reject) => {
          opts?.signal?.addEventListener('abort', () => reject(new Error('cancelled')));
        });
      await useLocalModel.getState().refresh();
      fireEvent.change(field, { target: { value: 'Steuer erst nach dem Umzug' } });
      // A mouse user: the click lands on the button, which is disabled while the model reads.
      fireEvent.click(screen.getByRole('button', { name: 'Eintragen' }));
      await waitFor(() =>
        expect(screen.getByTestId('plan-say')).toHaveTextContent(
          'das lokale Modell liest den Satz',
        ),
      );
      expect(field).toHaveAttribute('readonly');
      expect(screen.getByRole('button', { name: 'Eintragen' })).toBeDisabled();
      fireEvent.keyDown(document.body, { key: 'Escape' });
      await waitFor(() =>
        expect(screen.getByTestId('plan-say')).toHaveTextContent(
          'Abgebrochen. Noch einmal „Eintragen“ legt ein ToDo an.',
        ),
      );
      expect(field).toHaveValue('Steuer erst nach dem Umzug');
      expect(field).not.toHaveAttribute('readonly');
      expect(document.activeElement).toBe(field);
      expect(screen.queryByTestId('plan-preview')).toBeNull();
      expect(await db.table('todos_task').count()).toBe(3);
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
      setPlatform(undefined);
      localStorage.clear();
    }
  });

  it('„Verwerfen“ stores nothing; a sentence it cannot read gets one calm line, not a ToDo', async () => {
    draw();
    const field = await screen.findByLabelText('Was steht an?');
    fireEvent.change(field, { target: { value: 'Freitag nur 2 Std' } });
    fireEvent.submit(field.closest('form')!);
    await screen.findByTestId('plan-preview');
    fireEvent.click(screen.getByRole('button', { name: 'Verwerfen' }));
    expect(screen.queryByTestId('plan-preview')).toBeNull();
    expect(await dayRepo.get('2026-11-13')).toBeUndefined();
    fireEvent.change(field, { target: { value: 'schieb das irgendwie' } });
    fireEvent.submit(field.closest('form')!);
    expect(await screen.findByTestId('plan-say')).toHaveTextContent(
      'Ich kann: Tag frei, Zeit je Tag, verschieben, festnageln, nicht planen.',
    );
    expect(await db.table('todos_task').count()).toBe(0);
  });

  it('two matching things → „Meinst du A oder B?“ with both as answers', async () => {
    for (const title of ['Keller aufräumen', 'Keller streichen'])
      await taskRepo.create({ listId: 'inbox', title, done: false, priority: 0, order: 0 });
    // Both wait (no run in this test): they are still things the sentence may name.
    await db.table('_meta').put({
      key: 'planner.lastRun',
      value: {
        today: '2026-11-09',
        hash: '',
        rowsSig: '',
        unplaced: [],
        overflowMin: 0,
        demandMin: 0,
        usableMin: 0,
        titles: {},
      },
    });
    const tasks = await db.table('todos_task').toArray();
    for (const [i, t] of tasks.entries())
      await assignmentRepo.upsert(`todos:${t.id}#0`, {
        itemKey: `todos:${t.id}`,
        k: 0,
        of: 1,
        date: '2026-11-09',
        minutes: 30,
        order: i,
        reason: 'new',
      });
    draw();
    const field = await screen.findByLabelText('Was steht an?');
    await screen.findAllByText('Keller aufräumen');
    fireEvent.change(field, { target: { value: 'schieb Keller auf Freitag' } });
    fireEvent.submit(field.closest('form')!);
    expect(
      await screen.findByText('Meinst du Keller aufräumen oder Keller streichen?'),
    ).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Welches ist gemeint?' })).toBeInTheDocument();
  });

  /** `n` ToDos planned on `date`, 10 min each, in order. */
  const plan = async (date: string, n: number) => {
    for (let i = 0; i < n; i++) {
      const task = await taskRepo.create({
        listId: 'inbox',
        title: `Ding ${i + 1}`,
        done: false,
        priority: 0,
        order: i,
        estimateMin: 10,
      });
      await assignmentRepo.upsert(`todos:${task.id}#0`, {
        itemKey: `todos:${task.id}`,
        k: 0,
        of: 1,
        date,
        minutes: 10,
        order: i,
        reason: 'new',
      });
    }
  };

  it('the overview opens on today when it is in view; today says where the things are', async () => {
    await plan('2026-11-11', 2);
    draw();
    // Monday is today and empty (hand-off 01a: `at` defaults to today): the sheet says where things are.
    const tiles = within(await screen.findByRole('group', { name: 'Woche' })).getAllByRole(
      'button',
    );
    await waitFor(() => expect(tiles[0]).toHaveAttribute('aria-pressed', 'true'));
    expect(await screen.findByTestId('planner-empty-day')).toHaveTextContent(
      'Heute sind keine ToDos geplant. Die nächsten liegen auf Mittwoch.',
    );
    expect(screen.queryByTestId('planner-empty')).toBeNull();
    fireEvent.click(tiles[2]!);
    const sheet = await screen.findByTestId('day-2026-11-11');
    expect(within(sheet).getByRole('heading', { level: 2 })).toHaveTextContent(
      'Mittwoch, 11. November',
    );
    fireEvent.click(tiles[1]!);
    expect(screen.getByTestId('planner-empty-day')).toHaveTextContent(
      'Für diesen Tag sind keine ToDos geplant.',
    );
  });

  it('„Zuerst“ holds three rows, „Danach“ five and „n weitere“; a fold never hides fewer than two', async () => {
    await plan('2026-11-09', 12);
    draw();
    const sheet = await screen.findByTestId('day-2026-11-09');
    await within(sheet).findByText('Ding 1');
    expect(
      within(within(sheet).getByRole('list', { name: 'Zuerst' })).getAllByRole('listitem'),
    ).toHaveLength(3);
    const then = within(sheet).getByRole('button', { name: /Danach · 9/ });
    expect(then).toHaveAttribute('aria-expanded', 'true');
    // The overview's rows are links into the room (package 1a): counted as links, never as ticks.
    const rows = () => within(sheet).queryAllByRole('link', { name: /Öffnet den Tag/ });
    expect(rows()).toHaveLength(8);
    expect(within(sheet).queryAllByRole('checkbox')).toHaveLength(0);
    const more = within(sheet).getByRole('button', { name: '4 weitere' });
    expect(more).not.toHaveAttribute('aria-expanded');
    fireEvent.click(more);
    expect(rows()).toHaveLength(12);
    expect(within(sheet).queryByRole('button', { name: /weitere/ })).toBeNull();
    // The fold of „Danach“ is kept on this device.
    fireEvent.click(then);
    await waitFor(() => expect(then).toHaveAttribute('aria-expanded', 'false'));
    expect(rows()).toHaveLength(3);
    expect(await getMeta(THEN_WIDE_KEY)).toBe(false);
    // The foot offers the rest of today (QA 7 P15: „Vorschlag ansehen“, no „Tage einteilen“); the head opens the room.
    expect(within(sheet).getByRole('button', { name: 'Vorschlag ansehen' })).toBeInTheDocument();
    expect(within(sheet).queryByRole('button', { name: 'Tage einteilen' })).toBeNull();
    expect(within(sheet).getByRole('button', { name: 'Tag öffnen' })).toBeInTheDocument();
  });

  it('nine rows show in full: three first, six after (hiding one would hide fewer than two)', async () => {
    await plan('2026-11-09', 9);
    draw();
    const sheet = await screen.findByTestId('day-2026-11-09');
    await within(sheet).findByText('Ding 9');
    expect(within(sheet).getAllByRole('link', { name: /Öffnet den Tag/ })).toHaveLength(9);
    expect(within(sheet).queryByRole('button', { name: /weitere/ })).toBeNull();
  });

  it('an example chip fills the field and focuses it; it never submits', async () => {
    draw();
    const field = await screen.findByLabelText('Was steht an?');
    expect(field).toHaveAttribute('placeholder', 'z. B. Steuer 2 Std bis Do');
    // The examples show once the board is read and the week is empty.
    const examples = await screen.findByRole('group', { name: 'Zum Beispiel' });
    expect(
      within(examples)
        .getAllByRole('button')
        .map((b) => b.textContent),
    ).toEqual(['Steuer 2 Std bis Do', 'Donnerstag frei', 'schieb Saugen auf Mi']);
    fireEvent.click(within(examples).getByRole('button', { name: 'Donnerstag frei' }));
    expect(field).toHaveValue('Donnerstag frei');
    expect(document.activeElement).toBe(field);
    expect(screen.queryByTestId('plan-preview')).toBeNull();
    expect(await dayRepo.get('2026-11-12')).toBeUndefined();
    expect(await db.table('todos_task').count()).toBe(0);
  });

  it('desktop: the field is first in the column, in the week and in a room (QA 7 P6)', async () => {
    await plan('2026-11-09', 3);
    for (const url of ['/planner?week=2026-11-09', '/planner?day=2026-11-09']) {
      const view = render(
        <MemoryRouter initialEntries={[url]}>
          <PlannerPage />
        </MemoryRouter>,
      );
      const field = await screen.findByRole('textbox', { name: 'Was steht an?' });
      const first = (await screen.findAllByText('Ding 1'))[0]!;
      expect(
        field.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING,
        url,
      ).toBeTruthy();
      expect(screen.getAllByRole('textbox', { name: 'Was steht an?' })).toHaveLength(1);
      view.unmount();
    }
  });

  it('an entry that was not stored says so and keeps the text', async () => {
    draw();
    const field = await screen.findByLabelText('Was steht an?');
    // The planner is switched off behind the open page: nothing is stored.
    await db.table('_modules').put({
      id: 'planner',
      enabled: false,
      dataPolicy: null,
      createdAt: 1,
      updatedAt: 2,
      deviceId: 't',
      deletedAt: null,
      _f: {},
    });
    fireEvent.change(field, { target: { value: 'Keller aufräumen' } });
    fireEvent.submit(field.closest('form')!);
    const error = await screen.findByRole('alert');
    expect(screen.getByTestId('planner-add-error')).toBe(error);
    expect(error).toHaveTextContent(
      'Das habe ich nicht gespeichert. Dein Text steht noch im Feld.',
    );
    expect(field).toHaveValue('Keller aufräumen');
    expect(field).toHaveAttribute('aria-invalid', 'true');
    expect(field).toHaveAttribute('aria-describedby', error.id);
    // Typing again takes the message away.
    fireEvent.change(field, { target: { value: 'Keller' } });
    expect(screen.queryByRole('alert')).toBeNull();
  });

  describe('phone', () => {
    // The window says „phone“ (`PHONE_QUERY`); everything else does not match.
    beforeEach(() => {
      vi.stubGlobal('matchMedia', (query: string) => ({
        matches: query === '(max-width: 899px)',
        media: query,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      }));
    });
    afterEach(() => vi.unstubAllGlobals());

    it('`?new=1` opens the capture sheet with the field in it – on arrival and on a page that is already there', async () => {
      const view = render(
        <MemoryRouter initialEntries={['/planner?new=1']}>
          <PlannerPage />
        </MemoryRouter>,
      );
      const sheet = await screen.findByRole('dialog', { name: 'Was steht an?' });
      expect(within(sheet).getByRole('textbox', { name: 'Was steht an?' })).toBeInTheDocument();
      // The examples stand in the sheet; it is the one field of the phone (QA 7 P6).
      expect(within(sheet).getByRole('group', { name: 'Zum Beispiel' })).toBeInTheDocument();
      expect(screen.getAllByRole('textbox', { name: 'Was steht an?' })).toHaveLength(1);
      view.unmount();

      render(
        <MemoryRouter initialEntries={['/planner?week=2026-11-09']}>
          <Link to="/planner?new=1">quick add</Link>
          <PlannerPage />
        </MemoryRouter>,
      );
      // Mounted without the parameter: no sheet, and no field in the page.
      await screen.findByRole('group', { name: 'Woche' });
      expect(screen.queryByRole('dialog', { name: 'Was steht an?' })).toBeNull();
      expect(screen.queryByRole('textbox', { name: 'Was steht an?' })).toBeNull();
      fireEvent.click(screen.getByRole('link', { name: 'quick add' }));
      expect(await screen.findByRole('dialog', { name: 'Was steht an?' })).toBeInTheDocument();
    });

    it('the sheet stays open: twelve lines one after another, each says where it lies; „Fertig“ closes', async () => {
      render(
        <MemoryRouter initialEntries={['/planner?new=1']}>
          <PlannerPage />
        </MemoryRouter>,
      );
      const sheet = await screen.findByRole('dialog', { name: 'Was steht an?' });
      const field = within(sheet).getByRole('textbox', { name: 'Was steht an?' });
      const lines = () => within(sheet).queryAllByRole('listitem');
      useUiStore.setState({ toasts: [] });
      for (let n = 1; n <= 12; n += 1) {
        fireEvent.change(field, { target: { value: `Zeile ${n}` } });
        fireEvent.submit(field.closest('form')!);
        await waitFor(() => expect(lines()).toHaveLength(n), { timeout: 5000 });
        expect(field).toHaveValue('');
      }
      expect(sheet).toHaveAttribute('open');
      expect(await db.table('todos_task').count()).toBe(12);
      // Newest first, each with where it lies; the examples made room.
      expect(lines()[0]).toHaveTextContent('Zeile 12');
      expect(lines()[11]).toHaveTextContent(/Zeile 1.*Liegt auf /);
      expect(within(sheet).queryByRole('group', { name: 'Zum Beispiel' })).toBeNull();
      // The line is said in the sheet only: a toast would lie behind it.
      expect(useUiStore.getState().toasts).toEqual([]);
      // „Rückgängig“ only as far as the journal reaches (ten actions).
      expect(within(sheet).getAllByRole('button', { name: /^Rückgängig: / })).toHaveLength(10);
      fireEvent.click(within(sheet).getByRole('button', { name: 'Rückgängig: Zeile 11' }));
      await waitFor(() => expect(lines()[1]).toHaveTextContent('Rückgängig gemacht'));
      const live = (await db.table('todos_task').toArray()).filter((r) => r.deletedAt === null);
      expect(live.map((r) => r.title)).not.toContain('Zeile 11');
      expect(live).toHaveLength(11);
      expect(
        within(sheet).queryByRole('button', { name: 'Rückgängig: Zeile 11' }),
      ).not.toBeInTheDocument();
      fireEvent.click(within(sheet).getByRole('button', { name: 'Fertig' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
      expect(screen.queryByRole('textbox', { name: 'Was steht an?' })).toBeNull();
    }, 30_000);

    it('the page’s ⋯ stands beside the day title; the foot has no second „Tage einteilen“', async () => {
      await plan('2026-11-09', 5);
      draw();
      const sheet = await screen.findByTestId('day-2026-11-09');
      await within(sheet).findByText('Ding 1');
      expect(within(sheet).getByRole('button', { name: 'Weitere Optionen' })).toBeInTheDocument();
      expect(within(sheet).getByRole('button', { name: 'Vorschlag ansehen' })).toBeInTheDocument();
      expect(within(sheet).queryByRole('button', { name: 'Tage einteilen' })).toBeNull();
      // „Danach“ is folded on the phone until the user opens it.
      const then = within(sheet).getByRole('button', { name: /Danach · 2 Dinge/ });
      expect(then).toHaveAttribute('aria-expanded', 'false');
      expect(within(sheet).getAllByRole('link', { name: /Öffnet den Tag/ })).toHaveLength(3);
    });
  });

  it('Monday: „Zeiten dieser Woche“ is a quiet line only with the switch on; × hides it for the week', async () => {
    draw();
    await screen.findByLabelText('Was steht an?');
    expect(screen.queryByTestId('week-check-link')).toBeNull();
    await setSettings(FOCUS_SCOPE, { weekCheck: true });
    const line = await screen.findByTestId('week-check-link');
    expect(line).toHaveTextContent('Zeiten dieser Woche · 2 Schritte');
    // Nothing opened by itself.
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Für diese Woche ausblenden' }));
    await waitFor(() => expect(screen.queryByTestId('week-check-link')).toBeNull());
    expect(await getMeta(WEEK_CHECK_KEY)).toBe('2026-11-09');
  });

  it('every field on the page has a name, on the empty board and with things (M-5)', async () => {
    const named = () => {
      const fields = [...document.querySelectorAll('input, select, textarea')];
      expect(fields.length).toBeGreaterThan(0);
      for (const field of fields) expect(field).toHaveAccessibleName();
    };
    const { unmount } = draw();
    await screen.findByTestId('planner-empty');
    named();
    unmount();
    await plan('2026-11-09', 2);
    draw();
    await within(await screen.findByTestId('day-2026-11-09')).findByText('Ding 1');
    named();
  });
});

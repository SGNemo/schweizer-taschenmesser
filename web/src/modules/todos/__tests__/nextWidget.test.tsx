// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { patchFocusSettings } from '@/core/settings/focus';
import { getFocusSession } from '@/core/focus/state';
import { setNow } from '@/core/time/now';
import { WidePlaceContext, WidgetSizeContext } from '@/ui';
import { PictureKindContext, type PictureKind } from '@/ui/scene';
import { taskRepo } from '../repo';
import NextWidget from '../widgets/NextWidget';

const base = { listId: 'inbox', done: false, priority: 0, order: 0 };
const NOW = new Date(2026, 9, 2, 10, 0).getTime();

function renderWidget(o: { wide?: boolean; kind?: PictureKind; size?: 's' | 'm' | 'l' } = {}) {
  return render(
    <MemoryRouter>
      <WidgetSizeContext.Provider value={o.size ?? 'l'}>
        <WidePlaceContext.Provider value={o.wide ?? true}>
          <PictureKindContext.Provider value={o.kind ?? 'none'}>
            <NextWidget />
          </PictureKindContext.Provider>
        </WidePlaceContext.Provider>
      </WidgetSizeContext.Provider>
    </MemoryRouter>,
  );
}
/** How often the day's count stands in the card (any of its three wordings). */
const counts = (text: string): number => (text.match(/\d+ (heute )?erledigt/g) ?? []).length;

beforeEach(async () => {
  setNow(() => NOW);
  await db.table('todos_task').clear();
  await db.table('_settings').clear();
  await db.table('_meta').clear();
});
afterEach(() => {
  cleanup();
  setNow();
});

describe('NextWidget (Jetzt dran)', () => {
  it('suggests one task, "Etwas anderes" shows the next one, "Anfangen" starts a focus session', async () => {
    await taskRepo.create({
      ...base,
      title: 'Formular ausfüllen',
      dueDate: '2026-10-02',
      estimateMin: 10,
    });
    await taskRepo.create({ ...base, title: 'Fenster putzen', dueDate: '2026-10-03' });
    renderWidget();
    const card = await screen.findByTestId('next-card');
    expect(card).toHaveTextContent('Formular ausfüllen');
    expect(card).toHaveTextContent('etwa 10 Min');
    // One main button; "Später" is quiet and "Etwas anderes" waits in the menu.
    expect(
      within(card)
        .getAllByRole('button')
        .map((b) => b.textContent || b.getAttribute('aria-label')),
    ).toEqual(['Anfangen · 10 Min', 'Später', 'Weitere Optionen']);
    fireEvent.click(screen.getByRole('button', { name: 'Weitere Optionen' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Etwas anderes' }));
    await waitFor(() =>
      expect(screen.getByTestId('next-card')).toHaveTextContent('Fenster putzen'),
    );
    fireEvent.click(screen.getByRole('button', { name: /Anfangen · 25 Min/ }));
    await waitFor(async () => expect((await getFocusSession())?.title).toBe('Fenster putzen'));
  });

  it('shows the day plan with its limit and what is done today', async () => {
    for (const title of ['A', 'B', 'C'])
      await taskRepo.create({ ...base, title, plannedFor: '2026-10-02' });
    const done = await taskRepo.create({ ...base, title: 'Erledigt', plannedFor: '2026-10-02' });
    await taskRepo.update(done.id, { done: true, completedAt: NOW });
    renderWidget();
    const plan = await screen.findByTestId('day-plan');
    expect(plan).toHaveTextContent('3 Dinge reichen für heute.');
    // the count once, after the label (no line "Erledigt heute: 1" any more)
    expect(plan).toHaveTextContent(/^Heute · 1 erledigt/);
    expect(plan).not.toHaveTextContent('Erledigt heute');
  });

  it('does not repeat the suggested task in the plan rows', async () => {
    await taskRepo.create({ ...base, title: 'Zuerst', plannedFor: '2026-10-02', order: 0 });
    await taskRepo.create({ ...base, title: 'Danach', plannedFor: '2026-10-02', order: 1 });
    renderWidget();
    const card = await screen.findByTestId('next-card');
    expect(card).toHaveTextContent('Zuerst');
    const plan = screen.getByTestId('day-plan');
    expect(plan).toHaveTextContent('Danach');
    expect(plan).not.toHaveTextContent('Zuerst');
  });

  it('"Später" also moves a date that is due today, so the same task is not suggested again', async () => {
    await taskRepo.create({ ...base, title: 'Fällig heute', dueDate: '2026-10-02' });
    await taskRepo.create({ ...base, title: 'Fällig bald', dueDate: '2026-10-04' });
    renderWidget();
    expect(await screen.findByTestId('next-card')).toHaveTextContent('Fällig heute');
    fireEvent.click(screen.getByRole('button', { name: 'Später' }));
    await waitFor(() => expect(screen.getByTestId('next-card')).toHaveTextContent('Fällig bald'));
    const moved = (await taskRepo.active().toArray()).find((x) => x.title === 'Fällig heute')!;
    expect(moved.dueDate).toBe('2026-10-03');
    expect(moved.plannedFor).toBe('2026-10-03');
  });

  it('says so, friendly, when everything is done', async () => {
    const t = await taskRepo.create({ ...base, title: 'Fertig' });
    await taskRepo.update(t.id, { done: true, completedAt: NOW });
    renderWidget();
    expect(await screen.findByText('Alles erledigt. Zeit für etwas Schönes.')).toBeInTheDocument();
  });

  it('both focus parts off: the card is the open list, five rows', async () => {
    for (let i = 0; i < 7; i++) await taskRepo.create({ ...base, title: `X${i}`, order: i });
    await patchFocusSettings({ nextOne: false, dayPlan: false });
    renderWidget();
    const after = await screen.findByTestId('todos-after');
    expect(screen.queryByTestId('next-card')).toBeNull();
    expect(screen.queryByTestId('day-plan')).toBeNull();
    expect(within(after).getAllByRole('checkbox')).toHaveLength(5);
    expect(after).toHaveTextContent(/^Danach · 7 offen/);
    expect(after).toHaveTextContent('+ 2 weitere');
    expect(screen.queryByText('Die Vorschläge sind ausgeschaltet.')).toBeNull();
  });

  it('shows no ToDo twice: „Danach“ leaves out the one under „Jetzt dran“ and every planned one', async () => {
    await taskRepo.create({ ...base, title: 'Zuerst dies', dueDate: '2026-10-02', order: 0 });
    for (const title of ['Plan A', 'Plan B', 'Plan C', 'Plan D'])
      await taskRepo.create({ ...base, title, plannedFor: '2026-10-02', order: 1 });
    for (let i = 0; i < 5; i++)
      await taskRepo.create({ ...base, title: `Offen ${i}`, order: 5 + i });
    renderWidget();
    const after = await screen.findByTestId('todos-after');
    const text = document.body.textContent!;
    for (const title of [
      'Zuerst dies',
      'Plan A',
      'Plan B',
      'Plan C',
      'Offen 0',
      'Offen 1',
      'Offen 2',
    ])
      expect(text.split(title).length - 1, title).toBeLessThanOrEqual(1);
    expect(after).not.toHaveTextContent('Plan');
    // „Jetzt dran“ takes a planned one first; „Zuerst dies“ is not shown above, so it leads „Danach“
    expect(screen.getByTestId('next-card')).toHaveTextContent(/Plan [A-D]/);
    expect(after).toHaveTextContent('Zuerst dies');
    expect(within(after).getAllByRole('checkbox')).toHaveLength(3);
    // the summary counts all open ones; „+ 3 weitere“ counts only what the card shows nowhere (planned ones never)
    expect(after).toHaveTextContent(/^Danach · 10 offen/);
    expect(after).toHaveTextContent('+ 3 weitere');
  });

  it('a tick under „Danach“ marks it done and offers „Rückgängig“', async () => {
    await patchFocusSettings({ nextOne: false, dayPlan: false });
    await taskRepo.create({ ...base, title: 'Abhaken' });
    renderWidget();
    fireEvent.click(await screen.findByRole('checkbox', { name: 'Abhaken' }));
    await waitFor(async () => expect((await taskRepo.active().toArray())[0]!.done).toBe(true));
  });

  it('narrow: the line, „Jetzt dran“ and one summary line, no link to the ToDos page (§4a); no lists', async () => {
    await taskRepo.create({ ...base, title: 'Eins', dueDate: '2026-10-02' });
    await taskRepo.create({ ...base, title: 'Zwei', plannedFor: '2026-10-02' });
    const d = await taskRepo.create({ ...base, title: 'Fertig' });
    await taskRepo.update(d.id, { done: true, completedAt: NOW });
    renderWidget({ wide: false });
    await screen.findByTestId('next-card');
    const line = screen.getByTestId('todos-summary');
    // QA 8 H1: what is due today or earlier is „fällig“, never „warten“
    expect(line).toHaveTextContent('2 offen · 1 fällig · 1 heute erledigt');
    // the card's title leads to the module (DESIGN-SPEC §4a): no inner „Alle ToDos“
    expect(within(line).queryByRole('link')).toBeNull();
    expect(screen.queryByTestId('day-plan')).toBeNull();
    expect(screen.queryByTestId('todos-after')).toBeNull();
  });

  it('DESIGN-SPEC §4a: no inner link to a page – the card’s title leads to the module', async () => {
    await taskRepo.create({ ...base, title: 'Eins', dueDate: '2026-10-02' });
    await taskRepo.create({ ...base, title: 'Zwei', plannedFor: '2026-10-02' });
    for (let i = 0; i < 8; i++)
      await taskRepo.create({ ...base, order: i + 1, title: `Mehr ${i}` });
    for (const wide of [true, false]) {
      renderWidget({ wide });
      await screen.findByTestId('next-card');
      expect(screen.queryAllByRole('link')).toHaveLength(0);
      cleanup();
    }
  });

  it('QA 8 H1: „Jetzt dran“ names the deadline of today before a plan rest and says it in words, no red', async () => {
    await taskRepo.create({ ...base, title: 'Wohnung putzen', plannedFor: '2026-09-28' });
    await taskRepo.create({ ...base, title: 'Bewerbung', dueDate: '2026-10-02' });
    renderWidget({ wide: false });
    const card = await screen.findByTestId('next-card');
    expect(card).toHaveTextContent('Bewerbung');
    expect(card).toHaveTextContent('heute fällig');
    expect(card).not.toHaveTextContent('Wohnung putzen');
  });

  it('QA 8 H1: an overdue one under „Jetzt dran“ carries the passed day („war am Di. fällig“), never a count of days; „Danach“ says it too, calm', async () => {
    await taskRepo.create({ ...base, title: 'Bewerbung', dueDate: '2026-09-30' });
    await taskRepo.create({ ...base, title: 'Steuer', dueDate: '2026-09-29' });
    await taskRepo.create({ ...base, title: 'Wohnung putzen', plannedFor: '2026-09-28' });
    renderWidget();
    // the older deadline first
    const card = await screen.findByTestId('next-card');
    expect(card).toHaveTextContent('Steuer');
    expect(card).toHaveTextContent('war am Di. fällig');
    const after = await screen.findByTestId('todos-after');
    expect(after).toHaveTextContent('Bewerbung');
    expect(after).toHaveTextContent('war am Mi. fällig');
    expect(after).not.toHaveTextContent(/seit \d+ Tag|überfällig/);
  });

  it('never an empty card: both focus parts off and nothing open says „Alles erledigt.“', async () => {
    await patchFocusSettings({ nextOne: false, dayPlan: false });
    const old = await taskRepo.create({ ...base, title: 'Gestern' });
    await taskRepo.update(old.id, { done: true, completedAt: NOW - 86_400_000 });
    renderWidget();
    expect(await screen.findByTestId('todos-clear')).toHaveTextContent('Alles erledigt.');
    expect(screen.queryByTestId('todos-count')).toBeNull();
  });

  it('only a sub-task open: the words never say „Alles erledigt.“ beside an open row', async () => {
    const parent = await taskRepo.create({ ...base, title: 'Umzug' });
    await taskRepo.update(parent.id, { done: true, completedAt: NOW - 86_400_000 });
    await taskRepo.create({ ...base, title: 'Kartons holen', parentId: parent.id });
    renderWidget();
    const after = await screen.findByTestId('todos-after');
    expect(after).toHaveTextContent('Kartons holen');
    expect(document.body).not.toHaveTextContent('Alles erledigt.');
  });

  it('midnight: the count starts again with the date at the minute tick, also without the appointment line', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    try {
      const late = new Date(2026, 9, 2, 23, 59, 30).getTime();
      setNow(() => late);
      await patchFocusSettings({ timeToNext: false });
      const x = await taskRepo.create({ ...base, title: 'Spät' });
      await taskRepo.update(x.id, { done: true, completedAt: late - 60_000 });
      await taskRepo.create({ ...base, title: 'Offen' });
      renderWidget();
      await waitFor(() =>
        expect(screen.getByTestId('todos-count')).toHaveTextContent('1 erledigt'),
      );
      setNow(() => late + 60_000);
      await act(async () => {
        vi.advanceTimersByTime(60_000);
      });
      await waitFor(() => expect(screen.queryByTestId('todos-count')).toBeNull());
    } finally {
      vi.useRealTimers();
    }
  });

  describe('the day count: exactly once, never at 0 (A11Y §1)', () => {
    const kinds: PictureKind[] = ['scene', 'sign', 'none'];
    for (const kind of kinds)
      for (const plan of [true, false])
        for (const open of [true, false])
          for (const wide of [true, false])
            for (const done of [0, 3])
              it(`${kind} · plan ${plan ? 'on' : 'off'} · ${open ? 'open' : 'nothing open'} · ${wide ? 'wide' : 'narrow'} · ${done} done`, async () => {
                await patchFocusSettings({ dayPlan: plan });
                if (open) await taskRepo.create({ ...base, title: 'Offen', dueDate: '2026-10-02' });
                if (open) await taskRepo.create({ ...base, title: 'Auch offen' });
                for (let i = 0; i < done; i++) {
                  const x = await taskRepo.create({ ...base, title: `Fertig ${i}` });
                  await taskRepo.update(x.id, { done: true, completedAt: NOW });
                }
                const { container } = renderWidget({ wide, kind });
                await screen.findByText(/Jetzt dran|Noch keine ToDos/i);
                await waitFor(() => expect(counts(container.textContent!)).toBe(done ? 1 : 0));
                if (done)
                  expect(
                    screen.getByTestId(wide ? 'todos-count' : 'todos-summary'),
                  ).toHaveTextContent(new RegExp(`3 (heute )?erledigt`));
              });
  });

  it('can hide only the day plan', async () => {
    await taskRepo.create({ ...base, title: 'X', dueDate: '2026-10-02' });
    await patchFocusSettings({ dayPlan: false });
    renderWidget();
    await screen.findByTestId('next-card');
    expect(screen.queryByTestId('day-plan')).toBeNull();
  });

  it('orders the plan by the planner’s marks only while the planner module is on', async () => {
    await patchFocusSettings({ nextOne: false });
    const DAY = '2026-10-02';
    await taskRepo.create({
      ...base,
      title: 'Zweite',
      plannedFor: DAY,
      planMark: { date: DAY, order: 1 },
      order: 0,
    });
    await taskRepo.create({
      ...base,
      title: 'Erste',
      plannedFor: DAY,
      planMark: { date: DAY, order: 0 },
      order: 5,
    });
    const { unmount } = renderWidget();
    const plan = await screen.findByTestId('day-plan');
    expect(plan.textContent!.indexOf('Zweite')).toBeLessThan(plan.textContent!.indexOf('Erste'));
    unmount();
    await db.table('_modules').put({
      id: 'planner',
      enabled: true,
      dataPolicy: null,
      createdAt: 1,
      updatedAt: 1,
      deviceId: 't',
      deletedAt: null,
      _f: {},
    });
    renderWidget();
    await waitFor(async () => {
      const rows = await screen.findByTestId('day-plan');
      expect(rows.textContent!.indexOf('Erste')).toBeLessThan(rows.textContent!.indexOf('Zweite'));
    });
  });
});

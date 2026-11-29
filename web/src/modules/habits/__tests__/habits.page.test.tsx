// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { setNow } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { actedRecently, resetActs } from '@/ui/scene/act';
import { entryId, entryRepo, goalRepo, setEntry } from '../repo';
import HabitsPage from '../routes/HabitsPage';

const DAY = '2026-11-03'; // Tuesday
const draw = (url = '/habits') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <HabitsPage />
    </MemoryRouter>,
  );
const water = () =>
  goalRepo.create({
    name: 'Wasser trinken',
    kind: 'count',
    target: 8,
    unit: 'Gläser',
    period: 'day',
    weeklyTimes: 3,
    order: 0,
  });

beforeEach(async () => {
  setNow(() => new Date(2026, 10, 3, 10, 0).getTime());
  await db.table('habits_goal').clear();
  await db.table('habits_entry').clear();
  await db.table('_settings').clear();
});
afterEach(() => {
  cleanup();
  setNow();
});

describe('Habits page', () => {
  it('starts with an empty state and an add button', async () => {
    draw();
    expect(await screen.findByText('Noch keine Gewohnheiten.')).toBeVisible();
  });

  it('puts the one filled step into the empty state; the head button steps back (U26)', async () => {
    draw();
    const empty = await screen.findByTestId('habits-empty');
    const first = within(empty).getByRole('button', { name: 'Erste Gewohnheit eintragen' });
    expect(first.className).toMatch(/primary/);
    expect(screen.getByRole('button', { name: 'Gewohnheit eintragen' }).className).not.toMatch(
      /primary/,
    );
    await userEvent.click(first);
    expect(await screen.findByRole('dialog')).toBeVisible();
  });

  it('keeps one filled button: the head; the card actions are secondary (U09)', async () => {
    await water();
    await goalRepo.create({
      name: 'Lesen',
      kind: 'yesno',
      target: 1,
      period: 'day',
      weeklyTimes: 3,
      order: 1,
    });
    draw();
    await waitFor(() => expect(screen.getAllByTestId('habit-card')).toHaveLength(2));
    const primaries = screen
      .getAllByRole('button')
      .filter((b) => /(^|\s)\S*primary\S*/.test(b.className));
    expect(primaries.map((b) => b.textContent)).toEqual(['Gewohnheit eintragen']);
  });

  it('a tap on +1 counts one glass; the menu takes it back and sets a rest day', async () => {
    const g = await water();
    draw();
    const card = await screen.findByTestId('habit-card');
    expect(within(card).getByText('0 von 8 Gläser')).toBeVisible();
    await userEvent.click(within(card).getByRole('button', { name: '+1 Wasser trinken' }));
    await waitFor(async () => expect((await entryRepo.get(entryId(g.id, DAY)))?.count).toBe(1));
    await userEvent.click(within(card).getByRole('button', { name: 'Wasser trinken' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Pausentag' }));
    await waitFor(async () => {
      const e = await entryRepo.get(entryId(g.id, DAY));
      expect(e?.skipped).toBe(true);
      expect(e?.count).toBe(0);
    });
    expect(await screen.findByText('Pausentag: heute zählt nicht.')).toBeVisible();
  });

  it('a yes/no goal toggles done and back', async () => {
    const g = await goalRepo.create({
      name: 'Dehnen',
      kind: 'yesno',
      target: 1,
      period: 'day',
      weeklyTimes: 3,
      order: 0,
    });
    draw();
    resetActs();
    await userEvent.click(await screen.findByRole('button', { name: 'Dehnen: Erledigt' }));
    // the tick is the user's own act: the garden may open the bloom (living scenes, package 4)
    expect(actedRecently(['habits'])).toBe(true);
    await waitFor(async () => expect((await entryRepo.get(entryId(g.id, DAY)))?.count).toBe(1));
    resetActs();
    await userEvent.click(await screen.findByRole('button', { name: 'Dehnen: Zurücknehmen' }));
    // taking it back celebrates nothing
    expect(actedRecently(['habits'])).toBe(false);
    await waitFor(async () => expect((await entryRepo.get(entryId(g.id, DAY)))?.count).toBe(0));
  });

  it('creates the water goal from the template, with a reminder window', async () => {
    draw('/habits?new=1');
    await userEvent.click(await screen.findByRole('button', { name: 'Wasser trinken' }));
    await userEvent.click(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: /^(Speichern|.+ eintragen)$/,
      }),
    );
    await waitFor(async () => {
      const [goal] = await goalRepo.active().toArray();
      expect(goal).toMatchObject({
        name: 'Wasser trinken',
        kind: 'count',
        target: 8,
        unit: 'Gläser',
        reminder: { kind: 'window', from: '09:00', to: '19:00', everyMin: 120 },
      });
    });
  });

  it('„Andere Dauer …“ outside 5–240 or empty says its range at the field and stores nothing', async () => {
    draw('/habits?new=1');
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(within(dialog).getByLabelText('Name'), 'Spazieren');
    await userEvent.click(
      within(dialog).getByRole('button', { name: /weitere Felder|Mehr Felder/i }),
    );
    await userEvent.selectOptions(
      within(dialog).getByLabelText('Zeit im Plan freihalten'),
      'other',
    );
    const minutes = within(dialog).getByLabelText('Minuten (5–240)');
    const save = within(dialog).getByRole('button', { name: /^(Speichern|.+ eintragen)$/ });
    // (The browser's own min/max check stops „300“ first; a submit that skips it gets the same line.)
    for (const value of ['300', '']) {
      await userEvent.clear(minutes);
      if (value) await userEvent.type(minutes, value);
      fireEvent.submit(dialog.querySelector('form')!);
      expect(await within(dialog).findByRole('alert')).toHaveTextContent(
        'Bitte eine Dauer von 5 bis 240 Minuten eintragen.',
      );
      expect(minutes).toHaveAccessibleDescription(/5 bis 240 Minuten/);
    }
    expect(await goalRepo.active().count()).toBe(0);
    // A length inside the range saves.
    await userEvent.type(minutes, '45');
    expect(within(dialog).queryByRole('alert')).toBeNull();
    await userEvent.click(save);
    await waitFor(async () =>
      expect((await goalRepo.active().toArray())[0]).toMatchObject({ minutes: 45 }),
    );
  });

  it('shows the last 30 days without counting rest days against the goal', async () => {
    const g = await water();
    await setEntry(g.id, '2026-11-02', { count: 8 });
    await setEntry(g.id, '2026-11-01', { count: 0, skipped: true });
    await setEntry(g.id, '2026-10-31', { count: 3 });
    draw('/habits?view=history');
    // 30 days (4 Oct – 3 Nov), minus the one rest day and today (still open): 28 count, one is done.
    await waitFor(() =>
      expect(screen.getByTestId('habit-rate')).toHaveTextContent('1 von 28 geplanten Tagen'),
    );
  });

  it('archives a goal and brings it back from the archive', async () => {
    await water();
    draw();
    const card = await screen.findByTestId('habit-card');
    await userEvent.click(within(card).getByRole('button', { name: 'Wasser trinken' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Archivieren' }));
    await waitFor(async () => expect((await goalRepo.active().toArray())[0]?.archived).toBe(true));
    cleanup();
    draw('/habits?view=archive');
    await userEvent.click(await screen.findByRole('button', { name: 'Wiederherstellen' }));
    await waitFor(async () =>
      expect((await goalRepo.active().toArray())[0]?.archived).toBeUndefined(),
    );
  });
});

/** Living scenes, package 4: the garden on the tab "Heute" (a strip above the list on a narrow page). */
describe('Habits page: the garden', () => {
  class RO {
    constructor(private cb: () => void) {}
    observe() {
      this.cb();
    }
    disconnect() {}
  }
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', RO);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 380,
      height: 120,
      top: 0,
      left: 0,
      right: 380,
      bottom: 120,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    useUiStore.getState().setPictures('playful');
    useUiStore.getState().setPictureShown('habits', true);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('shows on "Heute" before the list, not on "Verlauf", and not under "Aufgeräumt"', async () => {
    await water();
    const page = draw();
    const pic = await screen.findByTestId('card-picture');
    await waitFor(() => expect(pic.querySelectorAll('[data-part="stem"]')).toHaveLength(1));
    expect(
      pic.compareDocumentPosition(screen.getByTestId('habit-card')) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    page.unmount();
    draw('/habits?view=history');
    expect(await screen.findByText('Wasser trinken')).toBeInTheDocument();
    expect(screen.queryByTestId('card-picture')).toBeNull();
    cleanup();
    useUiStore.getState().setPictures('tidy');
    draw();
    expect(await screen.findByTestId('habit-card')).toBeVisible();
    expect(screen.queryByTestId('card-picture')).toBeNull();
  });

  it('a free day shows the quiet garden (a new goal is a sprout)', async () => {
    await goalRepo.create({
      name: 'Dehnen',
      kind: 'yesno',
      target: 1,
      period: 'day',
      weeklyTimes: 3,
      weekdays: [1],
      order: 0,
    });
    draw();
    expect(await screen.findByText('Heute ist nichts geplant.')).toBeVisible();
    const pic = await screen.findByTestId('card-picture');
    await waitFor(() => expect(pic.querySelector('[data-part="stem"]')).not.toBeNull());
  });
});

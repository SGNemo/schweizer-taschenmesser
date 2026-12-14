// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { setSettings, settingsRepo } from '@/core/settings/settings';
import { setNow } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { mealRepo, sessionRepo } from '../repo';
import FitnessPage from '../routes/FitnessPage';

/** The settings read answers later than the data: the order a busy device can produce. */
function slowSettings(ms = 60) {
  const get = settingsRepo.get.bind(settingsRepo);
  vi.spyOn(settingsRepo, 'get').mockImplementation(async (id) => {
    const row = await get(id);
    await new Promise((r) => setTimeout(r, ms));
    return row;
  });
}

/** Renders the page and collects every text the document showed on the way. */
function watch(url: string) {
  const seen: string[] = [];
  const observer = new MutationObserver(() => seen.push(document.body.textContent ?? ''));
  observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  render(
    <MemoryRouter initialEntries={[url]}>
      <FitnessPage />
    </MemoryRouter>,
  );
  return {
    shown: (text: string) => {
      observer.disconnect();
      return seen.filter((s) => s.includes(text)).length > 0;
    },
  };
}

describe('fitness page while the settings are still loading', () => {
  beforeEach(async () => {
    setNow(() => new Date(2026, 10, 8, 12, 0).getTime());
    await db.table('fitness_session').clear();
    await db.table('fitness_meal').clear();
    await db.table('_settings').clear();
    await sessionRepo.create({ date: '2026-11-06', exercises: [{ name: 'Kniebeuge' }] });
    await mealRepo.create({ date: '2026-11-08', text: 'Brot', kcal: 400 });
  });
  afterEach(() => {
    setNow();
    vi.restoreAllMocks();
  });

  it('never shows the food tab or view when calorie tracking is off', async () => {
    await setSettings('module.fitness', { nutrition: false });
    slowSettings();
    const page = watch('/fitness?view=food');
    expect(
      await screen.findByRole('button', { name: 'Training', current: 'page' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Essen' })).toBeNull();
    expect(page.shown('Essen')).toBe(false);
    expect(page.shown('Brot')).toBe(false);
  });

  it('opens the food view directly when calorie tracking is on', async () => {
    slowSettings();
    const page = watch('/fitness?view=food');
    expect(
      await screen.findByRole('button', { name: 'Essen', current: 'page' }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Brot')).toBeInTheDocument();
    expect(page.shown('Kniebeuge')).toBe(false);
  });
});

describe('fitness page stage (F2)', () => {
  beforeEach(async () => {
    setNow(() => new Date(2026, 10, 8, 12, 0).getTime());
    await db.table('fitness_session').clear();
    await db.table('fitness_meal').clear();
    await db.table('_settings').clear();
    await sessionRepo.create({ date: '2026-11-06', exercises: [{ name: 'Kniebeuge' }] });
    await sessionRepo.create({ date: '2026-11-04', exercises: [{ name: 'Bankdrücken' }] });
    await sessionRepo.create({
      date: '2026-11-08',
      time: '18:00',
      planned: true,
      title: 'Rudern',
      exercises: [{ name: 'Rudern' }],
    });
    await mealRepo.create({ date: '2026-11-08', time: '08:00', text: 'Brot', kcal: 300 });
    await mealRepo.create({ date: '2026-11-08', time: '19:30', text: 'Suppe', kcal: 500 });
  });
  afterEach(() => setNow());

  function open(url: string) {
    render(
      <MemoryRouter initialEntries={[url]}>
        <FitnessPage />
      </MemoryRouter>,
    );
  }

  it('filters the list to a tapped day and brings every day back with „Alle Tage“', async () => {
    const user = userEvent.setup();
    open('/fitness');
    expect(await screen.findByRole('button', { name: 'Bankdrücken' })).toBeInTheDocument();
    const strip = screen.getByTestId('fitness-week-strip');
    await user.click(within(strip).getByRole('button', { name: /^Freitag/ }));
    const day = await screen.findByTestId('fitness-day');
    expect(within(day).getByRole('button', { name: 'Kniebeuge' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Bankdrücken' })).toBeNull();
    await user.click(within(day).getByRole('button', { name: 'Alle Tage' }));
    expect(screen.queryByTestId('fitness-day')).toBeNull();
    expect(await screen.findByRole('button', { name: 'Bankdrücken' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Kniebeuge' })).toBeInTheDocument();
  });

  it('shows the next planned session as „Als Nächstes“ with „Erledigt“, not again in the list', async () => {
    open('/fitness');
    const next = await screen.findByTestId('fitness-next');
    expect(next).toHaveTextContent('Als Nächstes');
    expect(next).toHaveTextContent('18:00');
    expect(within(next).getByRole('button', { name: 'Erledigt: Rudern' })).toBeInTheDocument();
    expect(within(next).getByRole('button', { name: 'Rudern starten' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Erledigt: Rudern' })).toHaveLength(1);
  });

  it('draws the day ring on the food tab with the parts of the day', async () => {
    open('/fitness?view=food');
    const ring = await screen.findByTestId('fitness-day-ring');
    expect(ring).toHaveTextContent('Heute gegessen');
    expect(ring).toHaveTextContent('Morgens');
    expect(ring).toHaveTextContent('300 kcal');
    expect(ring).toHaveTextContent('Abends');
    expect(ring).toHaveTextContent('500 kcal');
    expect(ring).not.toHaveTextContent('Mittags');
  });
});

describe('fitness page: sessions older than the 90-day window (F6)', () => {
  beforeEach(async () => {
    setNow(() => new Date(2026, 10, 8, 12, 0).getTime());
    await db.table('fitness_session').clear();
    await db.table('fitness_meal').clear();
    await db.table('_settings').clear();
    await sessionRepo.create({ date: '2026-11-06', exercises: [{ name: 'Kniebeuge' }] });
    useUiStore.setState({ closedGroups: [] });
  });
  afterEach(() => setNow());

  function open(url = '/fitness') {
    render(
      <MemoryRouter initialEntries={[url]}>
        <FitnessPage />
      </MemoryRouter>,
    );
  }

  it('keeps a session of 120 days ago reachable through „Ältere anzeigen“', async () => {
    const user = userEvent.setup();
    await sessionRepo.create({ date: '2026-07-11', exercises: [{ name: 'Wanderung' }] });
    open();
    expect(await screen.findByRole('button', { name: 'Kniebeuge' })).toBeInTheDocument();
    // The window stops at 90 days: the older session is not on the page yet …
    expect(screen.queryByRole('button', { name: 'Wanderung', hidden: true })).toBeNull();
    // … but one tap away; the week strip stays on the current week.
    await user.click(screen.getByRole('button', { name: 'Ältere anzeigen' }));
    expect(
      await screen.findByRole('button', { name: 'Wanderung', hidden: true }),
    ).toBeInTheDocument();
    // Older weeks wait folded, like every older week of the list.
    await user.click(screen.getByRole('button', { name: /ausklappen/ }));
    expect(await screen.findByRole('button', { name: 'Wanderung' })).toBeInTheDocument();
    // The week strip keeps counting this week only.
    expect(screen.getByTestId('fitness-week-strip')).not.toHaveTextContent('Wanderung');
  });

  it('loads a further 90 days for each tap, as long as older sessions exist', async () => {
    const user = userEvent.setup();
    await sessionRepo.create({ date: '2026-07-11', exercises: [{ name: 'Wanderung' }] });
    await sessionRepo.create({ date: '2026-03-01', exercises: [{ name: 'Skitour' }] });
    open();
    await user.click(await screen.findByRole('button', { name: 'Ältere anzeigen' }));
    expect(
      await screen.findByRole('button', { name: 'Wanderung', hidden: true }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Skitour', hidden: true })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Ältere anzeigen' }));
    expect(
      await screen.findByRole('button', { name: 'Skitour', hidden: true }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ältere anzeigen' })).toBeNull();
  });

  it('shows no „Ältere anzeigen“ without older sessions', async () => {
    await sessionRepo.create({ date: '2026-09-01', exercises: [{ name: 'Rudern' }] });
    open();
    expect(await screen.findByRole('button', { name: 'Rudern', hidden: true })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ältere anzeigen' })).toBeNull();
  });

  it('reaches a session saved outside the window by itself and shows it open', async () => {
    const user = userEvent.setup();
    open();
    expect(await screen.findByRole('button', { name: 'Kniebeuge' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ältere anzeigen' })).toBeNull();
    // What the editor does on „Speichern“ for 31 December of the year before.
    await sessionRepo.create({ date: '2025-12-31', exercises: [{ name: 'Silvesterlauf' }] });
    expect(await screen.findByRole('button', { name: 'Silvesterlauf' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Kniebeuge' })).toBeInTheDocument();
    // The week the page opened by itself folds again with one tap.
    await user.click(screen.getByRole('button', { name: /Dez.*einklappen/ }));
    expect(screen.queryByRole('button', { name: 'Silvesterlauf' })).toBeNull();
  });

  it('opens the week of a saved session even when the reader had unfolded it before', async () => {
    const user = userEvent.setup();
    await sessionRepo.create({ date: '2026-07-11', exercises: [{ name: 'Wanderung' }] });
    // The reader unfolded that week earlier: its key is stored, which flips a default-closed group.
    useUiStore.setState({ closedGroups: ['fitness-sessions:week-2026-07-06'] });
    open();
    await user.click(await screen.findByRole('button', { name: 'Ältere anzeigen' }));
    expect(await screen.findByRole('button', { name: 'Wanderung' })).toBeInTheDocument();
    // Another session of that week, saved while the page is open: the week stays open.
    await sessionRepo.create({ date: '2026-07-09', exercises: [{ name: 'Gipfeltour' }] });
    expect(await screen.findByRole('button', { name: 'Gipfeltour' })).toBeInTheDocument();
    // … and the reader can still fold it.
    await user.click(screen.getByRole('button', { name: /Jul.*einklappen/ }));
    expect(screen.queryByRole('button', { name: 'Gipfeltour' })).toBeNull();
  });

  it('leaves the list alone when a whole history arrives at once (import, sync)', async () => {
    open();
    expect(await screen.findByRole('button', { name: 'Kniebeuge' })).toBeInTheDocument();
    await sessionRepo.createMany(
      [1, 2, 3, 4].map((i) => ({
        data: { date: `2025-0${i}-10`, exercises: [{ name: `Altlauf ${i}` }] },
      })),
    );
    expect(await screen.findByRole('button', { name: 'Ältere anzeigen' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Altlauf/, hidden: true })).toBeNull();
  });

  it('does not show the empty state when every session is older than the window', async () => {
    await db.table('fitness_session').clear();
    await sessionRepo.create({ date: '2026-01-10', exercises: [{ name: 'Wanderung' }] });
    open();
    expect(await screen.findByRole('button', { name: 'Ältere anzeigen' })).toBeInTheDocument();
    expect(screen.queryByTestId('fitness-empty')).toBeNull();
  });
});

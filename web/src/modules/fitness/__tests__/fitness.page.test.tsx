// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { setSettings, settingsRepo } from '@/core/settings/settings';
import { setNow } from '@/core/time/now';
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

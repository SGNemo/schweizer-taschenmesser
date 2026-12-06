// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { setNow, today } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { actedRecently, resetActs } from '@/ui/scene/act';
import { PictureKindContext } from '@/ui/scene/kindContext';
import { resetPictureVars } from '@/ui/scene/usePictureVars';
import { resetGardenCache } from '../picture';
import { entryId, entryRepo, goalRepo } from '../repo';
import HabitsWidget from '../widgets/HabitsWidget';

const draw = () =>
  render(
    <MemoryRouter>
      <HabitsWidget />
    </MemoryRouter>,
  );

beforeEach(async () => {
  setNow(() => new Date(2026, 10, 3, 10, 0).getTime());
  await db.table('habits_goal').clear();
  await db.table('habits_entry').clear();
});
afterEach(() => {
  cleanup();
  setNow();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('habits widget', () => {
  it('shows an empty state with an action', async () => {
    draw();
    expect(await screen.findByRole('link', { name: 'Gewohnheit eintragen' })).toHaveAttribute(
      'href',
      '/habits?new=1',
    );
  });

  it("shows today's progress and one tap adds a glass", async () => {
    const g = await goalRepo.create({
      name: 'Wasser trinken',
      kind: 'count',
      target: 8,
      unit: 'Gläser',
      period: 'day',
      weeklyTimes: 3,
      order: 0,
    });
    draw();
    expect(await screen.findByText('Wasser trinken')).toBeVisible();
    expect(screen.getByText('0 von 8 Gläser')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: '+1 Wasser trinken' }));
    await waitFor(async () => expect((await entryRepo.get(entryId(g.id, today())))?.count).toBe(1));
    expect(await screen.findByText('1 von 8 Gläser')).toBeVisible();
  });
});

/** Living scenes, package 4: the garden in the card "Heute geschafft". */
describe('habits widget: the garden', () => {
  class RO {
    constructor(private cb: () => void) {}
    observe() {
      this.cb();
    }
    disconnect() {}
  }
  const water = () =>
    goalRepo.create({
      name: 'Wasser trinken',
      kind: 'yesno',
      target: 1,
      period: 'day',
      weeklyTimes: 3,
      order: 0,
    });
  const inCard = () =>
    render(
      <MemoryRouter>
        <PictureKindContext.Provider value="scene">
          <HabitsWidget />
        </PictureKindContext.Provider>
      </MemoryRouter>,
    );
  beforeEach(() => {
    resetActs();
    resetPictureVars();
    resetGardenCache();
    vi.stubGlobal('ResizeObserver', RO);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      width: 336,
      height: 269,
      top: 0,
      left: 0,
      right: 336,
      bottom: 269,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    useUiStore.getState().setPictureShown('habits', true);
  });

  it('the garden only once every goal of today is done; the tick marks the act before the write (QA round 7)', async () => {
    act(() => useUiStore.getState().setPictures('playful'));
    const g = await water();
    inCard();
    expect(await screen.findByText('Wasser trinken')).toBeVisible();
    // a goal still open: the list carries the day, no picture beside it
    expect(screen.queryByTestId('card-picture')).toBeNull();
    expect(actedRecently(['habits'])).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'Wasser trinken: Erledigt' }));
    expect(actedRecently(['habits'])).toBe(true);
    await waitFor(async () => expect((await entryRepo.get(entryId(g.id, today())))?.count).toBe(1));
    const pic = await screen.findByTestId('card-picture');
    expect(pic).toHaveAttribute('aria-hidden', 'true');
    await waitFor(() => expect(pic.querySelectorAll('[data-part="stem"]')).toHaveLength(1));
    // nothing of a name reaches the picture; all done: the lantern lit
    expect(pic.innerHTML).not.toContain('Wasser');
    await waitFor(() =>
      expect(pic.querySelector('[data-part="lamp"]')).toHaveAttribute('data-on', '1'),
    );
  });

  it('"Bilder: Aufgeräumt" renders the card exactly as without the picture', async () => {
    act(() => useUiStore.getState().setPictures('tidy'));
    await water();
    const plain = draw();
    expect(await screen.findByText('Wasser trinken')).toBeVisible();
    const before = plain.container.innerHTML;
    cleanup();
    const card = inCard();
    expect(await screen.findByText('Wasser trinken')).toBeVisible();
    expect(screen.queryByTestId('card-picture')).toBeNull();
    expect(card.container.innerHTML).toBe(before);
  });
});

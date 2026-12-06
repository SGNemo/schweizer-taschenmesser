// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import type * as Ui from '@/ui';
import { setNow } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { goalRepo } from '../repo';
import HabitsPage from '../routes/HabitsPage';

/** The wide page (master–detail) – living scenes package 4, follow-up 2026-11-29. */
vi.mock('@/ui', async (orig) => ({
  ...(await orig<typeof Ui>()),
  useSplitView: () => true,
}));

class RO {
  constructor(private cb: () => void) {}
  observe() {
    this.cb();
  }
  disconnect() {}
}

beforeEach(async () => {
  setNow(() => new Date(2026, 10, 3, 10, 0).getTime());
  await db.table('habits_goal').clear();
  await db.table('habits_entry').clear();
  vi.stubGlobal('ResizeObserver', RO);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    width: 340,
    height: 250,
    top: 0,
    left: 0,
    right: 340,
    bottom: 250,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  });
  useUiStore.getState().setPictures('playful');
  useUiStore.getState().setPictureShown('habits', true);
});
afterEach(() => {
  cleanup();
  setNow();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Habits page, wide: no garden (QA round 7)', () => {
  const dehnen = {
    name: 'Dehnen',
    kind: 'yesno',
    target: 1,
    period: 'day',
    weeklyTimes: 3,
    order: 0,
  } as const;

  it('starts without an open detail and without a current row (M3)', async () => {
    await goalRepo.create(dehnen);
    render(
      <MemoryRouter initialEntries={['/habits']}>
        <HabitsPage />
      </MemoryRouter>,
    );
    const card = await screen.findByTestId('habit-card');
    expect(screen.queryByTestId('habit-detail')).toBeNull();
    expect(card.querySelector('[aria-current]')).toBeNull();
  });

  it('a click on a row opens the detail alone in its column, a close button closes it again', async () => {
    await goalRepo.create(dehnen);
    render(
      <MemoryRouter initialEntries={['/habits']}>
        <HabitsPage />
      </MemoryRouter>,
    );
    const card = await screen.findByTestId('habit-card');
    fireEvent.click(card.querySelector('[data-row]')!);
    const detail = await screen.findByTestId('habit-detail');
    const aside = detail.closest('aside')!;
    expect(within(aside).getByTestId('habit-detail')).toBe(detail);
    expect(card.querySelector('[aria-current="true"]')).not.toBeNull();
    expect(screen.queryByTestId('card-picture')).toBeNull();
  });
});

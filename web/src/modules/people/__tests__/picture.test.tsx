// @vitest-environment jsdom
/** Living scenes, package 7: lampions at the fence for the next birthday (modules/extras.md, handoff/07-extras.md). */
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { setNow } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import { PictureKindContext, type PictureKind } from '@/ui/scene';
import { resetPictureVars } from '@/ui/scene/usePictureVars';
import { partyVars } from '../picture';
import { personRepo } from '../repo';
import NextBirthdaysWidget from '../widgets/NextBirthdaysWidget';

const DAY = '2026-06-10';
const born = (month: number, day: number) => ({ birthday: { month, day } });

describe('partyVars – one row of the module page each', () => {
  it.each([
    ['nobody', [], null],
    ['nobody with a birthday', [{}], null],
    ['more than a week away', [born(6, 20)], 10],
    ['in a week', [born(6, 17)], 7],
    ['tomorrow', [born(6, 11)], 1],
    ['today', [born(6, 10)], 0],
    ['two in the week: the nearest', [born(6, 15), born(6, 12)], 2],
    ['today and another in three days: today wins', [born(6, 13), born(6, 10)], 0],
    ['yesterday: next year', [born(6, 9)], 364],
  ] as const)('%s', (_, people, days) => {
    expect(partyVars(people, DAY)).toEqual({ days });
  });
  it('lights at midnight by time alone: the next day is one less, the day itself 0', () => {
    expect(partyVars([born(6, 11)], '2026-06-10')).toEqual({ days: 1 });
    expect(partyVars([born(6, 11)], '2026-06-11')).toEqual({ days: 0 });
  });
  it('carries no string: no name, no age', () => {
    const v = partyVars([{ birthday: { month: 6, day: 12, year: 1990 } }], DAY);
    expect(Object.values(v).every((x) => typeof x !== 'string')).toBe(true);
    // @ts-expect-error a name never reaches the picture
    const bad: ReturnType<typeof partyVars> = { days: 'Oma' };
    expect(bad).toBeDefined();
  });
});

class RO {
  constructor(private cb: () => void) {}
  observe() {
    this.cb();
  }
  disconnect() {}
}
const card = (kind: PictureKind) => (
  <MemoryRouter>
    <PictureKindContext.Provider value={kind}>
      <NextBirthdaysWidget />
    </PictureKindContext.Provider>
  </MemoryRouter>
);

describe('the birthday widget with its lampions', () => {
  beforeEach(async () => {
    setNow(() => new Date(`${DAY}T10:00:00`).getTime());
    await db.table('people_person').clear();
    resetPictureVars();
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
    useUiStore.getState().setPictures('playful');
    useUiStore.getState().setPictureShown('people', true);
    await personRepo.create({ name: 'Mila', tags: [], birthday: { month: 6, day: 10 } });
  });
  afterEach(() => {
    cleanup();
    setNow();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('hangs glowing lampions on the day, without a celebration', async () => {
    render(card('scene'));
    const pic = await screen.findByTestId('card-picture');
    expect(pic).toHaveAttribute('data-spot', 'party');
    await waitFor(() => expect(pic.querySelectorAll('[data-part="lampion"]')).toHaveLength(6));
    expect(pic.querySelectorAll('[data-part="lampion-glow"]')).toHaveLength(6);
    expect(pic.querySelector('[data-new]')).toBeNull();
    // the name stays text in the card's rows, never in the picture
    expect(screen.getByText('Mila')).toBeInTheDocument();
    expect(pic.innerHTML).not.toContain('Mila');
  });

  it('"Aufgeräumt" renders the card as before the package', async () => {
    const before = render(card('none'));
    await screen.findByText('Mila');
    const plain = before.container.innerHTML;
    before.unmount();
    useUiStore.getState().setPictures('tidy');
    const r = render(card('scene'));
    await screen.findByText('Mila');
    expect(r.container.querySelector('[data-card-picture]')).toBeNull();
    expect(r.container.innerHTML).toBe(plain);
  });
});

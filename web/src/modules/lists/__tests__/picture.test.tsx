// @vitest-environment jsdom
/** Living scenes, package 7: the camp of the packing lists (modules/extras.md, handoff/07-extras.md). */
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { useUiStore } from '@/stores/ui';
import { markAct, Panorama, PictureKindContext, type PictureKind } from '@/ui/scene';
import { resetActs } from '@/ui/scene/act';
import { resetPictureVars } from '@/ui/scene/usePictureVars';
import { campVars } from '../picture';
import { itemRepo, listRepo } from '../repo';
import PackingWidget from '../widgets/PackingWidget';

vi.mock('@/core/modules/activation', async (orig) => ({
  ...(await orig<object>()),
  useModuleStates: () => ({ lists: true }),
}));

const DAY = '2026-06-10';
const list = (
  id: string,
  o: { tripDate?: string; updatedAt?: number; kind?: 'packing' | 'shopping' } = {},
) => ({
  id,
  kind: o.kind ?? ('packing' as const),
  tripDate: o.tripDate,
  updatedAt: o.updatedAt ?? 1,
});
const items = (listId: string, done: number, total: number) =>
  Array.from({ length: total }, (_, i) => ({ listId, done: i < done }));

describe('campVars – one row of the module page each', () => {
  it.each([
    ['no packing list: the plain shore', [], [], null],
    ['a shopping list is no trip', [list('s', { kind: 'shopping' })], items('s', 1, 3), null],
    ['a packing list with no items', [list('a')], [], null],
    ['4 of 12 packed', [list('a')], items('a', 4, 12), 4 / 12],
    [
      'everything packed for a trip ahead',
      [list('a', { tripDate: '2026-06-20' })],
      items('a', 3, 3),
      1,
    ],
    [
      'everything packed, the trip is over: not under way',
      [list('a', { tripDate: '2026-06-01' })],
      items('a', 3, 3),
      null,
    ],
    [
      'several lists: the nearest trip wins',
      [
        list('far', { tripDate: '2026-08-01', updatedAt: 9 }),
        list('near', { tripDate: '2026-06-12' }),
      ],
      [...items('far', 1, 4), ...items('near', 2, 4)],
      0.5,
    ],
    [
      'no trip ahead: the one changed last',
      [list('old', { updatedAt: 1 }), list('new', { updatedAt: 5, tripDate: '2026-05-01' })],
      [...items('old', 1, 4), ...items('new', 3, 4)],
      0.75,
    ],
  ] as const)('%s', (_, lists, its, packed) => {
    expect(campVars(lists, its, DAY)).toEqual({ packed });
  });
  it('carries no string: the type has none and the value holds none', () => {
    const v = campVars([list('a', { tripDate: '2026-06-20' })], items('a', 1, 2), DAY);
    expect(Object.values(v).every((x) => typeof x !== 'string')).toBe(true);
    // @ts-expect-error a name never reaches the picture
    const bad: ReturnType<typeof campVars> = { packed: 'Zelt' };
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
      <PackingWidget />
    </PictureKindContext.Provider>
  </MemoryRouter>
);

describe('the packing widget with its camp', () => {
  beforeEach(async () => {
    await db.table('lists_list').clear();
    await db.table('lists_item').clear();
    resetPictureVars();
    resetActs();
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
    useUiStore.getState().setPictureShown('lists', true);
    await listRepo.create({ name: 'Camping', kind: 'packing', order: 1 }, { id: 'trip' });
    for (let i = 0; i < 4; i++)
      await itemRepo.create(
        { listId: 'trip', name: `Ding ${i}`, done: false, order: i },
        { id: `i${i}` },
      );
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('draws the camp where the overview gives the card a scene', async () => {
    render(card('scene'));
    const pic = await screen.findByTestId('card-picture');
    expect(pic).toHaveAttribute('data-spot', 'camp');
    await waitFor(() => expect(pic.querySelectorAll('[data-part="rucksack"]')).toHaveLength(1));
    expect(pic.querySelectorAll('[data-part="tent"]')).toHaveLength(0);
    expect(screen.getByText('0 von 4 gepackt')).toBeInTheDocument();
  });

  it('"Aufgeräumt" and "Bild zeigen" off render the card as before the package', async () => {
    const before = render(card('none'));
    await screen.findByText('0 von 4 gepackt');
    const plain = before.container.innerHTML;
    before.unmount();
    for (const off of [
      () => useUiStore.getState().setPictures('tidy'),
      () => {
        useUiStore.getState().setPictures('playful');
        useUiStore.getState().setPictureShown('lists', false);
      },
    ]) {
      off();
      const r = render(card('scene'));
      await screen.findByText('0 von 4 gepackt');
      expect(r.container.querySelector('[data-card-picture]')).toBeNull();
      expect(r.container.innerHTML).toBe(plain);
      r.unmount();
    }
  });

  it('the tent arrives with the tick that crosses the step (markAct), not without it', async () => {
    render(card('scene'));
    const pic = await screen.findByTestId('card-picture');
    await waitFor(() => expect(pic.querySelectorAll('[data-part="rucksack"]')).toHaveLength(1));
    // a change from elsewhere (no act): the tent appears without a celebration
    await act(() => itemRepo.update('i0', { done: true }));
    await act(() => itemRepo.update('i1', { done: true }));
    await waitFor(() => expect(pic.querySelectorAll('[data-part="tent"]')).toHaveLength(1));
    expect(pic.querySelector('[data-new]')).toBeNull();
    // the user's own tick across the next step: the fire ring arrives
    markAct('lists');
    await act(() => itemRepo.update('i2', { done: true }));
    await waitFor(() =>
      expect(pic.querySelector('[data-new] [data-part="fire-stones"]')).not.toBeNull(),
    );
  });

  it('stands in the panorama from the same vars, and leaves it with "Bild zeigen" off', async () => {
    const r = render(<Panorama />);
    const pano = await screen.findByTestId('panorama');
    await waitFor(() =>
      expect(pano.querySelectorAll('[data-spot="camp"] [data-part="rucksack"]')).toHaveLength(1),
    );
    r.unmount();
    useUiStore.getState().setPictureShown('lists', false);
    render(<Panorama />);
    const again = await screen.findByTestId('panorama');
    await act(() => new Promise((res) => setTimeout(res, 50)));
    expect(again.querySelector('[data-spot="camp"]')).toBeNull();
  });
});

// @vitest-environment jsdom
/** Pictures round 2, package 3 (handoff 3 §3): the lampions on the page `/people`, its three places and caption. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '@/core/db/db';
import { setNow } from '@/core/time/now';
import { useUiStore } from '@/stores/ui';
import type * as Ui from '@/ui';
import { resetPictureVars } from '@/ui/scene/usePictureVars';
import { giftRepo, personRepo } from '../repo';
import PeoplePage from '../routes/PeoplePage';
import { t } from '@/strings';

const split = vi.hoisted(() => ({ wide: false }));
vi.mock('@/ui', async (orig) => ({
  ...(await orig<typeof Ui>()),
  useSplitView: () => split.wide,
}));

class RO {
  constructor(private cb: () => void) {}
  observe() {
    this.cb();
  }
  disconnect() {}
}

const DAY = '2026-06-10';
const draw = (url = '/people') =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <PeoplePage />
    </MemoryRouter>,
  );
const person = async (name: string, month: number, day: number) =>
  (await personRepo.create({ name, tags: [], birthday: { month, day } })).id;
const box = () => screen.getByTestId('people-picture');
const follows = (a: Element, b: Element) =>
  !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

beforeEach(async () => {
  split.wide = false;
  setNow(() => new Date(`${DAY}T10:00:00`).getTime());
  await db.table('people_person').clear();
  await db.table('people_gift').clear();
  resetPictureVars();
  vi.stubGlobal('ResizeObserver', RO);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    width: 476,
    height: 250,
    top: 0,
    left: 0,
    right: 476,
    bottom: 250,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  });
  useUiStore.getState().setPictures('playful');
  useUiStore.getState().setPictureShown('people', true);
});
afterEach(() => {
  cleanup();
  setNow();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('People page: the lampions', () => {
  it('narrow: a strip after the search row (it carries the phone\'s "⋯") and before the list, caption with the true number, lampions capped at six', async () => {
    for (const [n, d] of [
      ['Ari', 10],
      ['Bo', 12],
      ['Cleo', 14],
      ['Dana', 16],
      ['Emil', 18],
      ['Fritzi', 20],
      ['Gunda', 22],
      ['Hein', 24],
    ] as const)
      await person(n, 6, d);
    await person('Ida', 11, 1);
    draw();
    const search = await screen.findByRole('searchbox');
    expect(box()).toHaveAttribute('data-place', 'strip');
    expect(follows(search, box())).toBe(true);
    expect(follows(box(), screen.getByRole('button', { name: /^Ari(?! per WhatsApp)/ }))).toBe(
      true,
    );
    expect(within(box()).getByText('8 Geburtstage in den nächsten 30 Tagen')).toBeVisible();
    const pic = within(box()).getByTestId('card-picture');
    expect(pic).toHaveAttribute('aria-hidden', 'true');
    await waitFor(() => expect(pic.querySelectorAll('[data-part="lampion"]')).toHaveLength(6));
    expect(pic.querySelectorAll('[data-part="lampion-glow"]')).toHaveLength(6);
    expect(pic.querySelectorAll('[data-part="pennant"]')).toHaveLength(5);
    // no name in the picture, no text on it
    expect(pic.textContent).toBe('');
    expect(pic.innerHTML).not.toContain('Ari');
  });

  it('a search without a hit keeps the picture and its caption', async () => {
    await person('Ari', 6, 12);
    draw();
    const search = await screen.findByRole('searchbox');
    fireEvent.change(search, { target: { value: 'zzz' } });
    expect(await screen.findByText(t.people.emptyFiltered)).toBeVisible();
    expect(screen.getAllByTestId('people-picture')).toHaveLength(1);
    expect(within(box()).getByText('1 Geburtstag in den nächsten 30 Tagen')).toBeVisible();
  });

  it('the caption says "none" when nobody has a birthday within 30 days; the plain cabin', async () => {
    await person('Ari', 9, 1);
    await personRepo.create({ name: 'Bo', tags: [] });
    draw();
    expect(
      await screen.findByText('In den nächsten 30 Tagen hat niemand Geburtstag.'),
    ).toBeVisible();
    const pic = within(box()).getByTestId('card-picture');
    await waitFor(() => expect(pic.querySelector('svg')).not.toBeNull());
    expect(pic.querySelectorAll('[data-part="lampion"]')).toHaveLength(0);
  });

  it('the tab "Offene Geschenke" shows the strip too, before the gifts list', async () => {
    const id = await person('Ari', 6, 15);
    await giftRepo.create({ personId: id, title: 'Buch', status: 'idea' });
    draw();
    fireEvent.click(await screen.findByRole('button', { name: 'Offene Geschenke' }));
    const gift = await screen.findByText('Buch');
    expect(box()).toHaveAttribute('data-place', 'strip');
    expect(follows(box(), gift)).toBe(true);
    expect(within(box()).getByText('1 Geburtstag in den nächsten 30 Tagen')).toBeVisible();
  });

  it('no person: the empty state, no picture and no caption', async () => {
    draw();
    expect(await screen.findByTestId('people-empty')).toBeVisible();
    expect(screen.queryByTestId('people-picture')).toBeNull();
    expect(screen.queryByTestId('card-picture')).toBeNull();
  });

  it('wide, a person open: above the panel in the detail column, once, the caption before the panel', async () => {
    split.wide = true;
    await person('Ari', 6, 12);
    draw();
    const panel = await screen.findByTestId('person-detail');
    expect(screen.getAllByTestId('people-picture')).toHaveLength(1);
    expect(box()).toHaveAttribute('data-place', 'aside');
    expect(follows(within(box()).getByText('1 Geburtstag in den nächsten 30 Tagen'), panel)).toBe(
      true,
    );
  });

  it('wide, the panel closed: beside the list (the 340 × 250 panel or the strip by CSS)', async () => {
    split.wide = true;
    await person('Ari', 6, 12);
    draw();
    await screen.findByTestId('person-detail');
    fireEvent.click(screen.getByRole('button', { name: /schließen/i }));
    await waitFor(() => expect(screen.queryByTestId('person-detail')).toBeNull());
    expect(screen.getAllByTestId('people-picture')).toHaveLength(1);
    expect(box()).toHaveAttribute('data-place', 'beside');
  });

  it('"Aufgeräumt" and "Bild zeigen" off: no picture, the caption stays as the count in text', async () => {
    await person('Ari', 6, 12);
    useUiStore.getState().setPictures('tidy');
    const r = draw();
    expect(await screen.findByText('1 Geburtstag in den nächsten 30 Tagen')).toBeVisible();
    expect(screen.queryByTestId('card-picture')).toBeNull();
    r.unmount();
    useUiStore.getState().setPictures('playful');
    useUiStore.getState().setPictureShown('people', false);
    draw();
    expect(await screen.findByText('1 Geburtstag in den nächsten 30 Tagen')).toBeVisible();
    expect(screen.queryByTestId('card-picture')).toBeNull();
  });
});

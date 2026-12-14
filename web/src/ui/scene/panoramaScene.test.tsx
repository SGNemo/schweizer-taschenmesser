// @vitest-environment jsdom
/**
 * Living scenes, package 3b: a module's panorama-only picture (`ModuleManifest.scene`) – its things at its spot in
 * „Mein Tag“ from its vars hook (00-common 5a), gone with "Bild zeigen" off or "Bilder" not "Verspielt", never a card
 * (`pictureKinds` sees no such card), never for `accounts`; the panorama with the way stays under its ceiling.
 */
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ModuleManifest } from '@/core/modules/types';
import { pictureKinds } from '@/home/pictureKinds';
import { useUiStore } from '@/stores/ui';
import { pictureCost, PANORAMA_CEILING, withinCeiling } from './budget';
import { Panorama } from './Panorama';
import { panoramaScene } from './pictures';
import { way, type WayVars } from './spots/way';
import { skyGrid } from './testing';
import { pictureWidget, resetPictureVars, scenePictures } from './usePictureVars';

const live = vi.hoisted(() => ({ vars: undefined as unknown }));
const cairns = (n: number, size: 1 | 2 | 3 | 4 = 2) =>
  Array.from({ length: n }, (_, i) => ({ at: (i + 1) / (n + 1), size }));
const WAY: WayVars = { cairns: cairns(3), now: 0.6, evening: false, closed: false };

const mocks = vi.hoisted(() => {
  const vars = () => Promise.resolve({ default: () => live.vars });
  const planner = {
    id: 'planner',
    widgets: [
      {
        id: 'week',
        title: 'w',
        sizes: ['m'],
        defaultSize: 'm',
        component: () => Promise.resolve({ default: () => null }),
        picture: { step: 1, sign: 'weekBars', vars },
      },
    ],
    scene: { spot: 'way', vars },
  };
  const accounts = { id: 'accounts', widgets: [], scene: { spot: 'way', vars } };
  return { planner, accounts };
});
vi.mock('@/core/modules/available', () => ({
  availableManifests: () => [mocks.planner, mocks.accounts] as unknown as ModuleManifest[],
}));
vi.mock('@/core/modules/activation', () => ({
  useModuleStates: () => ({ planner: true, accounts: true }),
}));

class RO {
  constructor(private cb: () => void) {}
  observe() {
    this.cb();
  }
  disconnect() {}
}
beforeEach(() => {
  live.vars = WAY;
  resetPictureVars();
  vi.stubGlobal('ResizeObserver', RO);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    width: 1240,
    height: 240,
    top: 0,
    left: 0,
    right: 1240,
    bottom: 240,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  });
  useUiStore.getState().setPictures('playful');
  useUiStore.getState().setPictureShown('planner', true);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.pictures;
});

const stones = (el: Element) =>
  [...el.querySelectorAll('[data-part="stone"]')].reduce(
    (n, p) => n + Number((p.getAttribute('data-stones') ?? '0').split(' ')[0]),
    0,
  );

describe('a module’s panorama-only picture', () => {
  it('is asked for as `<module>:scene`, step 2 at its spot, without a sign; never for accounts', () => {
    const asked = scenePictures([mocks.planner, mocks.accounts] as unknown as ModuleManifest[]);
    expect(asked.map((p) => p.key)).toEqual(['planner:scene']);
    expect(asked[0]!.picture).toMatchObject({ step: 2, spot: 'way' });
    expect(asked[0]!.picture.sign).toBeUndefined();
    expect(pictureWidget('planner:scene')?.picture.spot).toBe('way');
    expect(pictureWidget('accounts:scene')).toBeUndefined();
  });
  it('is never a card: the overview’s kinds know only the widgets', () => {
    const kinds = pictureKinds(
      [
        {
          key: 'planner:week',
          moduleId: 'planner',
          picture: mocks.planner.widgets[0]!.picture as never,
        },
      ],
      { view: 'all', pictures: 'playful', off: [] },
    );
    expect(kinds).toEqual({ 'planner:week': 'sign' });
  });
  it('draws the way’s things in „Mein Tag“ from its vars', async () => {
    render(<Panorama />);
    const pano = await screen.findByTestId('panorama');
    await waitFor(() => expect(pano.querySelectorAll('[data-part="walker"]')).toHaveLength(1));
    expect(stones(pano)).toBe(3);
    expect(pano.querySelectorAll('[data-spot="way"] [data-part="way"]')).toHaveLength(1);
  });
  it('leaves with "Bild zeigen" off, and under "Aufgeräumt" there is no panorama', async () => {
    useUiStore.getState().setPictureShown('planner', false);
    const r = render(<Panorama />);
    const off = await screen.findByTestId('panorama');
    await waitFor(() => expect(off.querySelector('svg')).not.toBeNull());
    expect(off.querySelector('[data-spot="way"]')).toBeNull();
    r.unmount();
    useUiStore.getState().setPictureShown('planner', true);
    document.documentElement.dataset.pictures = 'tidy';
    useUiStore.getState().setPictures('tidy');
    render(<Panorama />);
    await new Promise((res) => setTimeout(res, 30));
    expect(document.querySelector('[data-spot="way"]')).toBeNull();
  });
  it('nothing while the module has nothing to show (null)', async () => {
    live.vars = null;
    render(<Panorama />);
    const pano = await screen.findByTestId('panorama');
    await waitFor(() => expect(pano.querySelector('svg')).not.toBeNull());
    expect(pano.querySelector('[data-spot="way"]')).toBeNull();
  });
  it('the panorama with the way stays under its ceiling in every sky', { timeout: 120_000 }, () => {
    const heavy: WayVars = { cairns: cairns(12, 4), now: null, evening: true, closed: false };
    for (const s of skyGrid())
      for (const phone of [false, true]) {
        const box = phone ? ([412, 168] as const) : ([1240, 240] as const);
        const d = panoramaScene(s, [{ id: 'way', spot: way as never, vars: heavy }], box, phone);
        expect(
          withinCeiling(pictureCost(d), PANORAMA_CEILING),
          `${s.phase} ${s.cond} ${s.theme}`,
        ).toBe(true);
      }
  });
});

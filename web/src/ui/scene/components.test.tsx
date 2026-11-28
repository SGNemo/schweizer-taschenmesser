// @vitest-environment jsdom
import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ModuleManifest } from '@/core/modules/types';
import { defaultScene } from '@/core/weather/scene';
import { useUiStore } from '@/stores/ui';
import { CardPicture } from './CardPicture';
import { CardSign } from './CardSign';
import { kindFor, pictureGate } from './gate';
import { Panorama } from './Panorama';
import { SkyTile } from './SkyTile';
import { markAct, resetActs } from './act';
import { useArrival } from './useArrival';
import { resetPictureVars } from './usePictureVars';

/** The demo module's vars, changed by the tests (as a module's data would change). */
const live = vi.hoisted(() => ({
  vars: { n: 4, done: 1 } as Record<string, number> | null,
  throws: false,
}));

// the stub `way` draws the kit's test spot here, so the scene has things to show
vi.mock('./spots/way', async () => {
  const { testSpot } = await import('./spots/testSpot');
  return { way: testSpot };
});
vi.mock('@/core/modules/available', () => {
  const widget = (id: string, picture: unknown) => ({
    id,
    title: id,
    sizes: ['m'],
    defaultSize: 'm',
    component: () => Promise.resolve({ default: () => null }),
    picture,
  });
  const demo = {
    id: 'demo',
    widgets: [
      widget('a', {
        step: 2,
        spot: 'way',
        sign: 'ring',
        vars: () =>
          Promise.resolve({
            default: () => {
              if (live.throws) throw new Error('boom');
              return live.vars;
            },
          }),
      }),
      widget('own', { step: 2, own: true }),
    ],
  } as unknown as ModuleManifest;
  return { availableManifests: () => [demo] };
});
vi.mock('@/core/modules/activation', () => ({ useModuleStates: () => ({ demo: true }) }));

class RO {
  constructor(private cb: () => void) {}
  observe() {
    this.cb();
  }
  disconnect() {}
}
beforeEach(() => {
  live.vars = { n: 4, done: 1 };
  live.throws = false;
  resetPictureVars();
  resetActs();
  vi.stubGlobal('ResizeObserver', RO);
  // jsdom has no layout: every box is 336 × 269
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
  useUiStore.getState().setPictureShown('demo', true);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.motion;
});
const setPictures = (p: 'tidy' | 'subtle' | 'playful') =>
  act(() => useUiStore.getState().setPictures(p));

describe('the gate ("Bilder", CONCEPT-KIT §5)', () => {
  it('shows nothing under "Aufgeräumt", signs and tiles under "Dezent", everything under "Verspielt"', () => {
    expect(pictureGate('tidy')).toEqual({
      scene: false,
      sign: false,
      tile: false,
      panorama: false,
    });
    expect(pictureGate('subtle')).toEqual({
      scene: false,
      sign: true,
      tile: true,
      panorama: false,
    });
    expect(pictureGate('playful')).toEqual({ scene: true, sign: true, tile: true, panorama: true });
    expect(pictureGate('playful', false)).toEqual(pictureGate('tidy'));
    expect(kindFor('scene', pictureGate('subtle'))).toBe('sign');
    expect(kindFor('sign', pictureGate('tidy'))).toBe('none');
  });
});

describe('CardPicture', () => {
  it("draws the spot's crop only for a card of kind scene, aria-hidden, with the things of the vars", async () => {
    const { container } = render(<CardPicture widgetKey="demo:a" kind="scene" />);
    const pic = await screen.findByTestId('card-picture');
    expect(pic).toHaveAttribute('aria-hidden', 'true');
    await waitFor(() => expect(pic.querySelectorAll('[data-part="post"]')).toHaveLength(4));
    expect(pic.querySelectorAll('[data-part="flag"]')).toHaveLength(1);
    expect(pic.querySelector('[data-part="far"]')).toBeNull();
    expect(container.querySelector('svg')).toHaveAttribute('focusable', 'false');
  });
  it('renders nothing for a card without a scene, under "Dezent" or "Aufgeräumt", with "Bild zeigen" off, for the weather\'s own scene', () => {
    const none = render(<CardPicture widgetKey="demo:a" />);
    expect(none.container.innerHTML).toBe('');
    none.unmount();
    for (const p of ['subtle', 'tidy'] as const) {
      setPictures(p);
      const r = render(<CardPicture widgetKey="demo:a" kind="scene" />);
      expect(r.container.innerHTML).toBe('');
      r.unmount();
    }
    setPictures('playful');
    act(() => useUiStore.getState().setPictureShown('demo', false));
    expect(render(<CardPicture widgetKey="demo:a" kind="scene" />).container.innerHTML).toBe('');
    act(() => useUiStore.getState().setPictureShown('demo', true));
    expect(render(<CardPicture widgetKey="demo:own" kind="scene" />).container.innerHTML).toBe('');
  });
  it("celebrates the user's new thing once – never on the first drawing, never with less motion", async () => {
    const r = render(<CardPicture widgetKey="demo:a" kind="scene" />);
    const pic = await screen.findByTestId('card-picture');
    await waitFor(() => expect(pic.querySelectorAll('[data-part="flag"]')).toHaveLength(1));
    expect(pic.querySelector('[data-new]')).toBeNull();
    // the user ticks (the module marks its act), and the vars change
    markAct('demo');
    live.vars = { n: 4, done: 2 };
    r.rerender(<CardPicture widgetKey="demo:a" kind="scene" />);
    await waitFor(() => expect(pic.querySelectorAll('[data-part="flag"]')).toHaveLength(2));
    // the one new flag is marked and the card plays its arrival
    expect(pic.querySelectorAll('[data-new]')).toHaveLength(1);
    expect(pic.className).toMatch(/celebrate/);
    r.unmount();
    const { result, rerender } = renderHook(({ v }) => useArrival(v, true, ['demo']), {
      initialProps: { v: { done: 1 } },
    });
    expect(result.current.prev).toBeUndefined();
    // a change without an act (midnight, a sync): nothing plays
    resetActs();
    rerender({ v: { done: 0 } });
    expect(result.current.celebrating).toBe(false);
    markAct('demo');
    rerender({ v: { done: 2 } });
    expect(result.current.prev).toEqual({ done: 0 });
    // a second act while one runs: the picture jumps
    rerender({ v: { done: 3 } });
    expect(result.current.prev).toBeUndefined();
    act(() => result.current.end());
    document.documentElement.dataset.motion = 'reduce';
    rerender({ v: { done: 4 } });
    expect(result.current.celebrating).toBe(false);
  });
  it('does not celebrate what changed while the picture was away', () => {
    const { result, rerender } = renderHook(({ v, vis }) => useArrival(v, vis, ['demo']), {
      initialProps: { v: { done: 1 }, vis: true },
    });
    markAct('demo');
    rerender({ v: { done: 1 }, vis: false });
    rerender({ v: { done: 2 }, vis: false });
    rerender({ v: { done: 2 }, vis: true });
    expect(result.current.celebrating).toBe(false);
  });
  it("shows no picture when the module's vars hook throws, and logs it once", async () => {
    live.throws = true;
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<CardPicture widgetKey="demo:a" kind="scene" />);
    await waitFor(() =>
      expect(err.mock.calls.some((c) => String(c[0]).includes('[scene]'))).toBe(true),
    );
    await waitFor(() => expect(screen.getByTestId('card-picture')).not.toBeVisible());
    expect(screen.getByTestId('card-picture').querySelector('svg')).toBeNull();
    expect(err.mock.calls.filter((c) => String(c[0]).includes('[scene]'))).toHaveLength(1);
  });
});

describe('the vars contract', () => {
  it('shows nothing for vars that hold text, or for null ("nothing to show"), and comes back with vars', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    live.vars = { n: 4, done: 1, title: 'Einkauf' as unknown as number };
    const r = render(<CardPicture widgetKey="demo:a" kind="scene" />);
    await waitFor(() =>
      expect(err.mock.calls.some((c) => String(c[1]).includes('text'))).toBe(true),
    );
    expect(screen.getByTestId('card-picture')).not.toBeVisible();
    expect(screen.getByTestId('card-picture').querySelector('svg')).toBeNull();
    r.unmount();
    resetPictureVars();
    live.vars = null;
    const n = render(<CardPicture widgetKey="demo:a" kind="scene" />);
    await waitFor(() => expect(screen.getByTestId('card-picture')).not.toBeVisible());
    expect(n.container.querySelector('svg')).toBeNull();
    // the module gets something to show: the same slot shows the picture again, without a remount
    live.vars = { n: 1, done: 0 };
    n.rerender(<CardPicture widgetKey="demo:a" kind="scene" />);
    await waitFor(() => expect(screen.getByTestId('card-picture')).toBeVisible());
    await waitFor(() =>
      expect(
        screen.getByTestId('card-picture').querySelectorAll('[data-part="post"]'),
      ).toHaveLength(1),
    );
  });
});

describe('CardSign', () => {
  it('keeps the grey mark while the sign is a stub, and under "Aufgeräumt"', async () => {
    render(<CardSign widgetKey="demo:a" fallback={<span data-testid="mark" />} />);
    expect(await screen.findByTestId('mark')).toBeInTheDocument();
    expect(screen.queryByTestId('card-sign')).toBeNull();
    setPictures('tidy');
    await waitFor(() => expect(screen.getByTestId('mark')).toBeInTheDocument());
  });
});

describe('Panorama', () => {
  it('asks every step-2 picture, draws its things in one svg, and only under "Verspielt"', async () => {
    render(<Panorama />);
    const p = await screen.findByTestId('panorama');
    await waitFor(() =>
      expect(p.querySelectorAll('[data-spot="way"] [data-part="post"]')).toHaveLength(4),
    );
    expect(p.querySelectorAll('svg')).toHaveLength(1);
    setPictures('subtle');
    await waitFor(() => expect(screen.queryByTestId('panorama')).toBeNull());
  });
  it('leaves out a module with "Bild zeigen" off', async () => {
    act(() => useUiStore.getState().setPictureShown('demo', false));
    render(<Panorama />);
    const p = await screen.findByTestId('panorama');
    await waitFor(() => expect(p.querySelector('svg')).not.toBeNull());
    expect(p.querySelector('[data-spot]')).toBeNull();
  });
});

describe('SkyTile', () => {
  it('draws the sky behind its children, and is the plain tile under "Aufgeräumt"', async () => {
    const sky = {
      ...defaultScene('light', 6),
      body: { kind: 'sun' as const, t: 0.5 },
      mode: 'clear' as const,
    };
    const r = render(
      <SkyTile moduleId="demo" sky={sky} bodyZone={[0.6, 1]}>
        <p>12:30</p>
      </SkyTile>,
    );
    expect(
      screen.getByTestId('sky-tile').querySelector('[data-part="horizon-far"]'),
    ).not.toBeNull();
    expect(screen.getByText('12:30')).toBeInTheDocument();
    act(() => useUiStore.getState().setPictureShown('demo', false));
    expect(screen.queryByTestId('sky-tile')).toBeNull();
    act(() => useUiStore.getState().setPictureShown('demo', true));
    expect(screen.getByTestId('sky-tile')).toBeInTheDocument();
    setPictures('tidy');
    await waitFor(() => expect(screen.queryByTestId('sky-tile')).toBeNull());
    expect(r.container.querySelector('svg')).toBeNull();
    expect(screen.getByText('12:30')).toBeInTheDocument();
  });
});

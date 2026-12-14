// @vitest-environment jsdom
/**
 * Package 1b (the kit's audit): the guards that were missing after package 1 – a vars hook that returns a fresh
 * object on every call, the panorama while it is away, the sign's "Bild zeigen", the ceilings of A11Y §4.
 */
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ModuleManifest } from '@/core/modules/types';
import { useUiStore } from '@/stores/ui';
import {
  FIRST_PAINT_FACTOR,
  PANORAMA_CEILING,
  pictureCost,
  SCENE_CEILING,
  SIGN_CEILING,
  TILE_AURORA_CEILING,
  TILE_CEILING,
} from './budget';
import { CardPicture } from './CardPicture';
import { CardSign } from './CardSign';
import { Panorama } from './Panorama';
import { resetActs } from './act';
import { resetPictureVars } from './usePictureVars';

const live = vi.hoisted(() => ({
  vars: { n: 4, done: 1 } as Record<string, number>,
  calls: 0,
}));

vi.mock('./spots/way', async () => {
  const { testSpot } = await import('./spots/testSpot');
  return { way: testSpot };
});
// a drawn sign, so "Bild zeigen" has something to take away
vi.mock('./signs/ring', () => ({
  ring: { render: (v: unknown) => (typeof v === 'number' ? <svg data-v={v} /> : null) },
}));
vi.mock('@/core/modules/available', () => {
  const demo = {
    id: 'demo',
    widgets: [
      {
        id: 'a',
        title: 'a',
        sizes: ['m'],
        defaultSize: 'm',
        component: () => Promise.resolve({ default: () => null }),
        picture: {
          step: 2,
          spot: 'way',
          sign: 'ring',
          // a hook as a module might write it: a new object on every call (no memo)
          vars: () =>
            Promise.resolve({
              default: () => {
                live.calls++;
                return { ...live.vars, sign: live.vars.done };
              },
            }),
        },
      },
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
  live.calls = 0;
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
  useUiStore.getState().setPictureShown('demo', true);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('a vars hook that returns a new object on every call (criterion E: endless render)', () => {
  it('draws the card, its sign and the panorama once and settles', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <>
        <CardPicture widgetKey="demo:a" kind="scene" />
        <CardSign widgetKey="demo:a" fallback={<span data-testid="mark" />} />
        <Panorama />
      </>,
    );
    await waitFor(() =>
      expect(
        screen.getByTestId('card-picture').querySelectorAll('[data-part="post"]'),
      ).toHaveLength(4),
    );
    expect(screen.getByTestId('card-sign')).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByTestId('panorama').querySelectorAll('[data-spot="way"] [data-part="post"]'),
      ).toHaveLength(4),
    );
    // settled: no further calls of the hook without a change. A slow runner may still draw late boxes, so wait
    // for a quiet 100 ms instead of a fixed one; an endless render never gets quiet and times out here.
    let calls = -1;
    await waitFor(
      async () => {
        calls = live.calls;
        await new Promise((r) => setTimeout(r, 100));
        expect(live.calls).toBe(calls);
      },
      { timeout: 2000 },
    );
    expect(calls).toBeLessThan(40);
    expect(err.mock.calls.some((c) => /Maximum update depth/.test(String(c[0])))).toBe(false);
  });
});

describe('the panorama while it is away (criterion E: drawn though not visible)', () => {
  it('keeps its last drawing while out of view and draws the new state when it comes back', async () => {
    let report: (near: boolean) => void = () => {};
    class IO {
      constructor(cb: (e: { isIntersecting: boolean }[]) => void) {
        report = (near) => cb([{ isIntersecting: near }]);
      }
      observe() {}
      disconnect() {}
    }
    vi.stubGlobal('IntersectionObserver', IO);
    const r = render(<Panorama />);
    act(() => report(true));
    const posts = () =>
      screen.getByTestId('panorama').querySelectorAll('[data-spot="way"] [data-part="post"]');
    await waitFor(() => expect(posts()).toHaveLength(4));
    act(() => report(false));
    live.vars = { n: 6, done: 1 };
    r.rerender(<Panorama />);
    await new Promise((res) => setTimeout(res, 20));
    expect(posts()).toHaveLength(4);
    act(() => report(true));
    await waitFor(() => expect(posts()).toHaveLength(6));
  });
});

describe('CardSign and "Bild zeigen" (rule: off shows the mark)', () => {
  it('draws the sign, and the mark again with the module\'s "Bild zeigen" off or under "Aufgeräumt"', async () => {
    render(<CardSign widgetKey="demo:a" fallback={<span data-testid="mark" />} />);
    expect(await screen.findByTestId('card-sign')).toBeInTheDocument();
    act(() => useUiStore.getState().setPictureShown('demo', false));
    await waitFor(() => expect(screen.getByTestId('mark')).toBeInTheDocument());
    expect(screen.queryByTestId('card-sign')).toBeNull();
    act(() => useUiStore.getState().setPictureShown('demo', true));
    expect(await screen.findByTestId('card-sign')).toBeInTheDocument();
    act(() => useUiStore.getState().setPictures('tidy'));
    await waitFor(() => expect(screen.getByTestId('mark')).toBeInTheDocument());
  });
});

describe('the ceilings (A11Y §4, criterion D)', () => {
  it('are the numbers of A11Y §4', () => {
    expect(SCENE_CEILING).toEqual({ elements: 220, bytes: 64 * 1024 });
    expect(PANORAMA_CEILING).toEqual({ elements: 300, bytes: 80 * 1024 });
    expect(SIGN_CEILING.elements).toBe(24);
    expect(TILE_CEILING.elements).toBe(30);
    expect(TILE_AURORA_CEILING.elements).toBe(44);
    expect(FIRST_PAINT_FACTOR).toBe(1.25);
  });
  it('pictureCost counts every element once (self-closing, nested, in defs), no closing tag, bytes as UTF-8', () => {
    const svg =
      '<defs><linearGradient id="g"><stop offset="0"/><stop offset="1"/></linearGradient></defs>' +
      '<g data-part="ä"><path d="M0,0h1"/><circle r="1"></circle></g>';
    expect(pictureCost(svg)).toEqual({
      elements: 7,
      bytes: new TextEncoder().encode(svg).length,
    });
    expect(pictureCost({ inner: svg }).elements).toBe(7);
    expect(new TextEncoder().encode(svg).length).toBe(svg.length + 1);
  });
});

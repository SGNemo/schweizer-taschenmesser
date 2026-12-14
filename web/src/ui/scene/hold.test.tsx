// @vitest-environment jsdom
/** Pictures wait while the overview builds up (`hold.ts`, A11Y §4), with a cap, and never outside the overview. */
import { act, cleanup, render, renderHook, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ModuleManifest } from '@/core/modules/types';
import { useUiStore } from '@/stores/ui';
import { CardPicture } from './CardPicture';
import { HOLD_CAP_MS, resetPictureHold, useHoldPictures, usePicturesHeld } from './hold';
import { resetPictureVars } from './usePictureVars';

const live = vi.hoisted(() => ({ calls: 0 }));
vi.mock('./spots/way', async () => {
  const { testSpot } = await import('./spots/testSpot');
  return { way: testSpot };
});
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
          vars: () =>
            Promise.resolve({
              default: () => {
                live.calls++;
                return { n: 3, done: 1 };
              },
            }),
        },
      },
    ],
  } as unknown as ModuleManifest;
  return { availableManifests: () => [demo] };
});

class RO {
  constructor(private cb: () => void) {}
  observe() {
    this.cb();
  }
  disconnect() {}
}
beforeEach(() => {
  live.calls = 0;
  resetPictureVars();
  resetPictureHold();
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
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('holding the pictures while the overview builds up', () => {
  it('holds while building, lets go when built or when the overview leaves', () => {
    const held = renderHook(() => usePicturesHeld());
    expect(held.result.current).toBe(false);
    const page = renderHook(({ building }) => useHoldPictures(building), {
      initialProps: { building: true },
    });
    expect(held.result.current).toBe(true);
    page.rerender({ building: false });
    expect(held.result.current).toBe(false);
    page.rerender({ building: true });
    expect(held.result.current).toBe(true);
    page.unmount();
    expect(held.result.current).toBe(false);
  });

  it('never longer than the cap (an overview that never builds up)', () => {
    vi.useFakeTimers();
    const held = renderHook(() => usePicturesHeld());
    renderHook(() => useHoldPictures(true));
    expect(held.result.current).toBe(true);
    act(() => vi.advanceTimersByTime(HOLD_CAP_MS));
    expect(held.result.current).toBe(false);
  });

  it('a card keeps its place but loads no vars and draws nothing until released', async () => {
    const page = renderHook(({ building }) => useHoldPictures(building), {
      initialProps: { building: true },
    });
    render(<CardPicture widgetKey="demo:a" kind="scene" />);
    const slot = screen.getByTestId('card-picture');
    await new Promise((r) => setTimeout(r, 30));
    expect(slot.hidden).toBe(false);
    expect(slot.querySelector('svg')).toBeNull();
    expect(live.calls).toBe(0);
    page.rerender({ building: false });
    await waitFor(() => expect(slot.querySelectorAll('[data-part="post"]')).toHaveLength(3));
    expect(live.calls).toBeGreaterThan(0);
  });
});

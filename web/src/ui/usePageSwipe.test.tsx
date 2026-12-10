// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import type { MouseEvent, PointerEvent } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  pageSwipeDirection,
  PAGE_SWIPE_EDGE_PX,
  PAGE_SWIPE_PX,
  usePageSwipe,
} from './usePageSwipe';

type Ptr = Partial<PointerEvent> & { clientX: number; clientY: number };
const ptr = (p: Ptr) =>
  ({ pointerType: 'touch', isPrimary: true, pointerId: 1, timeStamp: 100, ...p }) as PointerEvent;

function swipe(
  onSwipe: (dir: 1 | -1) => void,
  from: Ptr,
  to: { clientX: number; clientY: number; timeStamp?: number },
) {
  const { result } = renderHook(() => usePageSwipe(onSwipe));
  act(() => {
    result.current.onPointerDown(ptr(from));
    result.current.onPointerUp(ptr({ pointerType: from.pointerType, ...to }));
  });
  return result;
}

describe('pageSwipeDirection', () => {
  it('counts from 60 px sideways: left = forward, right = back', () => {
    expect(PAGE_SWIPE_PX).toBe(60);
    expect(pageSwipeDirection(-60, 0)).toBe(1);
    expect(pageSwipeDirection(60, 0)).toBe(-1);
    expect(pageSwipeDirection(-59, 0)).toBe(0);
    expect(pageSwipeDirection(59, 0)).toBe(0);
  });
  it('a slanted move counts only while |dx| > 2·|dy|', () => {
    expect(pageSwipeDirection(-100, 49)).toBe(1);
    expect(pageSwipeDirection(-100, 50)).toBe(0);
    expect(pageSwipeDirection(100, -80)).toBe(0);
    expect(pageSwipeDirection(0, 200)).toBe(0);
  });
});

describe('usePageSwipe', () => {
  it('a touch swipe to the left turns forward, to the right back', () => {
    const onSwipe = vi.fn();
    swipe(onSwipe, { clientX: 300, clientY: 200 }, { clientX: 200, clientY: 210 });
    swipe(onSwipe, { clientX: 100, clientY: 200 }, { clientX: 200, clientY: 190 });
    expect(onSwipe.mock.calls).toEqual([[1], [-1]]);
  });

  it('below the threshold or slanted nothing happens', () => {
    const onSwipe = vi.fn();
    swipe(onSwipe, { clientX: 300, clientY: 200 }, { clientX: 250, clientY: 200 });
    swipe(onSwipe, { clientX: 300, clientY: 200 }, { clientX: 200, clientY: 260 });
    expect(onSwipe).not.toHaveBeenCalled();
  });

  it('a swipe that starts in the outer 24 px of the screen is the system back gesture', () => {
    const onSwipe = vi.fn();
    const w = window.innerWidth;
    swipe(
      onSwipe,
      { clientX: PAGE_SWIPE_EDGE_PX - 1, clientY: 200 },
      { clientX: 200, clientY: 200 },
    );
    swipe(
      onSwipe,
      { clientX: w - PAGE_SWIPE_EDGE_PX + 1, clientY: 200 },
      { clientX: w - 200, clientY: 200 },
    );
    expect(onSwipe).not.toHaveBeenCalled();
    swipe(onSwipe, { clientX: PAGE_SWIPE_EDGE_PX, clientY: 200 }, { clientX: 200, clientY: 200 });
    expect(onSwipe).toHaveBeenCalledWith(-1);
  });

  it('a mouse or pen drag does not count', () => {
    const onSwipe = vi.fn();
    swipe(
      onSwipe,
      { clientX: 300, clientY: 200, pointerType: 'mouse' },
      { clientX: 100, clientY: 200 },
    );
    swipe(
      onSwipe,
      { clientX: 300, clientY: 200, pointerType: 'pen' },
      { clientX: 100, clientY: 200 },
    );
    expect(onSwipe).not.toHaveBeenCalled();
  });

  it('a cancelled pointer (the browser scrolls) does not count', () => {
    const onSwipe = vi.fn();
    const { result } = renderHook(() => usePageSwipe(onSwipe));
    act(() => {
      result.current.onPointerDown(ptr({ clientX: 300, clientY: 200 }));
      result.current.onPointerCancel();
      result.current.onPointerUp(ptr({ clientX: 100, clientY: 200 }));
    });
    expect(onSwipe).not.toHaveBeenCalled();
  });

  it('swallows the click that follows a swipe, never a later tap', () => {
    const result = swipe(
      vi.fn(),
      { clientX: 300, clientY: 200 },
      { clientX: 200, clientY: 200, timeStamp: 100 },
    );
    const click = (timeStamp: number) => {
      const e = { timeStamp, preventDefault: vi.fn(), stopPropagation: vi.fn() };
      result.current.onClickCapture(e as unknown as MouseEvent);
      return e.stopPropagation.mock.calls.length > 0;
    };
    expect(click(120)).toBe(true);
    // Only one click is the swipe's; the next is the user's.
    expect(click(130)).toBe(false);
  });

  it('a tap right after a swipe keeps its click (the browser sent no click for the swipe)', () => {
    const result = swipe(
      vi.fn(),
      { clientX: 300, clientY: 200 },
      { clientX: 200, clientY: 200, timeStamp: 100 },
    );
    act(() => result.current.onPointerDown(ptr({ clientX: 150, clientY: 200, timeStamp: 200 })));
    const e = { timeStamp: 250, preventDefault: vi.fn(), stopPropagation: vi.fn() };
    result.current.onClickCapture(e as unknown as MouseEvent);
    expect(e.stopPropagation).not.toHaveBeenCalled();
  });

  it('a plain tap keeps its click', () => {
    const result = swipe(
      vi.fn(),
      { clientX: 300, clientY: 200 },
      { clientX: 302, clientY: 201, timeStamp: 100 },
    );
    const e = { timeStamp: 110, preventDefault: vi.fn(), stopPropagation: vi.fn() };
    result.current.onClickCapture(e as unknown as MouseEvent);
    expect(e.stopPropagation).not.toHaveBeenCalled();
  });
});

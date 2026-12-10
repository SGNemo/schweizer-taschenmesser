import { useRef, type MouseEvent, type PointerEvent } from 'react';

/** A sideways swipe counts from this distance (the planner's day swipe uses the same figure). */
export const PAGE_SWIPE_PX = 60;
/** A swipe that starts this close to the screen's left or right edge belongs to the system's back gesture. */
export const PAGE_SWIPE_EDGE_PX = 24;
/** A click this soon after a recognised swipe is the swipe's own and is swallowed. */
const SWALLOW_MS = 600;

/**
 * The direction of a finished swipe: 1 = forward (finger moved left), -1 = back (finger moved right), 0 = no swipe.
 * It counts from `PAGE_SWIPE_PX` sideways and only while the move is clearly sideways (|dx| > 2·|dy|).
 */
export function pageSwipeDirection(dx: number, dy: number): 1 | -1 | 0 {
  if (Math.abs(dx) < PAGE_SWIPE_PX || Math.abs(dx) <= 2 * Math.abs(dy)) return 0;
  return dx < 0 ? 1 : -1;
}

/** True when a swipe starting at `x` lies in the outer edge band of a screen `width` wide. */
export function inEdgeBand(x: number, width: number): boolean {
  return x < PAGE_SWIPE_EDGE_PX || x > width - PAGE_SWIPE_EDGE_PX;
}

/**
 * Swipe sideways through pages of a period (calendar month grid, week strip): left = next, right = previous. Touch
 * only (mouse and pen are ignored), the element does not follow the finger, and the swipe may start on a button
 * inside the area: the click that would follow a recognised swipe is swallowed. A swipe starting in the outer
 * `PAGE_SWIPE_EDGE_PX` of the screen is left to the system's back gesture. The area needs `touch-action: pan-y`, so
 * vertical drags stay scrolling (the browser then cancels the pointer and nothing happens here). Every swipe needs a
 * tap and keyboard alternative beside it (‹ ›). Spread the returned handlers on the area's element.
 */
export function usePageSwipe(onSwipe: (dir: 1 | -1) => void) {
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const swallowUntil = useRef(-1);
  return {
    onPointerDown(e: PointerEvent) {
      // A new touch: the swipe's own click (if the browser sends one) came before it, so the next tap is the user's.
      swallowUntil.current = -1;
      start.current =
        e.pointerType === 'touch' && e.isPrimary && !inEdgeBand(e.clientX, window.innerWidth)
          ? { x: e.clientX, y: e.clientY, id: e.pointerId }
          : null;
    },
    onPointerUp(e: PointerEvent) {
      const s = start.current;
      start.current = null;
      if (!s || s.id !== e.pointerId) return;
      const dir = pageSwipeDirection(e.clientX - s.x, e.clientY - s.y);
      if (dir === 0) return;
      swallowUntil.current = e.timeStamp + SWALLOW_MS;
      onSwipe(dir);
    },
    onPointerCancel() {
      start.current = null;
    },
    onClickCapture(e: MouseEvent) {
      if (e.timeStamp > swallowUntil.current) return;
      swallowUntil.current = -1;
      e.preventDefault();
      e.stopPropagation();
    },
  };
}

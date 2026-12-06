import { useLayoutEffect, useRef } from 'react';

/** Pixels from the end that still count as "at the bottom" (a line of text, sub-pixel rounding). */
export const BOTTOM_SLACK = 48;

/** Whether a scroll position is at (or within `slack` of) the end. */
export function isNearBottom(
  pos: { scrollTop: number; clientHeight: number; scrollHeight: number },
  slack = BOTTOM_SLACK,
): boolean {
  return pos.scrollHeight - pos.scrollTop - pos.clientHeight <= slack;
}

/** The element that scrolls `el`: the nearest scrollable ancestor, else the document. */
export function scrollParent(el: HTMLElement | null): HTMLElement {
  for (let p = el?.parentElement; p; p = p.parentElement) {
    const { overflowY } = getComputedStyle(p);
    if ((overflowY === 'auto' || overflowY === 'scroll') && p.scrollHeight > p.clientHeight)
      return p;
  }
  return (document.scrollingElement as HTMLElement | null) ?? document.documentElement;
}

/**
 * Keeps the end of a growing text in view, but only while the reader is down there: whoever scrolled up to read stays
 * where they are. Remembers "at the bottom" from the last scroll position, before the new text grows the page.
 */
export function useStickToBottom<T extends HTMLElement>(grow: unknown, active: boolean) {
  const ref = useRef<T>(null);
  const atBottom = useRef(true);

  useLayoutEffect(() => {
    if (!active) return;
    const scroller = scrollParent(ref.current);
    atBottom.current = isNearBottom(scroller);
    const target: HTMLElement | Window =
      scroller === document.scrollingElement || scroller === document.documentElement
        ? window
        : scroller;
    const onScroll = () => {
      atBottom.current = isNearBottom(scroller);
    };
    target.addEventListener('scroll', onScroll, { passive: true });
    return () => target.removeEventListener('scroll', onScroll);
  }, [active]);

  useLayoutEffect(() => {
    if (!active || !atBottom.current) return;
    const scroller = scrollParent(ref.current);
    scroller.scrollTop = scroller.scrollHeight;
  }, [grow, active]);

  return ref;
}

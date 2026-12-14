import { type RefObject, useLayoutEffect } from 'react';

/**
 * The height the sticky columns of the wide settings page may take: the app's scroll area (`#main`) minus its bottom
 * padding. Sized against the window (`100dvh`) instead, a column was taller than the area that scrolls (top bar,
 * banners and padding take their share): its lower entries sat off-screen, and at the end of a long page its own
 * container pushed it up under the top bar, so the navigation slid away with the content.
 */
export function scrollRoom(main: HTMLElement): number {
  const bottom = Number.parseFloat(getComputedStyle(main).paddingBottom) || 0;
  return Math.max(0, Math.floor(main.clientHeight - bottom));
}

/** Keeps `--settings-room` on the element up to date while `on`; the CSS falls back to the window height without it. */
export function useScrollRoom(ref: RefObject<HTMLElement | null>, on: boolean) {
  useLayoutEffect(() => {
    const el = ref.current;
    const main = document.getElementById('main');
    if (!on || !el || !main) return;
    const set = () => el.style.setProperty('--settings-room', `${scrollRoom(main)}px`);
    set();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(set);
    observer.observe(main);
    return () => observer.disconnect();
  }, [ref, on]);
}

/**
 * Scrolls `box` (the category column, which scrolls on its own when the window is low) just far enough that `el` is
 * whole in view. Only the column's own `scrollTop` moves: `scrollIntoView` would also scroll `#main` and the page.
 */
export function revealIn(box: HTMLElement, el: HTMLElement): void {
  const b = box.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  if (r.top < b.top) box.scrollTop -= b.top - r.top;
  else if (r.bottom > b.bottom) box.scrollTop += Math.min(r.bottom - b.bottom, r.top - b.top);
}

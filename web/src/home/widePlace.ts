import { useLayoutEffect, useState } from 'react';
import type { WidgetSize } from '@/core/modules/types';

/**
 * A card's "wide place" on the overview (pictures round 2, 0-common "Measures"): exactly where `Pictures.css` gave the
 * corner picture before – the card's size is m or l, the page container is at least 44rem and the viewport is wider
 * than 899 px. Not the grid's column count (the cockpit's dense grid has two columns from 36rem already) and not a
 * measured card. Every other card (size s; every size on the phone) has the strip and the narrow content.
 */
export const WIDE_PAGE_REM = 44;
export const WIDE_QUERY = '(min-width: 900px)';

export const isWidePlace = (size: WidgetSize, pageWide: boolean, desktop: boolean): boolean =>
  desktop && pageWide && (size === 'm' || size === 'l');

/** The nearest `page` container around `el` (the one the picture rules query), else its parent. */
function pageContainer(el: HTMLElement): HTMLElement | null {
  for (let a = el.parentElement; a; a = a.parentElement) {
    const name = getComputedStyle(a).containerName;
    if (name && name.split(/\s+/).includes('page')) return a;
  }
  return el.parentElement;
}

/**
 * Whether the `page` container around `el` is at least 44rem (its content box, as a container query reads it), read
 * in the layout phase before the first paint and kept current on resize; only a change of the answer renders again
 * (not every frame of a resize). False until it is known.
 */
export function usePageWide(el: HTMLElement | null): boolean {
  // a guess until the container is measured (before the first paint): with a wide window the page is wide, so the
  // overview does not draw every card twice on its first visit
  const [wide, setWide] = useState(
    () => typeof window !== 'undefined' && window.innerWidth >= 1024,
  );
  useLayoutEffect(() => {
    const box = el ? pageContainer(el) : null;
    if (!box) return;
    const measure = () => {
      const cs = getComputedStyle(box);
      const w =
        box.clientWidth - parseFloat(cs.paddingLeft || '0') - parseFloat(cs.paddingRight || '0');
      const root = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      setWide(w / root >= WIDE_PAGE_REM);
    };
    measure();
    if (typeof ResizeObserver !== 'function') return;
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => ro.disconnect();
  }, [el]);
  return wide;
}

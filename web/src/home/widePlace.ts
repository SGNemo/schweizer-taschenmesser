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

/**
 * Whether the overview's grid `el` is at least 44rem wide – the grid fills its `page` container (the overview's frame,
 * as wide as its layout step, `Home.module.css`), so this is the width the picture rules' container query reads. Read once in the layout phase before the first paint, then
 * from the ResizeObserver's own entries: no walk up the tree and no forced layout while the overview builds up
 * (profiling, pictures round 2: both cost the overview about 0.1 s at 4× CPU). Only a change of the answer renders
 * again.
 */
export function usePageWide(el: HTMLElement | null): boolean {
  // a guess until the grid is measured (before the first paint): with a wide window the page is wide, so the
  // overview does not draw every card twice on its first visit
  const [wide, setWide] = useState(
    () => typeof window !== 'undefined' && window.innerWidth >= 1024,
  );
  useLayoutEffect(() => {
    if (!el) return;
    const root = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const apply = (w: number) => setWide(w / root >= WIDE_PAGE_REM);
    apply(el.getBoundingClientRect().width);
    if (typeof ResizeObserver !== 'function') return;
    const ro = new ResizeObserver((entries) => {
      const last = entries?.at(-1);
      if (last) apply(last.contentRect.width);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [el]);
  return wide;
}

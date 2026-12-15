import { useLayoutEffect, useState } from 'react';
import { onRootResize } from '@/ui/useMediaQuery';

/**
 * „Kurz“ in the last 2-column row (P5 b, `Home.module.css`): from this frame width (rem, the 2-column rule of the
 * columns table whose frame holds a 44 rem main zone beside an aside) up to the 3-column rows (`CALM_BAND_END_REM`)
 * the aside holds the day lines as well, so it stands while the lines or the strip stand. From the 3-column rows on it
 * holds the strip only.
 */
export const CALM_BAND_REM = 64;
export const CALM_BAND_END_REM = 67.5;

/** Whether a frame `widthRem` wide lies in that band. */
export const inCalmBand = (widthRem: number): boolean =>
  widthRem >= CALM_BAND_REM && widthRem < CALM_BAND_END_REM;

/**
 * Whether „Kurz“'s zone wrapper `el` (`.calmZone`: a grid as wide as the frame from the band on, no box below it) stands
 * in the band. Read once in the layout phase before the first paint (the cards' and the lines' reserves are read for the
 * place they will stand in, `sizeMemory.ts`), then from the ResizeObserver's own entries and on a change of the root's
 * size (the text size setting changes the rem, so the same px width can leave the band); only a change of the answer
 * renders again. The layout decides the zones by itself (CSS); this is only where the heights are noted.
 */
export function useCalmBand(el: HTMLElement | null): boolean {
  const [band, setBand] = useState(false);
  useLayoutEffect(() => {
    if (!el) return;
    // the root font size on every call: the text size setting changes it while the overview stays mounted
    const apply = (w: number) =>
      setBand(
        inCalmBand(w / (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16)),
      );
    apply(el.getBoundingClientRect().width);
    // a new text size resizes the root (rem widths) even when the wrapper's px width stays
    const offRoot = onRootResize(() => apply(el.getBoundingClientRect().width));
    if (typeof ResizeObserver !== 'function') return offRoot;
    const ro = new ResizeObserver((entries) => {
      const last = entries?.at(-1);
      if (last) apply(last.borderBoxSize?.[0]?.inlineSize ?? last.contentRect.width);
    });
    ro.observe(el);
    return () => {
      ro.disconnect();
      offRoot();
    };
  }, [el]);
  // no wrapper (another view): no band
  return el !== null && band;
}

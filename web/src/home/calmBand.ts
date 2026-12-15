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

/**
 * Where „Kurz“'s frame stands: `narrow` below the band (no zones: lines, strip and cards are the frame's full rows, the
 * wrapper has no box), `band` in the band, `wide` from the 3-column rows on (zones while the strip shows).
 */
export type CalmFrame = 'narrow' | 'band' | 'wide';

/** The step a frame `widthRem` wide stands in. */
export const calmFrameOf = (widthRem: number): CalmFrame =>
  widthRem < CALM_BAND_REM ? 'narrow' : widthRem < CALM_BAND_END_REM ? 'band' : 'wide';

/** Whether a frame `widthRem` wide lies in that band. */
export const inCalmBand = (widthRem: number): boolean => calmFrameOf(widthRem) === 'band';

/**
 * The step (`CalmFrame`) „Kurz“'s zone wrapper `el` (`.calmZone`: a grid as wide as the frame from the band on, no box
 * below it) stands in; `null` without a wrapper (another view). Read once in the layout phase before the first paint
 * (the cards' and the lines' reserves are read for the place they will stand in, `sizeMemory.ts`), then from the
 * wrapper's own ResizeObserver entries (they also bring a new text size: the frame's rows are rem widths, so its px
 * width changes with the rem) and again on a change of the root's size; only a change of the answer renders again. The
 * layout decides the zones by itself (CSS); this is only where the heights are noted. Until the first read it counts
 * as `wide` (zones possible), as before the steps were told apart.
 */
export function useCalmFrame(el: HTMLElement | null): CalmFrame | null {
  const [frame, setFrame] = useState<CalmFrame>('wide');
  useLayoutEffect(() => {
    if (!el) return;
    // the root font size on every call: the text size setting changes it while the overview stays mounted
    const apply = (w: number) =>
      setFrame(
        calmFrameOf(w / (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16)),
      );
    apply(el.getBoundingClientRect().width);
    // a second, cheap re-read when the root's box changes size (it renders only when the answer changes)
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
  // no wrapper (another view): no step
  return el === null ? null : frame;
}

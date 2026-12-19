import { useEffect, useRef, useState } from 'react';

/**
 * The height of the map stage: what the window has left below the stage's top (the head stays above it), never below
 * `min` px. Measured, not guessed, because the head's height differs per window and module; the phone's bottom bar
 * is counted where it stands.
 */
export function useStageHeight(min: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number>();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      let scroller: HTMLElement | null = el.parentElement;
      while (scroller && !/(auto|scroll)/.test(getComputedStyle(scroller).overflowY))
        scroller = scroller.parentElement;
      const top = el.getBoundingClientRect().top + (scroller ? scroller.scrollTop : window.scrollY);
      // The page's own spacing below the stage (the frames' bottom padding and margins), so nothing scrolls.
      let below = 0;
      for (let a = el.parentElement; a; a = a.parentElement) {
        const cs = getComputedStyle(a);
        below += (parseFloat(cs.paddingBottom) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
        if (a === scroller) break;
        below += parseFloat(cs.marginBottom) || 0;
      }
      const bar = document.querySelector('[data-bottom-bar]')?.getBoundingClientRect();
      const bottom = Math.max(below, bar && bar.height > 0 ? bar.height + 8 : 8);
      const room = Math.floor(window.innerHeight - top - bottom);
      setHeight(Math.max(min, room));
    };
    measure();
    window.addEventListener('resize', measure);
    const head = document.querySelector('[data-testid="module-frame"]');
    const ro = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure);
    if (head) ro?.observe(head);
    return () => {
      window.removeEventListener('resize', measure);
      ro?.disconnect();
    };
  }, [min]);
  return { ref, height };
}

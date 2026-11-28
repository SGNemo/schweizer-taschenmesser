import { useLayoutEffect, useState, type RefObject } from 'react';

export interface Box {
  /** The element's size, px (0 before the first measurement). */
  w: number;
  h: number;
}

/**
 * The size of an element, measured before the first paint (layout effect) and again on every resize
 * (`ResizeObserver`), so a picture is drawn for its box from the start and does not jump. The same value keeps the
 * same object: a resize by less than a pixel draws nothing again.
 */
export function useBox(ref: RefObject<Element | null>, enabled = true): Box {
  const [box, setBox] = useState<Box>({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!enabled || !el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      const w = Math.round(r.width);
      const h = Math.round(r.height);
      setBox((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    measure();
    if (typeof ResizeObserver !== 'function') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, enabled]);
  return box;
}

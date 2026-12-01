import { useLayoutEffect, useState, type RefObject } from 'react';

export interface Box {
  /** The element's size, px (0 before the first measurement). */
  w: number;
  h: number;
}

/** The border box of a ResizeObserver entry (what `getBoundingClientRect` gives without transforms). */
function entrySize(entry: ResizeObserverEntry | undefined): { w: number; h: number } | undefined {
  if (!entry) return undefined;
  const b = entry.borderBoxSize?.[0];
  if (b) return { w: b.inlineSize, h: b.blockSize };
  return { w: entry.contentRect.width, h: entry.contentRect.height };
}

/**
 * The size of an element from its `ResizeObserver` entries: the first one arrives after the layout and before the
 * paint, so a picture is drawn for its box from the start and does not jump, and no measurement forces a layout of
 * the page while it is being built (a `getBoundingClientRect` here cost the ToDos page ~0.1 s at 4× CPU). Without
 * the observer (old WebViews) the element is measured once. The same value keeps the same object: a resize by less
 * than a pixel draws nothing again.
 */
export function useBox(ref: RefObject<Element | null>, enabled = true): Box {
  const [box, setBox] = useState<Box>({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!enabled || !el) return;
    const set = (size: { w: number; h: number }) => {
      const w = Math.round(size.w);
      const h = Math.round(size.h);
      setBox((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    };
    const measure = () => {
      const r = el.getBoundingClientRect();
      set({ w: r.width, h: r.height });
    };
    if (typeof ResizeObserver !== 'function') {
      measure();
      return;
    }
    const ro = new ResizeObserver((entries) => {
      const size = entrySize(entries?.find((e) => e.target === el) ?? entries?.[0]);
      if (size) set(size);
      else measure();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, enabled]);
  return box;
}

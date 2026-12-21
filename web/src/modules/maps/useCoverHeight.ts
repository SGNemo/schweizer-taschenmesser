import { useLayoutEffect, useRef, useState } from 'react';

/**
 * The phone's bottom sheet over the map: its head (grip, cards, the switch) always shows, the list below it only while
 * the sheet is up. Its height is measured so the map's credit and messages stay above it.
 */
export function useCoverHeight<T extends HTMLElement = HTMLDivElement>(present: boolean) {
  const ref = useRef<T>(null);
  const [cover, setCover] = useState(0);
  // Measured before paint, so a focus centred against the sheet does not jump a frame later; `present` says whether
  // the element is there (it comes and goes with the window's width, the card with the choice).
  useLayoutEffect(() => {
    const el = ref.current;
    if (!present || !el) return;
    const measure = () => setCover(el.offsetHeight);
    measure();
    const ro = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure);
    ro?.observe(el);
    return () => {
      ro?.disconnect();
      setCover(0);
    };
  }, [present]);
  return { ref, cover };
}

import { useEffect, useState, type RefObject } from 'react';

/** How far before the viewport a picture starts to draw (CONCEPT-KIT §6). */
export const NEAR_MARGIN = '200px';

/**
 * True while the element is in or near the viewport (IntersectionObserver, 200 px margin). Without the observer
 * (old WebViews, tests) it counts as near.
 */
export function useNear(ref: RefObject<Element | null>, enabled = true): boolean {
  const [near, setNear] = useState(() => typeof IntersectionObserver !== 'function');
  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el || typeof IntersectionObserver !== 'function') return;
    const io = new IntersectionObserver(
      (entries) => setNear(entries.some((e) => e.isIntersecting)),
      { rootMargin: NEAR_MARGIN },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ref, enabled]);
  return near;
}

import { useLayoutEffect, useRef, useState } from 'react';

type Box = { left: number; top: number; right: number; bottom: number };
const NO_BOXES: readonly Box[] = [];

/**
 * Where the things floating on the map lie (every `[data-map-cover]` in the map area: the search, its notes,
 * "Hier erweitern", "Karte zeigen"), in map px, measured before paint and on every resize: the map draws no pin under
 * them. `key` names what can add, drop or move one; it re-measures then, not on every frame.
 */
export function useCovers(key: string) {
  const ref = useRef<HTMLDivElement>(null);
  const [boxes, setBoxes] = useState<readonly Box[]>(NO_BOXES);
  useLayoutEffect(() => {
    const area = ref.current;
    if (!area) return;
    const measure = () => {
      const a = area.getBoundingClientRect();
      const next = [...area.querySelectorAll<HTMLElement>('[data-map-cover]')]
        .map((el) => {
          const r = el.getBoundingClientRect();
          return {
            left: r.left - a.left,
            top: r.top - a.top,
            right: r.right - a.left,
            bottom: r.bottom - a.top,
          };
        })
        .filter((b) => b.right > b.left && b.bottom > b.top);
      setBoxes((prev) =>
        prev.length === next.length &&
        prev.every(
          (b, i) =>
            b.left === next[i]!.left &&
            b.top === next[i]!.top &&
            b.right === next[i]!.right &&
            b.bottom === next[i]!.bottom,
        )
          ? prev
          : next,
      );
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(area);
    area.querySelectorAll('[data-map-cover]').forEach((el) => ro.observe(el));
    return () => ro.disconnect();
  }, [key]);
  return { ref, boxes };
}

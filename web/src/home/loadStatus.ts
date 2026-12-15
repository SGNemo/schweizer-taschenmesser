import { useEffect, useState } from 'react';

/** How long the overview's cards may wait after the grid mounted before it says they load: a fast start says nothing. */
export const LOAD_ANNOUNCE_MS = 1000;

/** A card that still waits: held in its step, released still loading, or a placeholder of the next step. */
const WAITING = ':scope > :is([data-wait], [data-loading], [data-placeholder])';

/** `quiet`: nothing said (yet, or a fast start); `loading` / `loaded`: what the overview's one status says. */
export type LoadPhase = 'quiet' | 'loading' | 'loaded';

/**
 * The overview's one polite status (WCAG 4.1.3, P5c): when cards of `grid` still wait `LOAD_ANNOUNCE_MS` after it
 * mounted, `loading`; once no card waits any more, `loaded`, and that stays. A start that is built up within the delay
 * stays `quiet` for good: one message at most, never one per card (`FOCUS-GUIDELINES.md`, calm wording). The marks are
 * the build-up's own (`masonry.ts`); this only reads attributes, no layout.
 */
export function useLoadStatus(grid: HTMLElement | null): LoadPhase {
  const [phase, setPhase] = useState<LoadPhase>('quiet');
  // decided: a fast start (quiet for good) or the loaded message
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (!grid || done) return;
    const waits = () => grid.querySelector(WAITING) !== null;
    if (phase === 'quiet') {
      const timer = window.setTimeout(() => {
        if (waits()) setPhase('loading');
        else setDone(true);
      }, LOAD_ANNOUNCE_MS);
      return () => window.clearTimeout(timer);
    }
    const check = () => {
      if (waits()) return;
      setPhase('loaded');
      setDone(true);
    };
    const watch = new MutationObserver(check);
    watch.observe(grid, {
      childList: true,
      subtree: true,
      attributeFilter: ['data-wait', 'data-loading', 'data-placeholder'],
    });
    check();
    return () => watch.disconnect();
  }, [grid, phase, done]);
  return phase;
}

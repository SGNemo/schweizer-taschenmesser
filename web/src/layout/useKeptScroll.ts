import { useEffect, useLayoutEffect, useRef } from 'react';

/**
 * The overview's own scroll position, for the overview the shell keeps mounted but hidden while a module is open
 * (`<Activity>` in `AppShell.tsx`). The page scrolls in `main` on the desktop and in the document on a phone
 * (`AppShell.module.css`); a module page leaves that scroller where it scrolled to, so the overview, shown again with
 * its full height at once, would open at the module's offset. It opens where the person left it instead.
 */
export function useKeptScroll(shown: boolean): void {
  const kept = useRef<{ inMain: boolean; top: number } | null>(null);
  // Set before the paint of the commit that hides the overview: the scroll event a shorter module page causes then
  // (the browser clamps the offset) must not overwrite the overview's position.
  const shownRef = useRef(shown);
  useLayoutEffect(() => {
    const back = shown && !shownRef.current;
    shownRef.current = shown;
    if (!back) return;
    // Back from a module: where the overview was, or its top when it was never scrolled.
    const at = kept.current;
    const main = document.getElementById('main');
    const doc = document.scrollingElement;
    for (const [el, inMain] of [
      [main, true],
      [doc, false],
    ] as const) {
      const top = !at ? 0 : at.inMain === inMain ? at.top : undefined;
      if (el && top !== undefined && el.scrollTop !== top) el.scrollTop = top;
    }
  }, [shown]);

  useEffect(() => {
    if (!shown) return;
    const main = document.getElementById('main');
    const onScroll = (e: Event) => {
      if (!shownRef.current) return;
      if (main && e.target === main) kept.current = { inMain: true, top: main.scrollTop };
      else if (e.target === document)
        kept.current = { inMain: false, top: document.scrollingElement?.scrollTop ?? 0 };
    };
    // Capture: a scroll in `main` does not bubble to the document.
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    return () => document.removeEventListener('scroll', onScroll, { capture: true });
  }, [shown]);
}

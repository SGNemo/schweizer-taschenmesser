import { useLayoutEffect } from 'react';

/**
 * A mark on the content area (`#main`) or the document root that a page sets while it is mounted and shown: the
 * shell's CSS keys on the attribute instead of `:has()` over the page (resize phase 2, package 4: a `:has()` whose
 * argument lies in the page is re-checked on DOM changes far from it). A layout effect, so the mark comes and goes in
 * the commit that shows or hides the page; the kept overview (`layout/KeptOverview.tsx`, `<Activity>`) drops its
 * effects while hidden, so a hidden page never marks the page in front of it. `undefined` sets nothing.
 */
export function usePageMark(
  name: `data-${string}`,
  value: string | undefined,
  on: 'main' | 'root' = 'main',
): void {
  useLayoutEffect(() => {
    if (value === undefined) return;
    const el = on === 'root' ? document.documentElement : document.getElementById('main');
    if (!el) return;
    el.setAttribute(name, value);
    return () => {
      // Another page may have set its own value in the same commit (its effect ran after this one was set up).
      if (el.getAttribute(name) === value) el.removeAttribute(name);
    };
  }, [name, value, on]);
}

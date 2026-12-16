import { createContext, useContext, useLayoutEffect } from 'react';

/**
 * Lets the container around a widget learn that the widget shows only its empty state (the overview draws such a card
 * as one slim row, `home/Home.tsx`). The container provides a function that counts one report and returns its
 * withdrawal; without a provider (a widget anywhere else) nothing happens. Widgets never use it themselves: the shared
 * empty states (`WidgetBody`, `WidgetList`) report.
 */
export const WidgetEmptyReport = createContext<(() => () => void) | null>(null);

/** Reports the empty state while `on` (from its layout effect, so the container changes before the paint). */
export function useReportEmpty(on: boolean): void {
  const report = useContext(WidgetEmptyReport);
  useLayoutEffect(() => {
    if (!on || !report) return;
    return report();
  }, [on, report]);
}

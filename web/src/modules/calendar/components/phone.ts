import { usePageWidthAtLeast } from '@/ui/pageWidth';

/**
 * From this page width the calendar is the PC calendar: month cells name their entries as lines, the toolbar holds
 * every view and the calendar chips. Below it the phone layout applies (QA 8 K1: three views, whole day cells, the
 * week strip). One switch for the module, so the two layouts never disagree.
 */
export const MONTH_CHIPS_REM = 40;

/**
 * True while the page container is narrower than `MONTH_CHIPS_REM`. Before the container is measured (first paint,
 * jsdom) the answer is false: today's PC behaviour.
 */
export function useCalendarPhone(): boolean {
  return usePageWidthAtLeast(MONTH_CHIPS_REM) === false;
}

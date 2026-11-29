/**
 * The view of "Noch frei" (Heute · Woche · bis ‹horizon›), shared by the card "Geld" and the finance page: one device-local
 * key (`_meta` `finance.freeView`), one figure per view, both read from the one `free.ts` result.
 */
import { useLiveQuery } from 'dexie-react-hooks';
import { getMeta, setMeta } from '@/core/db/metaKv';
import type { FreeResult } from './free';

export const FREE_VIEW_KEY = 'finance.freeView';
export type FreeView = 'today' | 'week' | 'until';

/** The stored view; `today` until one is chosen. */
export function useFreeView(): FreeView {
  return useLiveQuery(() => getMeta<FreeView>(FREE_VIEW_KEY), []) ?? 'today';
}

export const setFreeView = (view: FreeView): Promise<void> => setMeta(FREE_VIEW_KEY, view);

/** The figure the view shows; while the income is waiting, what is still there (never below 0). */
export function freeFigure(free: FreeResult, view: FreeView): number {
  if (free.state === 'waiting') return free.stillThereMinor ?? 0;
  return view === 'today' ? free.todayMinor : view === 'week' ? free.weekMinor : free.freeMinor;
}

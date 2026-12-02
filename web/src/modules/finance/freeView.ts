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

/** The figure the view shows, never below 0; while the income is waiting, what is still there. */
export function freeFigure(free: FreeResult, view: FreeView): number {
  if (free.state === 'waiting') return free.stillThereMinor ?? 0;
  return view === 'today'
    ? free.todayMinor
    : view === 'week'
      ? free.weekMinor
      : Math.max(0, free.freeMinor);
}

/**
 * What the view went past 0 (cents, ≥ 0): the figure says "12,90 € über" instead of a clamped 0,00 € (QA 7 G2). Only
 * `belowZero` is a real overdraft (more planned than there); today's or the week's share used up is calm.
 */
export function freeOver(free: FreeResult, view: FreeView): number {
  if (free.state === 'waiting' || free.state === 'noAccount') return 0;
  return view === 'today'
    ? free.todayOverMinor
    : view === 'week'
      ? free.weekOverMinor
      : Math.max(0, -free.freeMinor);
}

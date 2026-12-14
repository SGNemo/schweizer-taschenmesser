import { toDateString } from '@/core/time/now';

/**
 * The moment a thing was done on `day`, for `PlanDone.doneAt` (living scenes, package 3: the way's cairn): the ticked
 * row's own time (`completedAt`, else the envelope's `updatedAt`) when it falls on that local day; else nothing (the
 * row was edited on another day – the cairn then gets a place by the list's order).
 */
export function doneAtOn(ms: number | undefined, day: string): number | undefined {
  return typeof ms === 'number' && Number.isFinite(ms) && toDateString(new Date(ms)) === day
    ? ms
    : undefined;
}

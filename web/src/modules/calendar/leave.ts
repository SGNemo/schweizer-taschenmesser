/** „Losgehen“: the pure rule lives in `core/time/leave.ts` (the ToDos' „Heute“ card and the cockpit read it too). */
export * from '@/core/time/leave';

/** Travel times offered in the appointment editor (minutes). */
export const TRAVEL_OPTIONS = [5, 10, 15, 20, 30, 45, 60, 90, 120] as const;

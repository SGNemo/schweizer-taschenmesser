import { useLiveQuery } from 'dexie-react-hooks';
import { useNow } from '@/core/focus/useNow';
import { toDateString } from '@/core/time/now';
import type { LakeVars } from '@/ui/scene/spots/lake';
import { dayPlan, type PickTask } from './next';
import { taskRepo } from './repo';

/** The most boats the lake shows; the eighth thing changes nothing in the picture (the text names the number). */
export const LAKE_MAX = 7;
/** The most ticks the fallback sign shows ("3" = three or more). */
export const TICKS_MAX = 3;

/**
 * The lake's vars (living scenes, package 6; modules/todos.md "Variables"): `doneToday` of `dayPlan()` – top-level
 * ToDos ticked today, sub-tasks do not count – capped at seven boats, and the same count for the sign, capped at
 * three. Only a number: nothing that is open, waiting or overdue reaches the picture. A new day starts at 0.
 */
export function lakeVars(tasks: readonly PickTask[], day: string): LakeVars {
  const n = dayPlan(tasks, day, 0).doneToday;
  return { done: Math.min(LAKE_MAX, n), sign: Math.min(TICKS_MAX, n) };
}

/** The picture hook of `todos:open` (`picture.vars`): `undefined` while the ToDos load. */
export default function useLakeVars(): LakeVars | undefined {
  // the date as a state, once a minute: the count starts again at midnight with the date, not while one looks
  const day = toDateString(new Date(useNow(60_000)));
  const tasks = useLiveQuery(() => taskRepo.active().toArray(), []);
  return tasks ? lakeVars(tasks, day) : undefined;
}

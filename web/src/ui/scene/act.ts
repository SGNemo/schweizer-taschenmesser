/**
 * The user's own act (CONCEPT-KIT §6): a module calls `markAct(moduleId)` right after the user's tick, add or
 * complete has been written (after the repo write resolves, never before a confirmation, never from a timer, a sync or
 * a load). Only a change of the vars that follows such a mark within
 * `ACT_WINDOW_MS` may celebrate; a change by time alone (midnight, a new day) or from another device does not.
 */
export const ACT_WINDOW_MS = 3000;

const acts = new Map<string, number>();

/** UI timing, not logic: the device clock is right here (`core/time/now` is for dates the app reasons about). */
const clock = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export function markAct(moduleId: string): void {
  acts.set(moduleId, clock());
}

/** True while one of these modules was acted on within the window. */
export function actedRecently(moduleIds: readonly string[]): boolean {
  const t = clock();
  return moduleIds.some((id) => {
    const at = acts.get(id);
    return at !== undefined && t - at <= ACT_WINDOW_MS;
  });
}

/** For tests. */
export function resetActs(): void {
  acts.clear();
}

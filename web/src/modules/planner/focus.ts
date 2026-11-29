/**
 * „Fokus starten“ from a session of the plan (CONCEPT §7): the focus round of `core/focus` with the
 * session's minutes – not the ToDo's whole estimate – in the day room at the row (package 1b; the old focus screen
 * `/planner/focus/:item` redirects there). No ToDo import: done goes through the contract.
 */
import { onFocusStart } from '@/core/focus/music';
import { MAX_SESSION_MS, startSession } from '@/core/focus/session';
import { getFocusSession, saveFocusSession } from '@/core/focus/state';
import { now } from '@/core/time/now';

/** A unit (`<module>:<id>#<k>`) as its thing's key and its part. */
export function splitUnit(unitId: string): { key: string; part: number } {
  const at = unitId.lastIndexOf('#');
  if (at < 0) return { key: unitId, part: 0 };
  const part = Number(unitId.slice(at + 1));
  return { key: unitId.slice(0, at), part: Number.isInteger(part) && part >= 0 ? part : 0 };
}

/**
 * The round of a unit in today's day room (planner day room, package 1b): `/planner?item=<key>&part=<k>&run=1` –
 * `modeOf` lays it on today's room; `run` is read once and starts or shows the round at the row. Stored as the round's
 * `path`, so the global round indicator and the time-up toast lead into the room.
 */
export const planFocusPath = (unitId: string): string => {
  const { key, part } = splitUnit(unitId);
  const q = new URLSearchParams({ item: key, ...(part ? { part: String(part) } : {}), run: '1' });
  return `/planner?${q.toString()}`;
};

/** The old focus screen's address (`/planner/focus/:item`, still registered: it redirects to `planFocusPath`). */
export const oldFocusPath = (unitId: string): string =>
  `/planner/focus/${encodeURIComponent(unitId)}`;

/** Minutes of a round: the session's own length, at least 5, at most the longest round. */
export const planFocusMinutes = (minutes: number): number =>
  Math.min(Math.max(5, Math.round(minutes)), MAX_SESSION_MS / 60_000);

/**
 * Starts the round for a unit. A round for something else is only replaced with `replace` (the focus
 * screen asks first); returns false when it kept the running one.
 */
export async function beginPlanFocus(
  unit: { unitId: string; title: string; minutes: number },
  opts: { replace?: boolean } = {},
): Promise<boolean> {
  const running = await getFocusSession();
  if (running && running.taskId !== unit.unitId && !opts.replace) return false;
  if (running?.taskId === unit.unitId) return true;
  await saveFocusSession(
    startSession(
      { id: unit.unitId, title: unit.title },
      planFocusMinutes(unit.minutes),
      now(),
      planFocusPath(unit.unitId),
    ),
  );
  void onFocusStart();
  return true;
}

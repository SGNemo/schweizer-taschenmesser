import { useLiveQuery } from 'dexie-react-hooks';
import { today } from '@/core/time/dates';
import {
  BUD,
  growthOf,
  HALF,
  OPEN,
  type BloomState,
  type GardenVars,
  type Growth,
} from '@/ui/scene/spots/garden';
import { dayState, isScheduled } from './logic';
import { entryRepo, goalRepo } from './repo';
import type { Entry, Goal } from './schema';

/**
 * The garden's variables (living scenes, package 4; docs/design/living-scenes/modules/habits.md). One plant per goal
 * scheduled today, in the order of the page's tab "Heute"; its bloom is today's state, its size the highest growth step
 * the goal ever reached on this device. No name, number or unit leaves this file: the vars hold flags and small numbers.
 */

type G = Pick<Goal, 'kind' | 'target' | 'period' | 'weekdays' | 'weeklyTimes'> & {
  id: string;
  archived?: boolean;
};
type E = Pick<Entry, 'goalId' | 'date' | 'count' | 'skipped'>;

/** Device-local: goal id → the highest growth step seen (it never steps back, rule 3). */
export const GROWTH_KEY = 'tm-garden-growth';

const bloomOf = (goal: G, entry: E | undefined, day: string): BloomState => {
  const s = dayState(goal, entry, day);
  return s === 'done' ? OPEN : s === 'partial' ? HALF : BUD;
};

/**
 * Pure: the vars for `day`. `goals` are the active goals in the user's order (archived ones are left out here),
 * `entries` today's entries, `growth` the step per goal id (already the highest ever seen).
 * - goals scheduled today: one plant each, the lantern when all are done;
 * - goals, none scheduled today (a free day): the plants of all of them as closed buds;
 * - no goal: the empty bed.
 */
export function gardenVars(
  goals: readonly G[],
  entries: readonly E[],
  day: string,
  growth: ReadonlyMap<string, Growth>,
): GardenVars {
  const active = goals.filter((g) => !g.archived);
  const planned = active.filter((g) => isScheduled(g, day));
  const byGoal = new Map(entries.filter((e) => e.date === day).map((e) => [e.goalId, e]));
  if (planned.length === 0)
    return {
      plants: active.map((g) => ({ state: BUD, growth: growth.get(g.id) ?? 0 })),
      allDone: false,
      sign: [0, 0],
    };
  const plants = planned.map((g) => ({
    state: bloomOf(g, byGoal.get(g.id), day),
    growth: growth.get(g.id) ?? 0,
  }));
  const done = plants.filter((p) => p.state === OPEN).length;
  return { plants, allDone: done === plants.length, sign: [done, plants.length] };
}

/**
 * Pure: the steps to draw from the stored ones and the days each goal was touched – the higher of both, so raising a
 * target, un-ticking or deleting a day never shrinks a plant. `changed` says whether the store must be written.
 */
export function keepGrowth(
  stored: Readonly<Record<string, number>>,
  days: ReadonlyMap<string, number>,
): { steps: Map<string, Growth>; changed: boolean } {
  const steps = new Map<string, Growth>();
  let changed = false;
  for (const [id, n] of days) {
    const before = clampStep(stored[id]);
    const now = growthOf(n);
    if (now > before) changed = true;
    steps.set(id, Math.max(before, now) as Growth);
  }
  return { steps, changed };
}

const clampStep = (v: unknown): Growth =>
  typeof v === 'number' && Number.isFinite(v)
    ? (Math.max(0, Math.min(3, Math.floor(v))) as Growth)
    : 0;

export function readGrowth(): Record<string, number> {
  try {
    const raw = localStorage.getItem(GROWTH_KEY);
    const v: unknown = raw ? JSON.parse(raw) : {};
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, number>) : {};
  } catch {
    return {};
  }
}

function writeGrowth(stored: Record<string, number>, steps: ReadonlyMap<string, Growth>): void {
  const next = { ...stored };
  for (const [id, s] of steps) next[id] = Math.max(clampStep(next[id]), s);
  try {
    localStorage.setItem(GROWTH_KEY, JSON.stringify(next));
  } catch {
    // blocked storage: the steps still come from the counts, only the memory of a higher one is lost
  }
}

/** Days before `day` with an entry of `count ≥ 1`, per goal – counted once per day (one indexed query per goal). */
const pastDays = new Map<string, number>();
let pastFor = '';

async function daysTouched(goalIds: readonly string[], day: string): Promise<Map<string, number>> {
  if (pastFor !== day) {
    pastDays.clear();
    pastFor = day;
  }
  const out = new Map<string, number>();
  await Promise.all(
    goalIds.map(async (id) => {
      let n = pastDays.get(id);
      if (n === undefined) {
        n = await entryRepo.table
          .where('goalId')
          .equals(id)
          .filter((e) => !e.deletedAt && e.date < day && (e.count ?? 0) >= 1)
          .count();
        if (pastFor === day) pastDays.set(id, n);
      }
      out.set(id, n);
    }),
  );
  return out;
}

/** For tests: forget the counts of the day. */
export function resetGardenCache(): void {
  pastDays.clear();
  pastFor = '';
}

/** Reads the goals, today's entries and the growth, and gives the garden's vars (`undefined` while loading). */
export async function loadGarden(day: string): Promise<GardenVars> {
  const goals = (await goalRepo.active().sortBy('order')).filter((g) => !g.archived);
  const todays = (await Promise.all(goals.map((g) => entryRepo.get(`${g.id}:${day}`)))).flatMap(
    (e) => (e ? [e] : []),
  );
  const days = await daysTouched(
    goals.map((g) => g.id),
    day,
  );
  // today counts as soon as it is ticked
  for (const e of todays)
    if ((e.count ?? 0) >= 1) days.set(e.goalId, (days.get(e.goalId) ?? 0) + 1);
  const stored = readGrowth();
  const { steps, changed } = keepGrowth(stored, days);
  if (changed) writeGrowth(stored, steps);
  return gardenVars(goals, todays, day, steps);
}

/**
 * The picture's hook (`picture.vars` of the widget `today`): `undefined` while loading, `null` (no picture) unless
 * every goal of the day is done – as the ToDo card's lake (QA round 7: beside a list only when nothing is open).
 */
export default function useGardenVars(): GardenVars | null | undefined {
  const day = today();
  const vars = useLiveQuery(() => loadGarden(day), [day]);
  return vars === undefined ? undefined : vars.allDone ? vars : null;
}

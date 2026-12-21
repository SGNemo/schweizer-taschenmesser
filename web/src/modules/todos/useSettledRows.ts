import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Stored } from '@/core/db/types';
import { usePlanMarks } from '@/core/entitylinks/PlanMark';
import { planFacts } from '@/core/entitylinks/planRow';
import { planStateOf, type PlanState } from './planState';
import type { Task } from './schema';

type StoredTask = Stored<Task>;

/** Z6: the longest the list waits for its rows' last pieces (plan marks, people) before it shows anyway; on a slow
 * phone (4×) they come after about 3.5 s. The same wait as a module page's loading card (PAGE_SLOW_MS). */
const SETTLE_CAP_MS = 4_000;

interface Inputs {
  tasks: StoredTask[] | undefined;
  /** Everything else a row says (lists, settings, module states, people): `undefined` while it loads. */
  loaded: readonly unknown[];
  plannerOn: boolean;
  day: string;
}

/**
 * The planner's facts and marks of the open top-level tasks, and whether the rows can be drawn yet (Z6): everything
 * below the day's card waits until what a row says is read, so the rows arrive once at their final height.
 */
export function useSettledRows({ tasks, loaded, plannerOn, day }: Inputs) {
  // „fest“ and „Nicht planen“ live in the planner: read from its rows like the „Im Plan“ entries of other modules.
  const openIds = useMemo(
    () =>
      (tasks ?? [])
        .filter((x) => !x.done && !x.someday && !x.parentId)
        .map((x) => x.id)
        .sort()
        .join(','),
    [tasks],
  );
  const facts = useLiveQuery(
    () => (plannerOn ? planFacts('todos', openIds ? openIds.split(',') : []) : undefined),
    [plannerOn, openIds],
  );
  // The mark „Im Plan · Mi“ of every open top-level task, read from the planner in one go (package 10b).
  const markThings = useMemo(
    () => (openIds ? openIds.split(',').map((id) => ({ id })) : []),
    [openIds],
  );
  const marks = usePlanMarks('todos', markThings);
  // Z6: everything below the day's card waits until what a row says is read (lists, people, the plan's marks,
  // the page's settings), so the rows arrive once at their final height instead of growing under the reader. A
  // query that never answers holds nothing back for long (SETTLE_CAP_MS).
  // Both plan queries keep their last answer while the open ids change (the first one is for no task at all):
  // an answer counts once it is not the one from before the ids last changed.
  // (Kept in state and adjusted while rendering, like `selecting` in the page.)
  const [plan, setPlan] = useState<{
    ids: string;
    facts: unknown;
    marks: unknown;
    staleFacts: unknown;
    staleMarks: unknown;
  }>({ ids: '', facts: undefined, marks: undefined, staleFacts: undefined, staleMarks: undefined });
  let seen = plan;
  if (plan.ids !== openIds || plan.facts !== facts || plan.marks !== marks) {
    seen =
      plan.ids !== openIds
        ? { ids: openIds, facts, marks, staleFacts: plan.facts, staleMarks: plan.marks }
        : { ...plan, facts, marks };
    setPlan(seen);
  }
  const factsFresh = facts !== undefined && facts !== seen.staleFacts;
  const marksFresh = marks !== undefined && marks !== seen.staleMarks;
  const settledNow =
    tasks !== undefined &&
    loaded.every((x) => x !== undefined) &&
    (!plannerOn || (factsFresh && marksFresh));
  const [waitedOut, setWaitedOut] = useState(false);
  useEffect(() => {
    if (settledNow) return;
    const id = setTimeout(() => setWaitedOut(true), SETTLE_CAP_MS);
    return () => clearTimeout(id);
  }, [settledNow]);
  // Once shown, the list stays (a later re-read, e.g. a new task id for the marks, never hides it again).
  const [shown, setShown] = useState(false);
  const settled = shown || settledNow || waitedOut;
  if (settled && !shown) setShown(true);
  // read when the "added" check fires, not when the task was added (the list may come in between)
  const settledRef = useRef(settled);
  useEffect(() => {
    settledRef.current = settled;
  });
  const planOf = useMemo(
    () =>
      (x: StoredTask): PlanState =>
        // While „fest“ / „Nicht planen“ load, no mark yet (a „Nicht planen“ never flashes as „noch nicht im Plan“).
        plannerOn && facts ? planStateOf(x, day, facts.get(x.id)) : { kind: 'none' },
    [plannerOn, day, facts],
  );
  return { marks, settled, settledRef, planOf };
}

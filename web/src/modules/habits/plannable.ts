/**
 * Habits as a source of the planner.
 *
 * - Blocks (planner hub S4, concept H1): a daily goal with „Zeit im Plan freihalten“ keeps its minutes free on each of its
 *   scheduled days. Archived goals, weekly goals („3× pro Woche“: no day to put them on) and rest days never block.
 * - Turns (planner day room 2b, CONCEPT §3 „Habits join“): a goal switched on for the plan (`planner === true`, off by
 *   default) lists one `recurring` turn per scheduled day (`<id>:<date>`) and a weekly goal one turn on today
 *   (`<id>:w<monday>`) while this week's count is short. Ticked only on today (`onDone` refuses another day), never
 *   moved, locked or started as a focus round – the planner offers none of it for habits. A turn done today is listed
 *   `done` for the routines group's count. Never a count of days, never a streak.
 */
import { doneAtOn } from '@/core/plan/doneAt';
import { notDeleted } from '@/core/db/repo';
import type { PlanBlock, PlannableSource } from '@/core/modules/types';
import { addDaysStr, startOfWeekStr } from '@/core/time/dates';
import { today } from '@/core/time/now';
import { getWeekStart } from '@/core/settings/core';
import { dailyTarget, dayState, goalTurns, isScheduled, weekPart } from './logic';
import { bump, entryId, entryRepo, goalRepo, setEntry } from './repo';
import type { Entry, Goal } from './schema';

type GoalLike = Pick<
  Goal,
  'name' | 'kind' | 'target' | 'period' | 'weekdays' | 'weeklyTimes' | 'minutes' | 'archived'
> & { id: string; planner?: boolean };

/** The blocks of the days `today` … `until` (pure). Id `<goalId>:<date>`, like the day's entry. */
export function goalBlocks(
  goals: readonly GoalLike[],
  entries: readonly Pick<Entry, 'goalId' | 'date' | 'skipped'>[],
  today: string,
  until: string,
): PlanBlock[] {
  const rest = new Set(entries.filter((e) => e.skipped).map((e) => `${e.goalId}:${e.date}`));
  const out: PlanBlock[] = [];
  for (let date = today; date <= until; date = addDaysStr(date, 1))
    for (const g of goals) {
      if (g.archived || g.period !== 'day' || !g.minutes) continue;
      if (!isScheduled(g, date) || rest.has(`${g.id}:${date}`)) continue;
      out.push({ date, id: `${g.id}:${date}`, label: g.name, min: g.minutes });
    }
  return out;
}

/** `<goalId>:<date>` or `<goalId>:w<monday>` → its parts (split at the last colon). */
const split = (key: string): { id: string; part: string } => {
  const at = key.lastIndexOf(':');
  return { id: key.slice(0, at), part: key.slice(at + 1) };
};

const source: PlannableSource = {
  async list(ctx) {
    const goals = (await goalRepo.active().toArray()).filter(
      (g) => g.planner === true && !g.archived,
    );
    if (goals.length === 0) return [];
    // The weekly turn needs this week's entries; the daily ones those of the horizon.
    const weekStart = await getWeekStart();
    const from = startOfWeekStr(ctx.today, weekStart);
    const entries = (
      await entryRepo.table.where('date').between(from, ctx.until, true, true).toArray()
    ).filter(notDeleted);
    return goalTurns(goals, entries, ctx.today, ctx.until, weekStart);
  },
  async blocks(ctx) {
    const goals = (await goalRepo.active().toArray()).filter((g) => (g.minutes ?? 0) > 0);
    if (goals.length === 0) return [];
    const entries = (
      await entryRepo.table.where('date').between(ctx.today, ctx.until, true, true).toArray()
    ).filter(notDeleted);
    return goalBlocks(goals, entries, ctx.today, ctx.until);
  },
  /**
   * Ticked from the plan – only today's turn (a weekly one: only this week's). Writes today's entry through the habit's
   * own repo: raised to the day's target (a count goal keeps a higher count); an entry already there leaves it as it is.
   * The planner's action records the write, so its undo restores exactly the state before (no entry, or the count).
   */
  async onDone(key) {
    const { id, part } = split(key);
    const now = today();
    if (part.startsWith('w') ? part !== weekPart(now, await getWeekStart()) : part !== now) return;
    const goal = await goalRepo.get(id);
    if (!goal || !notDeleted(goal) || goal.archived) return;
    const target = dailyTarget(goal);
    const entry = await entryRepo.get(`${id}:${now}`);
    if (entry && notDeleted(entry) && (entry.count ?? 0) >= target) return;
    await setEntry(id, now, { count: target, skipped: undefined });
  },
  /**
   * „Geschafft“ (planner day room 5): the goals in the plan whose target `day` reached (`<id>:<day>`). No `onReopen`: an
   * entry may hold a count or a note the person entered.
   */
  async listDone(day) {
    const goals = (await goalRepo.active().toArray()).filter(
      (g) => g.planner === true && !g.archived,
    );
    if (goals.length === 0) return [];
    const entries = (await entryRepo.table.where('date').equals(day).toArray()).filter(notDeleted);
    const byGoal = new Map(entries.map((e) => [e.goalId, e]));
    return goals
      .filter((g) => dayState(g, byGoal.get(g.id), day) === 'done')
      .map((g) => {
        // the way's cairn (living scenes, package 3): the day's entry row's own time, when it is of that day
        const at = doneAtOn(byGoal.get(g.id)?.updatedAt, day);
        return {
          key: `${g.id}:${day}`,
          entityId: g.id,
          title: g.name,
          ...(at !== undefined ? { doneAt: at } : {}),
        };
      });
  },
  /**
   * The card „Heute“'s group „Gewohnheiten“ (QA round 7 H3): every goal scheduled on `day`, open ones first, as chips –
   * „+1“ for a count goal, „Erledigt“ for a yes/no goal; a goal reached today stays as a calm chip. No count, no percent.
   */
  async todayRows(day) {
    const goals = (await goalRepo.active().sortBy('order')).filter(
      (g) => !g.archived && isScheduled(g, day),
    );
    const rows = await Promise.all(
      goals.map(async (g) => {
        const entry = await entryRepo.get(entryId(g.id, day));
        const done = dayState(g, entry && notDeleted(entry) ? entry : undefined, day) === 'done';
        return {
          id: g.id,
          group: 'habits' as const,
          title: g.name,
          tap: g.kind === 'count' ? ('plus' as const) : ('mark' as const),
          ...(done ? { done: true } : {}),
          to: `/habits?open=${encodeURIComponent(g.id)}`,
        };
      }),
    );
    return [...rows.filter((r) => !r.done), ...rows.filter((r) => r.done)];
  },
  /** The chip's tap on `day`: „+1“ on a count goal, „Erledigt“ on a yes/no goal; a goal reached meanwhile writes nothing. */
  async onTodayTap(id, day) {
    const goal = await goalRepo.get(id);
    if (!goal || !notDeleted(goal) || goal.archived) return;
    const entry = await entryRepo.get(entryId(id, day));
    if (dayState(goal, entry && notDeleted(entry) ? entry : undefined, day) === 'done') return;
    if (goal.kind === 'count') await bump(id, day, 1);
    else await setEntry(id, day, { count: 1, skipped: undefined });
  },
  async onShowInPlan(id, show) {
    const g = await goalRepo.get(id);
    if (g && notDeleted(g) && (g.planner === true) !== show)
      await goalRepo.update(id, { planner: show || undefined });
  },
  async planSwitches() {
    const goals = (await goalRepo.active().toArray()).filter((g) => !g.archived);
    return goals
      .map((g) => ({
        entityId: g.id,
        title: g.name,
        shown: g.planner === true,
        daily: g.period === 'day' && !(g.weekdays?.length && g.weekdays.length < 7),
      }))
      .sort((a, b) => a.title.localeCompare(b.title));
  },
};

export default source;

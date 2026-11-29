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
import { notDeleted } from '@/core/db/repo';
import type { PlanBlock, PlannableItem, PlannableSource } from '@/core/modules/types';
import { addDaysStr, startOfWeekStr } from '@/core/time/dates';
import { today } from '@/core/time/now';
import { byDate, dailyTarget, dayState, isScheduled, weekDone } from './logic';
import { entryRepo, goalRepo, setEntry } from './repo';
import type { Entry, Goal } from './schema';
import { t } from '@/strings';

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

/** The weekly turn's key part: `w` and this week's Monday. */
const weekPart = (date: string): string => `w${startOfWeekStr(date, 1)}`;

/**
 * The turns of the goals switched on for the plan, `today` … `until` (pure). A daily goal: one per scheduled day that
 * is no rest day, done only on today; minutes only when the goal keeps no block (the block keeps them). A weekly goal:
 * one on today while this week's count is short, or done once today's entry is there.
 */
export function goalTurns(
  goals: readonly GoalLike[],
  entries: readonly Pick<Entry, 'goalId' | 'date' | 'count' | 'skipped'>[],
  day: string,
  until: string,
): PlannableItem[] {
  const out: PlannableItem[] = [];
  for (const g of goals) {
    if (g.archived || g.planner !== true) continue;
    const map = byDate(entries, g.id);
    const base = {
      entityId: g.id,
      kind: 'habit',
      title: g.name,
      to: `/habits?open=${encodeURIComponent(g.id)}`,
      recurring: true as const,
    };
    if (g.period === 'week') {
      const doneToday = dayState(g, map.get(day), day) === 'done';
      // Reached before today: the turn leaves for the rest of the week (reached today: done today, counted).
      if (!doneToday && weekDone(g, map, day).done >= (g.weeklyTimes ?? 3)) continue;
      const week = weekDone(g, map, day);
      out.push({
        ...base,
        id: `${g.id}:${weekPart(day)}`,
        day,
        // G5 „{m} von {n}“: this week's count, shown in the group's „Diese Woche“.
        detail: t.planner.routines.weekOf(week.done, g.weeklyTimes ?? 3),
        ...(g.minutes ? { durationMin: g.minutes } : {}),
        ...(doneToday ? { done: true } : {}),
      });
      continue;
    }
    for (let date = day; date <= until; date = addDaysStr(date, 1)) {
      if (!isScheduled(g, date)) continue;
      const entry = map.get(date);
      const state = dayState(g, entry, date);
      if (state === 'rest') continue;
      // Done is said for today only (the group's count); a later day's turn is open until its day.
      const done = date === day && state === 'done';
      out.push({
        ...base,
        id: `${g.id}:${date}`,
        day: date,
        ...(done ? { done: true } : {}),
      });
    }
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
    const from = startOfWeekStr(ctx.today, 1);
    const entries = (
      await entryRepo.table.where('date').between(from, ctx.until, true, true).toArray()
    ).filter(notDeleted);
    return goalTurns(goals, entries, ctx.today, ctx.until);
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
    if (part.startsWith('w') ? part !== weekPart(now) : part !== now) return;
    const goal = await goalRepo.get(id);
    if (!goal || !notDeleted(goal) || goal.archived) return;
    const target = dailyTarget(goal);
    const entry = await entryRepo.get(`${id}:${now}`);
    if (entry && notDeleted(entry) && (entry.count ?? 0) >= target) return;
    await setEntry(id, now, { count: target, skipped: undefined });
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

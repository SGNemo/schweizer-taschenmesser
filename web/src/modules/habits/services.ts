import { bus } from '@/core/events';
import { goalRepo } from './repo';
import { goalSchema } from './schema';

/**
 * A weekly goal asked for by name (`habit.requested`, the planner's „Plan einfügen“: „McFit 3× pro Woche“). A goal of
 * that name (ignoring case, not archived) takes the count and is shown in the plan; else a yes/no goal is added at the
 * end, `weeklyTimes` a week, shown in the plan. Asking twice never makes two. Returns the goal's id.
 */
export async function addRequested(req: {
  name: string;
  weeklyTimes: number;
}): Promise<string | undefined> {
  const name = req.name.trim().slice(0, 120);
  const weeklyTimes = Math.round(req.weeklyTimes);
  if (!name || !Number.isFinite(weeklyTimes) || weeklyTimes < 1 || weeklyTimes > 7)
    return undefined;
  const key = name.toLocaleLowerCase();
  const goals = await goalRepo.active().toArray();
  const same = goals.find((g) => !g.archived && g.name.trim().toLocaleLowerCase() === key);
  if (same) {
    // A daily goal of that name stays daily: only shown in the plan (its own count is the person's choice).
    const patch = {
      ...(same.period === 'week' && same.weeklyTimes !== weeklyTimes ? { weeklyTimes } : {}),
      ...(same.planner !== true ? { planner: true } : {}),
    };
    if (Object.keys(patch).length > 0) await goalRepo.update(same.id, patch);
    return same.id;
  }
  const order = goals.reduce((n, g) => Math.max(n, g.order + 1), 0);
  const created = await goalRepo.create(
    goalSchema.parse({ name, kind: 'yesno', period: 'week', weeklyTimes, planner: true, order }),
  );
  return created.id;
}

/**
 * Runs while the habits module is enabled: reacts to `habit.requested`. The handler hands back the write's promise, so
 * the planner's paste waits for the goal inside its one undo entry.
 */
export default function start(): () => void {
  return bus.on('habit.requested', (req) => addRequested(req).then(() => undefined));
}

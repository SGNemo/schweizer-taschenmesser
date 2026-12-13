import type { CalendarItem, CalendarSource } from '@/core/modules/types';
import { notDeleted } from '@/core/db/repo';
import { datesInRange } from '@/core/recurrence/expand';
import { nextDueDate, seriesAnchorOf } from './logic';
import { today } from '@/core/time/now';
import { taskRepo } from './repo';
import type { Task } from './schema';

/**
 * The day a task with a due date stands on: an open task the plan put off to a later day stands there (QA round 7,
 * Ü14: the cockpit's and the overview's "Heute" said "Fenster putzen" while the planner had it on Monday) – a plan day
 * that has passed counts as today, as the plan reads it (`next.ts`). Else, also when the plan pulls it forward, its
 * due date (the calendar keeps its deadlines).
 */
export const calendarDate = (
  t: Pick<Task, 'dueDate' | 'plannedFor' | 'done'>,
  day: string,
): string | undefined =>
  !t.done && t.dueDate && t.plannedFor && t.plannedFor > t.dueDate
    ? t.plannedFor < day
      ? day
      : t.plannedFor
    : t.dueDate;

/**
 * Tasks with a due date appear on the calendar, on the plan's later day when it put them off (`calendarDate`). An open
 * recurring task also shows its later occurrences (the task itself exists once; ticking it off creates the next one).
 */
const source: CalendarSource = async (range) => {
  const day = today();
  const inRange = (d: string | undefined) => !!d && d >= range.from && d <= range.to;
  // one read: the plan can move a task into the range from a due date outside it (no index on `plannedFor`), and the
  // recurring ones below need every open task anyway
  const all = (await taskRepo.table.filter(notDeleted).toArray()).filter((t) => !t.someday);
  const tasks = all.filter((t) => inRange(calendarDate(t, day)));
  const items: CalendarItem[] = tasks.map((t) => ({
    id: t.id,
    source: 'todos',
    kind: 'task',
    title: t.title,
    date: calendarDate(t, day)!,
    allDay: true,
    done: t.done,
    ...(t.personId ? { personId: t.personId } : {}),
    to: '/todos',
  }));
  const recurring = all.filter((t) => !t.done && t.dueDate && t.recurrence);
  for (const t of recurring) {
    // The series runs from its scheduled day (a moved due date shifts only this occurrence), from
    // the day a tick would create on: preview and created instances agree.
    const first = nextDueDate(t);
    if (!first) continue;
    for (const date of datesInRange(seriesAnchorOf(t)!, t.recurrence, range.from, range.to)) {
      if (date < first) continue; // the task itself (listed above) and days it already covers
      items.push({
        id: `${t.id}:${date}`,
        source: 'todos',
        kind: 'task',
        title: t.title,
        date,
        allDay: true,
        done: false,
        ...(t.personId ? { personId: t.personId } : {}),
        to: '/todos',
      });
    }
  }
  return items;
};

export default source;

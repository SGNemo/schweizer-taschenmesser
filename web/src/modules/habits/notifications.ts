import { notDeleted } from '@/core/db/repo';
import type { DueNotification, NotificationSource } from '@/core/modules/types';
import { getSettings } from '@/core/settings/settings';
import { getWeekStart } from '@/core/settings/core';
import { addDaysStr, eachDay, toDateString, toEpoch } from '@/core/time/dates';
import { byDate, dayState, weekDone } from './logic';
import { entryRepo, goalRepo } from './repo';
import type { Goal } from './schema';
import { settings, settingsSchema } from './settings';
import { tHabits } from '@/strings.habits';

const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const pad = (n: number) => String(n).padStart(2, '0');

/**
 * The clock times of a reminder on one day: one time, or from/to every `everyMin` (both ends included). A window that
 * ends before it starts runs past midnight (22:00–01:00): its times after 00:00 come last, on the next calendar day.
 */
export function reminderTimes(reminder: NonNullable<Goal['reminder']>): string[] {
  if (reminder.kind === 'time') return [reminder.time];
  const out: string[] = [];
  const start = toMin(reminder.from);
  const end = toMin(reminder.to) < start ? toMin(reminder.to) + 24 * 60 : toMin(reminder.to);
  for (let m = start; m <= end; m += reminder.everyMin) {
    const c = m % (24 * 60);
    out.push(`${pad(Math.floor(c / 60))}:${pad(c % 60)}`);
  }
  return out;
}

/** Does `time` of a reminder fall after midnight, on the day after the habit's day (a window past midnight)? */
export const nextDay = (reminder: NonNullable<Goal['reminder']>, time: string): boolean =>
  reminder.kind === 'window' && toMin(time) < toMin(reminder.from);

/**
 * Reminders of the habits. A goal with a reminder notifies on the days it is planned, **unless the
 * day is already done or a rest day** (a weekly goal: unless the week is met). The window kind
 * keeps asking every `everyMin` minutes only until the goal is reached – that is the "Trink was"
 * reminder: it stops by itself. Quiet hours and "Stumm" apply centrally. Key:
 * `habit:<goalId>:<date>T<time>`; the body is the day's progress, never a reproach.
 */
const source: NotificationSource = async ({ from, to }) => {
  const prefs = await getSettings('module.habits', settingsSchema, settings.defaults as never);
  if (!prefs.remindersEnabled) return [];
  const goals = (await goalRepo.table.filter(notDeleted).toArray()).filter(
    (g) => g.reminder && !g.archived,
  );
  if (goals.length === 0) return [];
  const entries = await entryRepo.table.filter(notDeleted).toArray();
  const weekStart = await getWeekStart();
  const out: DueNotification[] = [];
  // A window past midnight reaches into `from`'s day from the evening before.
  const first = addDaysStr(toDateString(new Date(from)), -1);
  const last = toDateString(new Date(to));
  for (const goal of goals) {
    const map = byDate(entries, goal.id);
    for (const date of eachDay(first, addDaysStr(last, 0))) {
      const entry = map.get(date);
      const state = dayState(goal, entry, date);
      if (state === 'done' || state === 'rest' || state === 'off') continue;
      if (
        goal.period === 'week' &&
        weekDone(goal, map, date, weekStart).done >= (goal.weeklyTimes ?? 3)
      )
        continue;
      for (const time of reminderTimes(goal.reminder!)) {
        const at = toEpoch(nextDay(goal.reminder!, time) ? addDaysStr(date, 1) : date, time);
        if (at <= from || at > to) continue;
        out.push({
          key: `habit:${goal.id}:${date}T${time}`,
          at,
          title: goal.name,
          body:
            goal.kind === 'count'
              ? tHabits.notify.body(entry?.count ?? 0, goal.target, goal.unit)
              : undefined,
          url: '/habits',
          // A window ("Trink was") asks many times a day: it fills the alarm budget last.
          ...(goal.reminder!.kind === 'time' ? {} : { series: true as const }),
        });
      }
    }
  }
  return out;
};

export default source;

import { notDeleted } from '@/core/db/repo';
import type { CalendarItem, CalendarSource } from '@/core/modules/types';
import { sessionTitle } from './data';
import { sessionRepo } from './repo';
import { tFitness } from '@/strings.fitness';

/**
 * Sessions in the calendar: logged ones `done` (never a planner blocker), planned ones open. Meals are left
 * out on purpose: they would only add noise to the days.
 */
const source: CalendarSource = async (range) => {
  const sessions = (
    await sessionRepo.table.where('date').between(range.from, range.to, true, true).toArray()
  ).filter(notDeleted);
  return sessions.map<CalendarItem>((s) => ({
    id: s.id,
    source: 'fitness',
    kind: 'training',
    title: tFitness.calendar.session(sessionTitle(s)),
    date: s.date,
    ...(s.time ? { time: s.time } : {}),
    allDay: !s.time,
    done: !s.planned,
    to: `/fitness?open=${s.id}`,
  }));
};

export default source;
